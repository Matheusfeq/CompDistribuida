package com.br.unifor.districommerce.estoque.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.estoque.model.ItemEstoque;
import com.br.unifor.districommerce.estoque.model.Reserva;
import com.br.unifor.districommerce.estoque.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.estoque.repositories.ItemEstoqueRepository;
import com.br.unifor.districommerce.estoque.repositories.ReservaRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.MockedStatic;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

@ExtendWith(MockitoExtension.class)
class EstoqueServiceTest {

    @Mock
    private ItemEstoqueRepository itemRepository;
    @Mock
    private ReservaRepository reservaRepository;
    @Mock
    private EventoProcessadoRepository eventoProcessadoRepository;
    @Mock
    private KafkaTemplate<String, String> kafkaTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private EstoqueService service;

    private final UUID pedidoId = UUID.randomUUID();
    private final UUID produtoId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new EstoqueService(itemRepository, reservaRepository, eventoProcessadoRepository,
                kafkaTemplate, objectMapper);
        ReflectionTestUtils.setField(service, "reservaTtlMinutos", 15L);
    }

    // ---------- PedidoCriado ----------

    @Test
    void pedidoCriadoComSaldoReservaItensEPublicaEstoqueReservado() throws Exception {
        when(reservaRepository.findByPedidoId(pedidoId)).thenReturn(List.of());
        when(itemRepository.decrementarDisponivel(produtoId, 3)).thenReturn(1);

        service.consumirPedidosEvents(eventoPedidoCriado(3));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Reserva>> reservas = ArgumentCaptor.forClass(List.class);
        verify(reservaRepository).saveAll(reservas.capture());
        assertThat(reservas.getValue()).singleElement().satisfies(r -> {
            assertThat(r.getStatus()).isEqualTo("RESERVADO");
            assertThat(r.getQuantidade()).isEqualTo(3);
            assertThat(r.getExpiraEm()).isAfter(Instant.now().plus(14, ChronoUnit.MINUTES));
        });
        assertThat(tipoPublicado()).isEqualTo("EstoqueReservado");
    }

    @Test
    void pedidoCriadoSemSaldoDesfazTransacaoEPublicaEstoqueIndisponivel() throws Exception {
        when(reservaRepository.findByPedidoId(pedidoId)).thenReturn(List.of());
        when(itemRepository.decrementarDisponivel(produtoId, 5)).thenReturn(0);
        when(itemRepository.findById(produtoId)).thenReturn(Optional.of(new ItemEstoque(produtoId, 2, Instant.now())));
        TransactionStatus status = mock(TransactionStatus.class);

        try (MockedStatic<TransactionAspectSupport> tx = mockStatic(TransactionAspectSupport.class)) {
            tx.when(TransactionAspectSupport::currentTransactionStatus).thenReturn(status);
            service.consumirPedidosEvents(eventoPedidoCriado(5));
        }

        verify(status).setRollbackOnly();
        verify(reservaRepository, never()).saveAll(any());
        JsonNode evento = eventoPublicado();
        assertThat(evento.path("tipo").asText()).isEqualTo("EstoqueIndisponivel");
        assertThat(evento.path("payload").path("momento").asText()).isEqualTo("PRE_PAGAMENTO");
        assertThat(evento.path("payload").path("itens").get(0).path("disponivel").asInt()).isEqualTo(2);
    }

    @Test
    void eventoRepetidoEIgnoradoPelaIdempotencia() throws Exception {
        when(eventoProcessadoRepository.existsById(any())).thenReturn(true);

        service.consumirPedidosEvents(eventoPedidoCriado(1));

        verifyNoInteractions(itemRepository, reservaRepository, kafkaTemplate);
    }

    // ---------- PedidoCancelado ----------

    @Test
    void pedidoCanceladoLiberaReservaEDevolveSaldo() throws Exception {
        Reserva reserva = reserva("RESERVADO", Instant.now().plus(10, ChronoUnit.MINUTES));
        when(reservaRepository.findByPedidoId(pedidoId)).thenReturn(List.of(reserva));
        when(reservaRepository.atualizarStatusCondicional(reserva.getId(), "RESERVADO", "LIBERADO")).thenReturn(1);

        service.consumirPedidosEvents(evento("PedidoCancelado", "{}"));

        verify(itemRepository).incrementarDisponivel(produtoId, 2);
    }

    @Test
    void pedidoCanceladoNaoDevolveSaldoDeReservaJaConfirmada() throws Exception {
        Reserva reserva = reserva("CONFIRMADO", Instant.now().plus(10, ChronoUnit.MINUTES));
        when(reservaRepository.findByPedidoId(pedidoId)).thenReturn(List.of(reserva));

        service.consumirPedidosEvents(evento("PedidoCancelado", "{}"));

        verify(itemRepository, never()).incrementarDisponivel(any(), anyInt());
    }

    // ---------- PagamentoAprovado ----------

    @Test
    void pagamentoAprovadoConfirmaReservaValidaEPublicaEstoqueConfirmado() throws Exception {
        Reserva reserva = reserva("RESERVADO", Instant.now().plus(10, ChronoUnit.MINUTES));
        when(reservaRepository.findByPedidoId(pedidoId)).thenReturn(List.of(reserva));
        when(reservaRepository.atualizarStatusCondicional(reserva.getId(), "RESERVADO", "CONFIRMADO")).thenReturn(1);

        service.consumirPagamentosEvents(evento("PagamentoAprovado", "{}"));

        assertThat(tipoPublicado()).isEqualTo("EstoqueConfirmado");
    }

    @Test
    void pagamentoAprovadoComReservaExpiradaReReservaQuandoHaSaldo() throws Exception {
        Reserva reserva = reserva("EXPIRADO", Instant.now().minus(1, ChronoUnit.MINUTES));
        when(reservaRepository.findByPedidoId(pedidoId)).thenReturn(List.of(reserva));
        when(itemRepository.decrementarDisponivel(produtoId, 2)).thenReturn(1);

        service.consumirPagamentosEvents(evento("PagamentoAprovado", "{}"));

        assertThat(reserva.getStatus()).isEqualTo("CONFIRMADO");
        verify(reservaRepository).save(reserva);
        assertThat(tipoPublicado()).isEqualTo("EstoqueConfirmado");
    }

    @Test
    void pagamentoAprovadoComReservaExpiradaSemSaldoPublicaEstoqueIndisponivel() throws Exception {
        Reserva reserva = reserva("EXPIRADO", Instant.now().minus(1, ChronoUnit.MINUTES));
        when(reservaRepository.findByPedidoId(pedidoId)).thenReturn(List.of(reserva));
        when(itemRepository.decrementarDisponivel(produtoId, 2)).thenReturn(0);
        when(itemRepository.findById(produtoId)).thenReturn(Optional.empty());
        TransactionStatus status = mock(TransactionStatus.class);

        try (MockedStatic<TransactionAspectSupport> tx = mockStatic(TransactionAspectSupport.class)) {
            tx.when(TransactionAspectSupport::currentTransactionStatus).thenReturn(status);
            service.consumirPagamentosEvents(evento("PagamentoAprovado", "{}"));
        }

        verify(status).setRollbackOnly();
        JsonNode evento = eventoPublicado();
        assertThat(evento.path("tipo").asText()).isEqualTo("EstoqueIndisponivel");
        assertThat(evento.path("payload").path("momento").asText()).isEqualTo("POS_PAGAMENTO");
    }

    // ---------- Expiração e ajuste ----------

    @Test
    void reservaVencidaExpiraEDevolveSaldo() {
        Reserva reserva = reserva("RESERVADO", Instant.now().minus(1, ChronoUnit.MINUTES));
        when(reservaRepository.findByStatusAndExpiraEmBefore(eq("RESERVADO"), any())).thenReturn(List.of(reserva));
        when(reservaRepository.atualizarStatusCondicional(reserva.getId(), "RESERVADO", "EXPIRADO")).thenReturn(1);

        service.expirarReservasVencidas();

        verify(itemRepository).incrementarDisponivel(produtoId, 2);
    }

    @Test
    void reservaJaConfirmadaPorOutroFluxoNaoDevolveSaldoAoExpirar() {
        Reserva reserva = reserva("RESERVADO", Instant.now().minus(1, ChronoUnit.MINUTES));
        when(reservaRepository.findByStatusAndExpiraEmBefore(eq("RESERVADO"), any())).thenReturn(List.of(reserva));
        when(reservaRepository.atualizarStatusCondicional(reserva.getId(), "RESERVADO", "EXPIRADO")).thenReturn(0);

        service.expirarReservasVencidas();

        verify(itemRepository, never()).incrementarDisponivel(any(), anyInt());
    }

    @Test
    void ajusteDoAdminCriaItemQuandoProdutoAindaNaoTemSaldo() {
        when(itemRepository.findById(produtoId)).thenReturn(Optional.empty());
        when(itemRepository.save(any(ItemEstoque.class))).thenAnswer(inv -> inv.getArgument(0));

        ItemEstoque item = service.ajustar(produtoId, 10);

        assertThat(item.getProdutoId()).isEqualTo(produtoId);
        assertThat(item.getDisponivel()).isEqualTo(10);
    }

    // ---------- Apoio ----------

    private Reserva reserva(String status, Instant expiraEm) {
        Reserva r = new Reserva();
        r.setId(UUID.randomUUID());
        r.setPedidoId(pedidoId);
        r.setProdutoId(produtoId);
        r.setQuantidade(2);
        r.setStatus(status);
        r.setExpiraEm(expiraEm);
        return r;
    }

    private String eventoPedidoCriado(int quantidade) {
        return evento("PedidoCriado", """
                {"valor_total": "100.00", "itens": [{"produto_id": "%s", "quantidade": %d}]}
                """.formatted(produtoId, quantidade));
    }

    private String evento(String tipo, String payloadJson) {
        return """
                {"event_id": "%s", "tipo": "%s", "pedido_id": "%s", "payload": %s}
                """.formatted(UUID.randomUUID(), tipo, pedidoId, payloadJson);
    }

    private JsonNode eventoPublicado() throws Exception {
        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(kafkaTemplate).send(eq("estoque-events"), anyString(), json.capture());
        return objectMapper.readTree(json.getValue());
    }

    private String tipoPublicado() throws Exception {
        return eventoPublicado().path("tipo").asText();
    }
}
