package com.br.unifor.districommerce.pagamentos.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.RespostaGateway;
import com.br.unifor.districommerce.pagamentos.model.Transacao;
import com.br.unifor.districommerce.pagamentos.repositories.CancelamentoRecebidoRepository;
import com.br.unifor.districommerce.pagamentos.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.pagamentos.repositories.TransacaoRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;

@ExtendWith(MockitoExtension.class)
class PagamentoServiceTest {

    @Mock
    private TransacaoRepository transacaoRepository;
    @Mock
    private CancelamentoRecebidoRepository cancelamentoRepository;
    @Mock
    private EventoProcessadoRepository eventoProcessadoRepository;
    @Mock
    private GatewayPagamentoClient gatewayClient;
    @Mock
    private TransactionTemplate transactionTemplate;
    @Mock
    private KafkaTemplate<String, String> kafkaTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private PagamentoService service;

    private final UUID pedidoId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new PagamentoService(transacaoRepository, cancelamentoRepository, eventoProcessadoRepository,
                gatewayClient, transactionTemplate, kafkaTemplate, objectMapper);
        ReflectionTestUtils.setField(service, "maxTentativas", 5);
        ReflectionTestUtils.setField(service, "lotePorRodada", 50);
    }

    // ---------- Listagem do admin ----------

    @Test
    void listagemSemStatusTrazTodasAsTransacoes() {
        Pageable pagina = PageRequest.of(0, 20);
        when(transacaoRepository.findAll(pagina)).thenReturn(new PageImpl<>(List.of(transacaoPendente(0))));

        assertThat(service.listar("  ", pagina).getContent()).hasSize(1);
        verify(transacaoRepository, never()).findByStatus(any(), any());
    }

    @Test
    void listagemComStatusFiltraNoBanco() {
        Pageable pagina = PageRequest.of(0, 20);
        when(transacaoRepository.findByStatus("APROVADO", pagina)).thenReturn(Page.empty(pagina));

        service.listar("aprovado", pagina);

        verify(transacaoRepository).findByStatus("APROVADO", pagina);
    }

    // ---------- Vazão do worker ----------

    @Test
    void workerCobraNoMaximoOLoteConfiguradoPorRodada() {
        ReflectionTestUtils.setField(service, "lotePorRodada", 3);
        when(transactionTemplate.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> callback = inv.getArgument(0);
            return callback.doInTransaction(null);
        });
        // 5 transações vencidas na fila; só 3 podem ser cobradas nesta rodada
        when(transacaoRepository.travarProximaPendente()).thenAnswer(inv -> Optional.of(transacaoPendente(0)));
        when(gatewayClient.cobrar(any(), any())).thenReturn(new RespostaGateway("gw", "APROVADO"));

        service.processarPendentes();

        verify(gatewayClient, times(3)).cobrar(any(), any());
    }

    // ---------- Criação da cobrança ----------

    @Test
    void estoqueReservadoCriaTransacaoPendenteSemChamarGateway() throws Exception {
        when(transacaoRepository.findByPedidoId(pedidoId)).thenReturn(Optional.empty());
        when(cancelamentoRepository.existsById(pedidoId)).thenReturn(false);

        service.consumirEstoqueEvents(eventoEstoqueReservado("150.00"));

        ArgumentCaptor<Transacao> transacao = ArgumentCaptor.forClass(Transacao.class);
        verify(transacaoRepository).save(transacao.capture());
        assertThat(transacao.getValue().getStatus()).isEqualTo("PENDENTE");
        assertThat(transacao.getValue().getValor()).isEqualByComparingTo("150.00");
        verifyNoInteractions(gatewayClient);
    }

    @Test
    void estoqueReservadoNaoCobraPedidoJaCancelado() throws Exception {
        when(transacaoRepository.findByPedidoId(pedidoId)).thenReturn(Optional.empty());
        when(cancelamentoRepository.existsById(pedidoId)).thenReturn(true);

        service.consumirEstoqueEvents(eventoEstoqueReservado("150.00"));

        verify(transacaoRepository, never()).save(any());
    }

    // ---------- Worker de cobrança ----------

    @Test
    void workerAprovaCobrancaEPublicaPagamentoAprovado() throws Exception {
        Transacao t = transacaoPendente(0);
        prepararWorker(t);
        when(gatewayClient.cobrar(pedidoId, t.getValor())).thenReturn(new RespostaGateway("gw-1", "APROVADO"));

        service.processarPendentes();

        assertThat(t.getStatus()).isEqualTo("APROVADO");
        assertThat(t.getGatewayId()).isEqualTo("gw-1");
        assertThat(t.getTentativas()).isEqualTo(1);
        assertThat(tipoPublicado()).isEqualTo("PagamentoAprovado");
    }

    @Test
    void workerPublicaPagamentoFalhouQuandoGatewayRecusa() throws Exception {
        Transacao t = transacaoPendente(0);
        prepararWorker(t);
        when(gatewayClient.cobrar(pedidoId, t.getValor())).thenReturn(new RespostaGateway("gw-2", "RECUSADO"));

        service.processarPendentes();

        assertThat(t.getStatus()).isEqualTo("RECUSADO");
        assertThat(t.getMotivo()).isEqualTo("RECUSADO_PELO_GATEWAY");
        assertThat(tipoPublicado()).isEqualTo("PagamentoFalhou");
    }

    @Test
    void falhaTecnicaReagendaComBackoffSemPublicarEvento() {
        Transacao t = transacaoPendente(0);
        prepararWorker(t);
        when(gatewayClient.cobrar(pedidoId, t.getValor())).thenThrow(new ResourceAccessException("timeout"));

        Instant antes = Instant.now();
        service.processarPendentes();

        assertThat(t.getStatus()).isEqualTo("PENDENTE");
        assertThat(t.getTentativas()).isEqualTo(1);
        // primeira falha: espera de 5s
        assertThat(t.getProximaTentativaEm()).isBetween(antes.plusSeconds(4), Instant.now().plusSeconds(6));
        verifyNoInteractions(kafkaTemplate);
    }

    @Test
    void desisteERecusaAposAtingirMaximoDeTentativas() throws Exception {
        Transacao t = transacaoPendente(4);
        prepararWorker(t);
        when(gatewayClient.cobrar(pedidoId, t.getValor())).thenThrow(new ResourceAccessException("timeout"));

        service.processarPendentes();

        assertThat(t.getStatus()).isEqualTo("RECUSADO");
        assertThat(t.getMotivo()).isEqualTo("GATEWAY_INDISPONIVEL");
        assertThat(tipoPublicado()).isEqualTo("PagamentoFalhou");
    }

    @Test
    void circuitoAbertoReagendaSemGastarTentativa() {
        Transacao t = transacaoPendente(2);
        prepararWorker(t);
        CallNotPermittedException circuitoAberto =
                CallNotPermittedException.createCallNotPermittedException(CircuitBreaker.ofDefaults("gateway"));
        when(gatewayClient.cobrar(pedidoId, t.getValor())).thenThrow(circuitoAberto);

        service.processarPendentes();

        assertThat(t.getStatus()).isEqualTo("PENDENTE");
        assertThat(t.getTentativas()).isEqualTo(2);
        assertThat(t.getProximaTentativaEm()).isAfter(Instant.now().plusSeconds(10));
        verifyNoInteractions(kafkaTemplate);
    }

    @Test
    void cobrancaAprovadaDepoisDoCancelamentoEReembolsada() throws Exception {
        Transacao t = transacaoPendente(0);
        prepararWorker(t);
        // não estava cancelado ao começar a cobrança, mas o cancelamento chegou durante a chamada
        when(cancelamentoRepository.existsById(pedidoId)).thenReturn(false, true);
        when(gatewayClient.cobrar(pedidoId, t.getValor())).thenReturn(new RespostaGateway("gw-3", "APROVADO"));

        service.processarPendentes();

        assertThat(t.getStatus()).isEqualTo("REEMBOLSADO");
        assertThat(tipoPublicado()).isEqualTo("PagamentoReembolsado");
    }

    // ---------- Compensação da Saga ----------

    @Test
    void pedidoCanceladoComCobrancaPendenteRecusaSemReembolso() throws Exception {
        when(transacaoRepository.recusarSePendente(pedidoId, "PEDIDO_CANCELADO")).thenReturn(1);

        service.consumirPedidosEvents(evento("PedidoCancelado", "{}"));

        verify(transacaoRepository, never()).reembolsarSeAprovado(any());
        verifyNoInteractions(kafkaTemplate);
    }

    @Test
    void pedidoCanceladoComCobrancaAprovadaPublicaReembolso() throws Exception {
        Transacao aprovada = transacaoPendente(1);
        aprovada.setStatus("REEMBOLSADO");
        when(transacaoRepository.recusarSePendente(pedidoId, "PEDIDO_CANCELADO")).thenReturn(0);
        when(transacaoRepository.reembolsarSeAprovado(pedidoId)).thenReturn(1);
        when(transacaoRepository.findByPedidoId(pedidoId)).thenReturn(Optional.of(aprovada));

        service.consumirPedidosEvents(evento("PedidoCancelado", "{}"));

        assertThat(tipoPublicado()).isEqualTo("PagamentoReembolsado");
    }

    // ---------- Apoio ----------

    /** O worker processa a transação travada e, na rodada seguinte, não acha mais nenhuma. */
    private void prepararWorker(Transacao t) {
        when(transactionTemplate.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> callback = inv.getArgument(0);
            return callback.doInTransaction(null);
        });
        when(transacaoRepository.travarProximaPendente()).thenReturn(Optional.of(t), Optional.empty());
        // cancelamentoRepository.existsById sem stub devolve false: pedido não cancelado
    }

    private Transacao transacaoPendente(int tentativas) {
        Transacao t = new Transacao();
        t.setId(UUID.randomUUID());
        t.setPedidoId(pedidoId);
        t.setValor(new BigDecimal("150.00"));
        t.setStatus("PENDENTE");
        t.setTentativas(tentativas);
        t.setProximaTentativaEm(Instant.now());
        return t;
    }

    private String eventoEstoqueReservado(String valorTotal) {
        return evento("EstoqueReservado", "{\"valor_total\": \"" + valorTotal + "\"}");
    }

    private String evento(String tipo, String payloadJson) {
        return """
                {"event_id": "%s", "tipo": "%s", "pedido_id": "%s", "payload": %s}
                """.formatted(UUID.randomUUID(), tipo, pedidoId, payloadJson);
    }

    private String tipoPublicado() throws Exception {
        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(kafkaTemplate).send(eq("pagamentos-events"), anyString(), json.capture());
        JsonNode evento = objectMapper.readTree(json.getValue());
        return evento.path("tipo").asText();
    }
}
