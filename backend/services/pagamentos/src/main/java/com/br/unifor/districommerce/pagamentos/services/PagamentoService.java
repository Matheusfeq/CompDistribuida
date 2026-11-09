package com.br.unifor.districommerce.pagamentos.services;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import com.br.unifor.districommerce.pagamentos.model.CancelamentoRecebido;
import com.br.unifor.districommerce.pagamentos.model.Transacao;
import com.br.unifor.districommerce.pagamentos.repositories.CancelamentoRecebidoRepository;
import com.br.unifor.districommerce.pagamentos.repositories.TransacaoRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
@Slf4j
public class PagamentoService {

    private final TransacaoRepository transacaoRepository;
    private final CancelamentoRecebidoRepository cancelamentoRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @Value("${pagamentos.mock-aprovar:true}")
    private boolean mockAprovarInicial;

    private final AtomicBoolean mockAprovar = new AtomicBoolean(true);

    @PostConstruct
    void init() {
        mockAprovar.set(mockAprovarInicial);
    }

    public boolean isMockAprovar() {
        return mockAprovar.get();
    }

    public void setMockAprovar(boolean aprovar) {
        mockAprovar.set(aprovar);
    }

    public List<Transacao> listarTodas() {
        return transacaoRepository.findAll(Sort.by(Sort.Direction.DESC, "criadoEm"));
    }

    public Transacao buscarPorPedido(UUID pedidoId) {
        return transacaoRepository.findByPedidoId(pedidoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transação não encontrada para este pedido"));
    }

    @KafkaListener(topics = "estoque-events", groupId = "pagamentos-group")
    @Transactional
    public void consumirEstoqueEvents(String mensagem) {
        try {
            JsonNode root = objectMapper.readTree(mensagem);
            String tipo = root.path("tipo").asText();
            UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());
            JsonNode payload = root.path("payload");

            if ("EstoqueReservado".equals(tipo)) {
                BigDecimal valor = new BigDecimal(payload.path("valor_total").asText("0.00"));
                processarCobranca(pedidoId, valor);
            }
        } catch (Exception e) {
            log.error("Erro ao processar evento de estoque em pagamentos: {}", mensagem, e);
        }
    }

    @KafkaListener(topics = "pedidos-events", groupId = "pagamentos-group")
    @Transactional
    public void consumirPedidosEvents(String mensagem) {
        try {
            JsonNode root = objectMapper.readTree(mensagem);
            String tipo = root.path("tipo").asText();
            UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());

            if ("PedidoCancelado".equals(tipo)) {
                tratarPedidoCancelado(pedidoId);
            }
        } catch (Exception e) {
            log.error("Erro ao processar evento de pedidos em pagamentos: {}", mensagem, e);
        }
    }

    private void processarCobranca(UUID pedidoId, BigDecimal valor) {
        // Idempotência por pedido_id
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
        t.setTentativas(1);

        if (mockAprovar.get()) {
            t.setGatewayId("gw-" + UUID.randomUUID().toString().substring(0, 8));
            if (cancelamentoRepository.existsById(pedidoId)) {
                t.setStatus("REEMBOLSADO");
                transacaoRepository.save(t);
                publicarEvento(pedidoId, "PagamentoReembolsado", Map.of(
                        "transacao_id", t.getId(),
                        "valor", t.getValor(),
                        "reembolsado_em", Instant.now().toString()
                ));
            } else {
                t.setStatus("APROVADO");
                transacaoRepository.save(t);
                publicarEvento(pedidoId, "PagamentoAprovado", Map.of(
                        "transacao_id", t.getId(),
                        "valor", t.getValor()
                ));
            }
        } else {
            t.setStatus("RECUSADO");
            transacaoRepository.save(t);
            publicarEvento(pedidoId, "PagamentoFalhou", Map.of(
                    "transacao_id", t.getId(),
                    "motivo", "PAGAMENTO_RECUSADO_PELO_GATEWAY"
            ));
        }
    }

    private void tratarPedidoCancelado(UUID pedidoId) {
        if (!cancelamentoRepository.existsById(pedidoId)) {
            cancelamentoRepository.save(new CancelamentoRecebido(pedidoId, Instant.now()));
        }

        Optional<Transacao> opt = transacaoRepository.findByPedidoId(pedidoId);
        if (opt.isPresent() && "APROVADO".equals(opt.get().getStatus())) {
            Transacao t = opt.get();
            t.setStatus("REEMBOLSADO");
            transacaoRepository.save(t);
            publicarEvento(pedidoId, "PagamentoReembolsado", Map.of(
                    "transacao_id", t.getId(),
                    "valor", t.getValor(),
                    "reembolsado_em", Instant.now().toString()
            ));
        }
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
