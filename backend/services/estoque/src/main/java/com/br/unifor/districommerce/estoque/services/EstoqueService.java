package com.br.unifor.districommerce.estoque.services;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.br.unifor.districommerce.estoque.model.EventoProcessado;
import com.br.unifor.districommerce.estoque.model.ItemEstoque;
import com.br.unifor.districommerce.estoque.model.Reserva;
import com.br.unifor.districommerce.estoque.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.estoque.repositories.ItemEstoqueRepository;
import com.br.unifor.districommerce.estoque.repositories.ReservaRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

@Service
@RequiredArgsConstructor
@Slf4j
public class EstoqueService {

    private final ItemEstoqueRepository itemRepository;
    private final ReservaRepository reservaRepository;
    private final EventoProcessadoRepository eventoProcessadoRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @Value("${estoque.reserva-ttl-minutos:15}")
    private long reservaTtlMinutos;

    public List<ItemEstoque> listar(List<UUID> produtoIds) {
        if (produtoIds == null || produtoIds.isEmpty()) {
            return itemRepository.findAll();
        }
        return itemRepository.findByProdutoIdIn(produtoIds);
    }

    public ItemEstoque buscar(UUID produtoId) {
        return itemRepository.findById(produtoId)
                .orElseGet(() -> new ItemEstoque(produtoId, 0, Instant.now()));
    }

    @Transactional
    public ItemEstoque ajustar(UUID produtoId, int disponivel) {
        ItemEstoque item = itemRepository.findById(produtoId)
                .orElseGet(() -> new ItemEstoque(produtoId, 0, Instant.now()));
        item.setDisponivel(disponivel);
        item.setAtualizadoEm(Instant.now());
        return itemRepository.save(item);
    }

    @KafkaListener(topics = "pedidos-events", groupId = "estoque-group")
    @Transactional
    public void consumirPedidosEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        String tipo = root.path("tipo").asText();
        UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());
        JsonNode payload = root.path("payload");

        if ("PedidoCriado".equals(tipo)) {
            tratarPedidoCriado(pedidoId, payload);
        } else if ("PedidoCancelado".equals(tipo)) {
            tratarPedidoCancelado(pedidoId);
        }
    }

    @KafkaListener(topics = "pagamentos-events", groupId = "estoque-group")
    @Transactional
    public void consumirPagamentosEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        String tipo = root.path("tipo").asText();
        UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());

        if ("PagamentoAprovado".equals(tipo)) {
            tratarPagamentoAprovado(pedidoId);
        }
    }

    /**
     * Registra o event_id na mesma transação do processamento; se já existe, o evento é repetido.
     * Erros não são capturados nos listeners: o DefaultErrorHandler (KafkaConfig) repete e manda ao DLT.
     */
    private boolean jaProcessado(JsonNode root) {
        UUID eventId = UUID.fromString(root.path("event_id").asText());
        if (eventoProcessadoRepository.existsById(eventId)) {
            log.info("Evento {} ({}) já processado; ignorado", eventId, root.path("tipo").asText());
            return true;
        }
        eventoProcessadoRepository.save(new EventoProcessado(eventId, Instant.now()));
        return false;
    }

    private void tratarPedidoCriado(UUID pedidoId, JsonNode payload) {
        if (!reservaRepository.findByPedidoId(pedidoId).isEmpty()) {
            return;
        }

        BigDecimal valorTotal = new BigDecimal(payload.path("valor_total").asText("0.00"));
        JsonNode itensNode = payload.path("itens");

        List<Map<String, Object>> faltantes = new ArrayList<>();
        List<Reserva> novasReservas = new ArrayList<>();
        Instant expiraEm = Instant.now().plus(reservaTtlMinutos, ChronoUnit.MINUTES);

        for (JsonNode itemNode : itensNode) {
            UUID produtoId = UUID.fromString(itemNode.path("produto_id").asText());
            int qtd = itemNode.path("quantidade").asInt();

            int afetadas = itemRepository.decrementarDisponivel(produtoId, qtd);
            if (afetadas == 0) {
                int disponivelAtual = itemRepository.findById(produtoId)
                        .map(ItemEstoque::getDisponivel)
                        .orElse(0);
                faltantes.add(Map.of(
                        "produto_id", produtoId,
                        "solicitado", qtd,
                        "disponivel", disponivelAtual
                ));
            } else {
                Reserva r = new Reserva();
                r.setId(UUID.randomUUID());
                r.setPedidoId(pedidoId);
                r.setProdutoId(produtoId);
                r.setQuantidade(qtd);
                r.setStatus("RESERVADO");
                r.setExpiraEm(expiraEm);
                novasReservas.add(r);
            }
        }

        if (!faltantes.isEmpty()) {
            // Desfaz os decrementos parciais desta transação antes de publicar a falha
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            publicarEvento(pedidoId, "EstoqueIndisponivel", Map.of(
                    "momento", "PRE_PAGAMENTO",
                    "itens", faltantes
            ));
            return;
        }

        reservaRepository.saveAll(novasReservas);
        publicarEvento(pedidoId, "EstoqueReservado", Map.of(
                "valor_total", valorTotal,
                "reserva_expira_em", expiraEm.toString()
        ));
    }

    private void tratarPedidoCancelado(UUID pedidoId) {
        List<Reserva> reservas = reservaRepository.findByPedidoId(pedidoId);
        for (Reserva r : reservas) {
            if ("RESERVADO".equals(r.getStatus())) {
                int atualizadas = reservaRepository.atualizarStatusCondicional(r.getId(), "RESERVADO", "LIBERADO");
                if (atualizadas > 0) {
                    itemRepository.incrementarDisponivel(r.getProdutoId(), r.getQuantidade());
                }
            }
        }
    }

    private void tratarPagamentoAprovado(UUID pedidoId) {
        List<Reserva> reservas = reservaRepository.findByPedidoId(pedidoId);
        if (reservas.isEmpty()) {
            return;
        }

        boolean todasLiberadas = reservas.stream().allMatch(r -> "LIBERADO".equals(r.getStatus()));
        if (todasLiberadas) {
            return;
        }

        boolean todasConfirmadas = reservas.stream().allMatch(r -> "CONFIRMADO".equals(r.getStatus()));
        if (todasConfirmadas) {
            return;
        }

        List<Map<String, Object>> faltantes = new ArrayList<>();
        Instant agora = Instant.now();

        for (Reserva r : reservas) {
            if ("RESERVADO".equals(r.getStatus()) && r.getExpiraEm().isAfter(agora)) {
                int ok = reservaRepository.atualizarStatusCondicional(r.getId(), "RESERVADO", "CONFIRMADO");
                if (ok == 0) {
                    // Expirou exatamente na corrida; tenta re-reservar
                    tentarReReserva(r, faltantes);
                }
            } else if ("EXPIRADO".equals(r.getStatus()) || ("RESERVADO".equals(r.getStatus()) && !r.getExpiraEm().isAfter(agora))) {
                tentarReReserva(r, faltantes);
            }
        }

        if (!faltantes.isEmpty()) {
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            publicarEvento(pedidoId, "EstoqueIndisponivel", Map.of(
                    "momento", "POS_PAGAMENTO",
                    "itens", faltantes
            ));
            return;
        }

        publicarEvento(pedidoId, "EstoqueConfirmado", Map.of());
    }

    private void tentarReReserva(Reserva r, List<Map<String, Object>> faltantes) {
        int afetadas = itemRepository.decrementarDisponivel(r.getProdutoId(), r.getQuantidade());
        if (afetadas == 0) {
            int disponivelAtual = itemRepository.findById(r.getProdutoId())
                    .map(ItemEstoque::getDisponivel)
                    .orElse(0);
            faltantes.add(Map.of(
                    "produto_id", r.getProdutoId(),
                    "solicitado", r.getQuantidade(),
                    "disponivel", disponivelAtual
            ));
        } else {
            r.setStatus("CONFIRMADO");
            reservaRepository.save(r);
        }
    }

    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void expirarReservasVencidas() {
        List<Reserva> vencidas = reservaRepository.findByStatusAndExpiraEmBefore("RESERVADO", Instant.now());
        for (Reserva r : vencidas) {
            int ok = reservaRepository.atualizarStatusCondicional(r.getId(), "RESERVADO", "EXPIRADO");
            if (ok > 0) {
                itemRepository.incrementarDisponivel(r.getProdutoId(), r.getQuantidade());
                log.info("Reserva {} do pedido {} expirou; {} un devolvidas ao saldo", r.getId(), r.getPedidoId(), r.getQuantidade());
            }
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
            kafkaTemplate.send("estoque-events", pedidoId.toString(), json);
        } catch (Exception e) {
            log.error("Falha ao publicar evento {} para pedido {}", tipo, pedidoId, e);
        }
    }
}
