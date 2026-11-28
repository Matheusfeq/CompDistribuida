package com.br.unifor.districommerce.pedidos.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.br.unifor.districommerce.pedidos.model.EventoProcessado;
import com.br.unifor.districommerce.pedidos.model.FreteRegiao;
import com.br.unifor.districommerce.pedidos.model.NovoPedidoRequest;
import com.br.unifor.districommerce.pedidos.model.Pedido;
import com.br.unifor.districommerce.pedidos.model.PedidoItem;
import com.br.unifor.districommerce.pedidos.model.ProdutoRemoto;
import com.br.unifor.districommerce.pedidos.model.ResumoPedidos;
import com.br.unifor.districommerce.pedidos.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.pedidos.repositories.FreteRegiaoRepository;
import com.br.unifor.districommerce.pedidos.repositories.PedidoRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
@Slf4j
public class PedidoService {

    public static final int TIPO_VAREJO = 1;
    public static final int TIPO_ATACADO = 2;

    private static final List<String> STATUS_PEDIDO = List.of("PENDENTE", "PAGO", "ENVIADO", "ENTREGUE", "CANCELADO");
    // Pedidos com pagamento confirmado: entram na receita e no ticket médio do painel
    private static final Set<String> STATUS_APROVADOS = Set.of("PAGO", "ENVIADO", "ENTREGUE");

    private final PedidoRepository pedidoRepository;
    private final FreteRegiaoRepository freteRepository;
    private final ProdutoClient produtoClient;
    private final EventoProcessadoRepository eventoProcessadoRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @Value("${pedidos.timeout-minutos:20}")
    private long timeoutMinutos;

    public FreteRegiao calcularFrete(String cep) {
        if (cep == null || !cep.matches("\\d{8}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "CEP deve conter 8 dígitos numéricos");
        }
        String digito = cep.substring(0, 1);
        return freteRepository.findById(digito)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Região de CEP não atendida"));
    }

    public List<Pedido> listarDoUsuario(UUID usuarioId) {
        return pedidoRepository.findByUsuarioIdOrderByCriadoEmDesc(usuarioId);
    }

    /**
     * Listagem paginada do painel admin. Status e busca em branco viram "sem filtro".
     * A ordenação é sempre a mais recente primeiro (fixa na consulta); do Pageable só valem página e tamanho.
     */
    public Page<Pedido> listarAdmin(String status, String busca, Pageable pageable) {
        String statusFiltro = status == null || status.isBlank() ? null : status.trim().toUpperCase();
        String buscaFiltro = busca == null || busca.isBlank() ? null : escaparLike(busca.trim());
        return pedidoRepository.buscarAdmin(statusFiltro, buscaFiltro,
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()));
    }

    /** Totais de todos os pedidos, agregados no banco (antes o painel baixava a lista inteira para calcular). */
    public ResumoPedidos resumoAdmin() {
        Map<String, Long> porStatus = new LinkedHashMap<>();
        for (String status : STATUS_PEDIDO) {
            porStatus.put(status, 0L);
        }
        long total = 0;
        long aprovados = 0;
        BigDecimal receita = BigDecimal.ZERO;
        for (PedidoRepository.TotalPorStatus linha : pedidoRepository.totaisPorStatus()) {
            porStatus.put(linha.getStatus(), linha.getQuantidade());
            total += linha.getQuantidade();
            if (STATUS_APROVADOS.contains(linha.getStatus())) {
                aprovados += linha.getQuantidade();
                receita = receita.add(linha.getValor());
            }
        }
        BigDecimal ticketMedio = aprovados == 0
                ? BigDecimal.ZERO
                : receita.divide(BigDecimal.valueOf(aprovados), 2, RoundingMode.HALF_UP);
        return new ResumoPedidos(total, porStatus, aprovados, receita, ticketMedio);
    }

    /** %, _ e \ digitados pelo admin são texto, não curinga do ILIKE (o escape padrão do Postgres é \). */
    private static String escaparLike(String texto) {
        return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    public Pedido buscar(UUID id, UUID usuarioId, boolean isAdmin) {
        Pedido pedido = pedidoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido não encontrado"));
        if (!isAdmin && !pedido.getUsuarioId().equals(usuarioId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso negado a este pedido");
        }
        return pedido;
    }

    @Transactional
    public Pedido criar(UUID usuarioId, NovoPedidoRequest request) {
        FreteRegiao frete = calcularFrete(request.enderecoEntrega().cep());

        // Consolida quantidades por produtoId para aplicar corretamente a regra de atacado
        Map<UUID, Integer> quantidadesPorProduto = new LinkedHashMap<>();
        for (NovoPedidoRequest.ItemSolicitado item : request.itens()) {
            quantidadesPorProduto.merge(item.produtoId(), item.quantidade(), Integer::sum);
        }

        Pedido pedido = new Pedido();
        pedido.setId(UUID.randomUUID());
        pedido.setUsuarioId(usuarioId);
        pedido.setStatus("PENDENTE");
        pedido.setFreteValor(frete.getValor());
        pedido.setPrazoEntregaDias(frete.getPrazoDias());

        Map<String, Object> enderecoSnapshot = new LinkedHashMap<>();
        enderecoSnapshot.put("cep", request.enderecoEntrega().cep());
        enderecoSnapshot.put("logradouro", request.enderecoEntrega().logradouro());
        enderecoSnapshot.put("numero", request.enderecoEntrega().numero());
        enderecoSnapshot.put("complemento", request.enderecoEntrega().complemento());
        enderecoSnapshot.put("bairro", request.enderecoEntrega().bairro());
        enderecoSnapshot.put("cidade", request.enderecoEntrega().cidade());
        enderecoSnapshot.put("uf", request.enderecoEntrega().uf());
        pedido.setEnderecoEntrega(enderecoSnapshot);

        BigDecimal somaItens = BigDecimal.ZERO;
        List<Map<String, Object>> itensPayload = new ArrayList<>();

        for (Map.Entry<UUID, Integer> entry : quantidadesPorProduto.entrySet()) {
            UUID produtoId = entry.getKey();
            int quantidade = entry.getValue();

            ProdutoRemoto produto = produtoClient.buscar(produtoId);
            if (!produto.ativo()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Produto inativo: " + produto.nome());
            }

            boolean aplicaAtacado = produto.qtAtacado() != null && quantidade >= produto.qtAtacado();
            int tipoAplicado = aplicaAtacado ? TIPO_ATACADO : TIPO_VAREJO;
            BigDecimal precoUnitario = extrairPreco(produto, tipoAplicado);

            PedidoItem item = new PedidoItem();
            item.setId(UUID.randomUUID());
            item.setPedido(pedido);
            item.setProdutoId(produtoId);
            item.setNomeProduto(produto.nome());
            item.setImagemUrl(produto.imagemUrl());
            item.setQuantidade(quantidade);
            item.setTipoPreco(tipoAplicado);
            item.setPrecoUnitario(precoUnitario);
            pedido.getItens().add(item);

            BigDecimal subtotal = precoUnitario.multiply(BigDecimal.valueOf(quantidade));
            somaItens = somaItens.add(subtotal);

            itensPayload.add(Map.of(
                    "produto_id", produtoId,
                    "quantidade", quantidade,
                    "tipo_preco", tipoAplicado,
                    "preco_unitario", precoUnitario
            ));
        }

        pedido.setValor(somaItens.add(frete.getValor()));
        Pedido salvo = pedidoRepository.save(pedido);

        publicarEvento(salvo.getId(), "PedidoCriado", Map.of(
                "usuario_id", usuarioId,
                "valor_total", salvo.getValor(),
                "frete_valor", salvo.getFreteValor(),
                "itens", itensPayload
        ));

        return salvo;
    }

    @Transactional
    public Pedido registrarEnvio(UUID pedidoId, String codigoRastreio) {
        Pedido pedido = pedidoRepository.findById(pedidoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido não encontrado"));
        if ("ENVIADO".equals(pedido.getStatus())) {
            return pedido;
        }
        if (!"PAGO".equals(pedido.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Apenas pedidos com status PAGO podem ser enviados");
        }
        pedido.setStatus("ENVIADO");
        pedido.setCodigoRastreio(codigoRastreio);
        pedido.setEnviadoEm(Instant.now());
        Pedido salvo = pedidoRepository.save(pedido);
        publicarEvento(salvo.getId(), "PedidoEnviado", Map.of(
                "usuario_id", salvo.getUsuarioId(),
                "codigo_rastreio", codigoRastreio,
                "enviado_em", salvo.getEnviadoEm().toString()
        ));
        return salvo;
    }

    @Transactional
    public Pedido registrarEntrega(UUID pedidoId) {
        Pedido pedido = pedidoRepository.findById(pedidoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido não encontrado"));
        if ("ENTREGUE".equals(pedido.getStatus())) {
            return pedido;
        }
        if (!"ENVIADO".equals(pedido.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Apenas pedidos com status ENVIADO podem ser marcados como entregues");
        }
        return marcarEntregue(pedido);
    }

    /** Usado pelo botão do admin (plano B) e pelo evento EntregaConcluida da Logística. */
    private Pedido marcarEntregue(Pedido pedido) {
        pedido.setStatus("ENTREGUE");
        pedido.setEntregueEm(Instant.now());
        Pedido salvo = pedidoRepository.save(pedido);
        publicarEvento(salvo.getId(), "PedidoEntregue", Map.of(
                "entregue_em", salvo.getEntregueEm().toString()
        ));
        return salvo;
    }

    // Os listeners não capturam exceção: quem trata é o DefaultErrorHandler (KafkaConfig),
    // que repete e depois manda a mensagem para o DLT. Assim nenhum evento some em silêncio.

    @KafkaListener(topics = "estoque-events", groupId = "pedidos-group")
    @Transactional
    public void consumirEstoqueEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        String tipo = root.path("tipo").asText();
        UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());

        if ("EstoqueConfirmado".equals(tipo)) {
            pedidoRepository.findById(pedidoId).ifPresent(pedido -> {
                if ("PENDENTE".equals(pedido.getStatus())) {
                    pedido.setStatus("PAGO");
                    pedidoRepository.save(pedido);
                }
            });
        } else if ("EstoqueIndisponivel".equals(tipo)) {
            cancelarPedidoSePendente(pedidoId, "ESTOQUE_INDISPONIVEL");
        }
    }

    @KafkaListener(topics = "pagamentos-events", groupId = "pedidos-group")
    @Transactional
    public void consumirPagamentosEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        String tipo = root.path("tipo").asText();
        UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());

        if ("PagamentoFalhou".equals(tipo)) {
            cancelarPedidoSePendente(pedidoId, "PAGAMENTO_FALHOU");
        } else if ("PagamentoReembolsado".equals(tipo)) {
            pedidoRepository.findById(pedidoId).ifPresent(pedido -> {
                pedido.setReembolsadoEm(Instant.now());
                pedidoRepository.save(pedido);
            });
        }
    }

    /** O caminhão (IoT) avisou a Logística que entregou: o pedido vira ENTREGUE. */
    @KafkaListener(topics = "logistica-events", groupId = "pedidos-group")
    @Transactional
    public void consumirLogisticaEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        if ("EntregaConcluida".equals(root.path("tipo").asText())) {
            UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());
            pedidoRepository.findById(pedidoId).ifPresent(pedido -> {
                if ("ENVIADO".equals(pedido.getStatus())) {
                    marcarEntregue(pedido);
                }
            });
        }
    }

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

    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void cancelarPedidosExpirados() {
        Instant limite = Instant.now().minus(timeoutMinutos, ChronoUnit.MINUTES);
        List<Pedido> expirados = pedidoRepository.findByStatusAndCriadoEmBefore("PENDENTE", limite);
        for (Pedido p : expirados) {
            cancelarPedidoSePendente(p.getId(), "PEDIDO_EXPIRADO");
        }
    }

    private void cancelarPedidoSePendente(UUID pedidoId, String motivo) {
        pedidoRepository.findById(pedidoId).ifPresent(pedido -> {
            if ("PENDENTE".equals(pedido.getStatus())) {
                pedido.setStatus("CANCELADO");
                pedido.setMotivoCancelamento(motivo);
                pedidoRepository.save(pedido);
                publicarEvento(pedidoId, "PedidoCancelado", Map.of(
                        "motivo", motivo,
                        "cancelado_em", Instant.now().toString()
                ));
            }
        });
    }

    private BigDecimal extrairPreco(ProdutoRemoto produto, int tipoDesejado) {
        if (produto.precos() != null) {
            for (ProdutoRemoto.ItemPrecoRemoto p : produto.precos()) {
                if (p.tipo() != null && p.tipo() == tipoDesejado && p.preco() != null) {
                    return p.preco();
                }
            }
            // Fallback para VAREJO caso atacado não esteja cadastrado
            for (ProdutoRemoto.ItemPrecoRemoto p : produto.precos()) {
                if (p.tipo() != null && p.tipo() == TIPO_VAREJO && p.preco() != null) {
                    return p.preco();
                }
            }
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Produto sem tabela de preço válida: " + produto.nome());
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
            kafkaTemplate.send("pedidos-events", pedidoId.toString(), json);
        } catch (Exception e) {
            log.error("Falha ao publicar evento {} para pedido {}", tipo, pedidoId, e);
        }
    }
}
