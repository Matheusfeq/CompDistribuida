package com.br.unifor.districommerce.pagamentos.services;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.CancelamentoRecebido;
import com.br.unifor.districommerce.pagamentos.model.EstadoGateway;
import com.br.unifor.districommerce.pagamentos.model.EventoProcessado;
import com.br.unifor.districommerce.pagamentos.model.RespostaGateway;
import com.br.unifor.districommerce.pagamentos.model.Transacao;
import com.br.unifor.districommerce.pagamentos.repositories.CancelamentoRecebidoRepository;
import com.br.unifor.districommerce.pagamentos.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.pagamentos.repositories.TransacaoRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

/**
 * Pagamento assíncrono:
 * 1. EstoqueReservado só cria a transação PENDENTE.
 * 2. O worker (processarPendentes) chama o gateway externo, protegido por Circuit Breaker.
 * 3. Falha técnica reagenda com backoff; resposta do gateway publica PagamentoAprovado/PagamentoFalhou.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PagamentoService {

    private static final Duration ESPERA_CIRCUITO_ABERTO = Duration.ofSeconds(15);
    private static final Duration BACKOFF_BASE = Duration.ofSeconds(5);

    private final TransacaoRepository transacaoRepository;
    private final CancelamentoRecebidoRepository cancelamentoRepository;
    private final EventoProcessadoRepository eventoProcessadoRepository;
    private final GatewayPagamentoClient gatewayClient;
    private final TransactionTemplate transactionTemplate;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @Value("${pagamentos.max-tentativas:5}")
    private int maxTentativas;

    /** Máximo de cobranças por rodada do worker (pagamentos.worker.lote). */
    @Value("${pagamentos.worker.lote:50}")
    private int lotePorRodada;

    // ---------- Consultas ----------

    /** Listagem paginada do admin; status nulo ou em branco lista todas. */
    public Page<Transacao> listar(String status, Pageable pageable) {
        if (status == null || status.isBlank()) {
            return transacaoRepository.findAll(pageable);
        }
        return transacaoRepository.findByStatus(status.trim().toUpperCase(), pageable);
    }

    public Transacao buscarPorPedido(UUID pedidoId) {
        return transacaoRepository.findByPedidoId(pedidoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transação não encontrada para este pedido"));
    }

    // ---------- Gateway simulado (tela do admin) ----------

    public EstadoGateway consultarGateway() {
        String modo;
        try {
            modo = gatewayClient.consultarModo();
        } catch (RestClientException e) {
            modo = null; // gateway fora do ar: a tela mostra só o circuito
        }
        return new EstadoGateway(modo, gatewayClient.estadoDoCircuito());
    }

    public EstadoGateway configurarGateway(String modo) {
        try {
            String aplicado = gatewayClient.configurarModo(modo);
            return new EstadoGateway(aplicado, gatewayClient.estadoDoCircuito());
        } catch (RestClientException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "O gateway de pagamento não respondeu");
        }
    }

    // ---------- Eventos Kafka ----------
    // Os listeners não capturam exceção: o DefaultErrorHandler (KafkaConfig) repete e manda ao DLT.

    @KafkaListener(topics = "estoque-events", groupId = "pagamentos-group")
    @Transactional
    public void consumirEstoqueEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        if ("EstoqueReservado".equals(root.path("tipo").asText())) {
            UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());
            BigDecimal valor = new BigDecimal(root.path("payload").path("valor_total").asText("0.00"));
            criarTransacaoPendente(pedidoId, valor);
        }
    }

    @KafkaListener(topics = "pedidos-events", groupId = "pagamentos-group")
    @Transactional
    public void consumirPedidosEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        if ("PedidoCancelado".equals(root.path("tipo").asText())) {
            tratarPedidoCancelado(UUID.fromString(root.path("pedido_id").asText()));
        }
    }

    /** Só registra a cobrança a fazer. Quem fala com o gateway é o worker, fora do listener. */
    private void criarTransacaoPendente(UUID pedidoId, BigDecimal valor) {
        if (transacaoRepository.findByPedidoId(pedidoId).isPresent()) {
            return;
        }
        // Se o cancelamento já chegou antes da cobrança, não cobra
        if (cancelamentoRepository.existsById(pedidoId)) {
            log.info("Pedido {} já consta como cancelado; cobrança ignorada.", pedidoId);
            return;
        }
        Transacao t = new Transacao();
        t.setId(UUID.randomUUID());
        t.setPedidoId(pedidoId);
        t.setValor(valor);
        t.setStatus("PENDENTE");
        t.setTentativas(0);
        t.setProximaTentativaEm(Instant.now());
        transacaoRepository.save(t);
        log.info("Transação {} PENDENTE criada para o pedido {} (R$ {})", t.getId(), pedidoId, valor);
    }

    private void tratarPedidoCancelado(UUID pedidoId) {
        if (!cancelamentoRepository.existsById(pedidoId)) {
            cancelamentoRepository.save(new CancelamentoRecebido(pedidoId, Instant.now()));
        }

        // Updates condicionais: se o worker estiver cobrando esse pedido agora, ele tem a linha travada;
        // o UPDATE espera o worker terminar e só então confere o status (que pode já ser APROVADO).
        if (transacaoRepository.recusarSePendente(pedidoId, "PEDIDO_CANCELADO") > 0) {
            log.info("Pedido {} cancelado antes da cobrança; transação RECUSADA sem chamar o gateway", pedidoId);
            return;
        }
        if (transacaoRepository.reembolsarSeAprovado(pedidoId) > 0) {
            transacaoRepository.findByPedidoId(pedidoId).ifPresent(this::publicarReembolso);
        }
    }

    // ---------- Worker: cobrança assíncrona ----------

    /**
     * Roda nas 2 réplicas a cada pagamentos.worker.intervalo-ms (500 ms), cobrando até pagamentos.worker.lote
     * transações por rodada (~100/s por réplica). Cada transação é processada na sua própria transação de banco,
     * com a linha travada (FOR UPDATE SKIP LOCKED), então uma réplica nunca pega a cobrança da outra.
     */
    @Scheduled(fixedDelayString = "${pagamentos.worker.intervalo-ms:500}")
    public void processarPendentes() {
        for (int i = 0; i < lotePorRodada; i++) {
            Boolean processou = transactionTemplate.execute(status -> processarProximaPendente());
            if (!Boolean.TRUE.equals(processou)) {
                return; // nada vencido para cobrar agora
            }
        }
    }

    private boolean processarProximaPendente() {
        Optional<Transacao> proxima = transacaoRepository.travarProximaPendente();
        if (proxima.isEmpty()) {
            return false;
        }
        Transacao t = proxima.get();

        if (cancelamentoRepository.existsById(t.getPedidoId())) {
            t.setStatus("RECUSADO");
            t.setMotivo("PEDIDO_CANCELADO");
            transacaoRepository.save(t);
            return true;
        }

        try {
            RespostaGateway resposta = gatewayClient.cobrar(t.getPedidoId(), t.getValor());
            t.setTentativas(t.getTentativas() + 1);
            t.setGatewayId(resposta.id());
            if ("APROVADO".equals(resposta.status())) {
                aprovar(t);
            } else {
                recusar(t, "RECUSADO_PELO_GATEWAY");
            }
        } catch (CallNotPermittedException e) {
            // Circuito aberto: nem tenta, e não gasta tentativa. Volta a olhar daqui a pouco.
            t.setProximaTentativaEm(Instant.now().plus(ESPERA_CIRCUITO_ABERTO));
            log.warn("Circuito do gateway ABERTO; cobrança do pedido {} reagendada", t.getPedidoId());
        } catch (RestClientException e) {
            // Timeout, conexão recusada ou 5xx: falha técnica, tenta de novo com backoff
            t.setTentativas(t.getTentativas() + 1);
            if (t.getTentativas() >= maxTentativas) {
                log.warn("Gateway falhou {} vezes para o pedido {}; desistindo", t.getTentativas(), t.getPedidoId());
                recusar(t, "GATEWAY_INDISPONIVEL");
            } else {
                Duration espera = BACKOFF_BASE.multipliedBy(1L << (t.getTentativas() - 1)); // 5s, 10s, 20s, 40s
                t.setProximaTentativaEm(Instant.now().plus(espera));
                log.warn("Tentativa {} de cobrança do pedido {} falhou ({}); próxima em {}s",
                        t.getTentativas(), t.getPedidoId(), e.getClass().getSimpleName(), espera.toSeconds());
            }
        }
        transacaoRepository.save(t);
        return true;
    }

    private void aprovar(Transacao t) {
        // O cancelamento pode ter chegado enquanto o gateway respondia: cobrou, então devolve
        if (cancelamentoRepository.existsById(t.getPedidoId())) {
            t.setStatus("REEMBOLSADO");
            publicarReembolso(t);
            return;
        }
        t.setStatus("APROVADO");
        publicarEvento(t.getPedidoId(), "PagamentoAprovado", Map.of(
                "transacao_id", t.getId(),
                "valor", t.getValor()
        ));
    }

    private void recusar(Transacao t, String motivo) {
        t.setStatus("RECUSADO");
        t.setMotivo(motivo);
        publicarEvento(t.getPedidoId(), "PagamentoFalhou", Map.of(
                "transacao_id", t.getId(),
                "motivo", motivo
        ));
    }

    private void publicarReembolso(Transacao t) {
        publicarEvento(t.getPedidoId(), "PagamentoReembolsado", Map.of(
                "transacao_id", t.getId(),
                "valor", t.getValor(),
                "reembolsado_em", Instant.now().toString()
        ));
    }

    // ---------- Apoio ----------

    /** Registra o event_id na mesma transação do processamento; se já existe, o evento é repetido. */
    private boolean jaProcessado(JsonNode root) {
        UUID eventId = UUID.fromString(root.path("event_id").asText());
        if (eventoProcessadoRepository.existsById(eventId)) {
            log.info("Evento {} ({}) já processado; ignorado", eventId, root.path("tipo").asText());
            return true;
        }
        eventoProcessadoRepository.save(new EventoProcessado(eventId, Instant.now()));
        return false;
    }

    private void publicarEvento(UUID pedidoId, String tipo, Map<String, Object> payload) {
        try {
            Map<String, Object> envelope = new LinkedHashMap<>();
            envelope.put("event_id", UUID.randomUUID());
            envelope.put("tipo", tipo);
            envelope.put("versao", 1);
            envelope.put("ocorrido_em", Instant.now().toString());
            envelope.put("pedido_id", pedidoId);
            envelope.put("payload", payload);
            String json = objectMapper.writeValueAsString(envelope);
            kafkaTemplate.send("pagamentos-events", pedidoId.toString(), json);
        } catch (Exception e) {
            log.error("Falha ao publicar evento {} para pedido {}", tipo, pedidoId, e);
        }
    }
}
