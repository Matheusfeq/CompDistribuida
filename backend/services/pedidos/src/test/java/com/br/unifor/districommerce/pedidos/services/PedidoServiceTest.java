package com.br.unifor.districommerce.pedidos.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.pedidos.model.FreteRegiao;
import com.br.unifor.districommerce.pedidos.model.NovoPedidoRequest;
import com.br.unifor.districommerce.pedidos.model.Pedido;
import com.br.unifor.districommerce.pedidos.model.ProdutoRemoto;
import com.br.unifor.districommerce.pedidos.model.ResumoPedidos;
import com.br.unifor.districommerce.pedidos.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.pedidos.repositories.FreteRegiaoRepository;
import com.br.unifor.districommerce.pedidos.repositories.PedidoRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class PedidoServiceTest {

    @Mock
    private PedidoRepository pedidoRepository;
    @Mock
    private FreteRegiaoRepository freteRepository;
    @Mock
    private ProdutoClient produtoClient;
    @Mock
    private EventoProcessadoRepository eventoProcessadoRepository;
    @Mock
    private KafkaTemplate<String, String> kafkaTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private PedidoService service;

    private final UUID usuarioId = UUID.randomUUID();
    private final UUID produtoId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new PedidoService(pedidoRepository, freteRepository, produtoClient,
                eventoProcessadoRepository, kafkaTemplate, objectMapper);
    }

    // ---------- Frete ----------

    @Test
    void freteRejeitaCepComFormatoInvalido() {
        assertThatThrownBy(() -> service.calcularFrete("6011-500"))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
        verifyNoInteractions(freteRepository);
    }

    @Test
    void freteRejeitaRegiaoNaoAtendida() {
        when(freteRepository.findById("9")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.calcularFrete("90000000"))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
    }

    // ---------- Checkout: varejo x atacado ----------

    @Test
    void checkoutAplicaPrecoDeAtacadoQuandoQuantidadeAtingeMinimo() throws Exception {
        prepararCheckout(produto(true));

        Pedido pedido = service.criar(usuarioId, request(new NovoPedidoRequest.ItemSolicitado(produtoId, 10)));

        assertThat(pedido.getItens()).singleElement().satisfies(item -> {
            assertThat(item.getTipoPreco()).isEqualTo(PedidoService.TIPO_ATACADO);
            assertThat(item.getPrecoUnitario()).isEqualByComparingTo("8.00");
        });
        // 10 x 8,00 + frete 15,00
        assertThat(pedido.getValor()).isEqualByComparingTo("95.00");
        assertThat(pedido.getStatus()).isEqualTo("PENDENTE");
        assertThat(tipoPublicado()).isEqualTo("PedidoCriado");
    }

    @Test
    void checkoutUsaPrecoDeVarejoAbaixoDoMinimoDeAtacado() {
        prepararCheckout(produto(true));

        Pedido pedido = service.criar(usuarioId, request(new NovoPedidoRequest.ItemSolicitado(produtoId, 9)));

        assertThat(pedido.getItens().get(0).getTipoPreco()).isEqualTo(PedidoService.TIPO_VAREJO);
        // 9 x 10,00 + frete 15,00
        assertThat(pedido.getValor()).isEqualByComparingTo("105.00");
    }

    @Test
    void checkoutSomaLinhasDoMesmoProdutoAntesDeAplicarAtacado() {
        prepararCheckout(produto(true));

        Pedido pedido = service.criar(usuarioId, request(
                new NovoPedidoRequest.ItemSolicitado(produtoId, 6),
                new NovoPedidoRequest.ItemSolicitado(produtoId, 4)));

        assertThat(pedido.getItens()).singleElement().satisfies(item -> {
            assertThat(item.getQuantidade()).isEqualTo(10);
            assertThat(item.getTipoPreco()).isEqualTo(PedidoService.TIPO_ATACADO);
        });
    }

    @Test
    void checkoutRejeitaProdutoInativoSemGravarPedido() {
        when(freteRepository.findById("6")).thenReturn(Optional.of(frete()));
        when(produtoClient.buscar(produtoId)).thenReturn(produto(false));

        assertThatThrownBy(() -> service.criar(usuarioId, request(new NovoPedidoRequest.ItemSolicitado(produtoId, 1))))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
        verify(pedidoRepository, never()).save(any());
        verifyNoInteractions(kafkaTemplate);
    }

    // ---------- Acesso e expedição ----------

    @Test
    void clienteNaoAcessaPedidoDeOutroUsuario() {
        Pedido pedido = pedido("PAGO");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));

        assertThatThrownBy(() -> service.buscar(pedido.getId(), UUID.randomUUID(), false))
                .satisfies(e -> assertStatus(e, HttpStatus.FORBIDDEN));
    }

    @Test
    void adminAcessaPedidoDeQualquerUsuario() {
        Pedido pedido = pedido("PAGO");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));

        assertThat(service.buscar(pedido.getId(), UUID.randomUUID(), true)).isSameAs(pedido);
    }

    @Test
    void envioExigePedidoPago() {
        Pedido pedido = pedido("PENDENTE");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));

        assertThatThrownBy(() -> service.registrarEnvio(pedido.getId(), "BR123"))
                .satisfies(e -> assertStatus(e, HttpStatus.CONFLICT));
    }

    @Test
    void envioDePedidoPagoMudaParaEnviadoEPublicaEvento() throws Exception {
        Pedido pedido = pedido("PAGO");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        Pedido enviado = service.registrarEnvio(pedido.getId(), "BR123");

        assertThat(enviado.getStatus()).isEqualTo("ENVIADO");
        assertThat(enviado.getCodigoRastreio()).isEqualTo("BR123");
        assertThat(enviado.getEnviadoEm()).isNotNull();
        assertThat(tipoPublicado()).isEqualTo("PedidoEnviado");
    }

    // ---------- Saga (eventos consumidos) ----------

    @Test
    void estoqueConfirmadoMarcaPedidoComoPago() throws Exception {
        Pedido pedido = pedido("PENDENTE");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));

        service.consumirEstoqueEvents(evento("EstoqueConfirmado", pedido.getId()));

        assertThat(pedido.getStatus()).isEqualTo("PAGO");
        verify(pedidoRepository).save(pedido);
    }

    @Test
    void estoqueIndisponivelCancelaPedidoEPublicaCompensacao() throws Exception {
        Pedido pedido = pedido("PENDENTE");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));

        service.consumirEstoqueEvents(evento("EstoqueIndisponivel", pedido.getId()));

        assertThat(pedido.getStatus()).isEqualTo("CANCELADO");
        assertThat(pedido.getMotivoCancelamento()).isEqualTo("ESTOQUE_INDISPONIVEL");
        assertThat(tipoPublicado()).isEqualTo("PedidoCancelado");
    }

    @Test
    void pagamentoFalhouNaoCancelaPedidoJaPago() throws Exception {
        Pedido pedido = pedido("PAGO");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));

        service.consumirPagamentosEvents(evento("PagamentoFalhou", pedido.getId()));

        assertThat(pedido.getStatus()).isEqualTo("PAGO");
        verifyNoInteractions(kafkaTemplate);
    }

    @Test
    void entregaConcluidaPeloVeiculoMarcaPedidoComoEntregue() throws Exception {
        Pedido pedido = pedido("ENVIADO");
        when(pedidoRepository.findById(pedido.getId())).thenReturn(Optional.of(pedido));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        service.consumirLogisticaEvents(evento("EntregaConcluida", pedido.getId()));

        assertThat(pedido.getStatus()).isEqualTo("ENTREGUE");
        assertThat(pedido.getEntregueEm()).isNotNull();
        assertThat(tipoPublicado()).isEqualTo("PedidoEntregue");
    }

    @Test
    void eventoRepetidoEIgnoradoPelaIdempotencia() throws Exception {
        when(eventoProcessadoRepository.existsById(any())).thenReturn(true);

        service.consumirEstoqueEvents(evento("EstoqueConfirmado", UUID.randomUUID()));

        verifyNoInteractions(pedidoRepository, kafkaTemplate);
    }

    // ---------- Painel admin: listagem paginada e resumo ----------

    @Test
    void listagemAdminTrataFiltrosEmBrancoComoSemFiltro() {
        when(pedidoRepository.buscarAdmin(any(), any(), any())).thenReturn(Page.empty());

        service.listarAdmin("  ", "", PageRequest.of(2, 20));

        verify(pedidoRepository).buscarAdmin(null, null, PageRequest.of(2, 20));
    }

    @Test
    void listagemAdminNormalizaStatusEEscapaCuringasDaBusca() {
        when(pedidoRepository.buscarAdmin(any(), any(), any())).thenReturn(Page.empty());

        // "100%_" é texto digitado: não pode virar curinga do ILIKE
        service.listarAdmin(" pago ", " 100%_ ", PageRequest.of(0, 20, Sort.by("valor")));

        // ordenação pedida pelo cliente é ignorada: a consulta é sempre a mais recente primeiro
        verify(pedidoRepository).buscarAdmin("PAGO", "100\\%\\_", PageRequest.of(0, 20));
    }

    @Test
    void resumoSomaSoPedidosAprovadosNaReceitaENoTicketMedio() {
        when(pedidoRepository.totaisPorStatus()).thenReturn(List.of(
                total("PAGO", 2, "300.00"),
                total("ENTREGUE", 1, "100.00"),
                total("CANCELADO", 4, "999.00"),
                total("PENDENTE", 3, "50.00")));

        ResumoPedidos resumo = service.resumoAdmin();

        assertThat(resumo.totalPedidos()).isEqualTo(10);
        assertThat(resumo.qtdAprovados()).isEqualTo(3);
        assertThat(resumo.receitaAprovada()).isEqualByComparingTo("400.00");
        // 400 / 3 = 133,33
        assertThat(resumo.ticketMedio()).isEqualByComparingTo("133.33");
        // status sem pedido aparecem com 0
        assertThat(resumo.porStatus()).containsEntry("ENVIADO", 0L).containsEntry("CANCELADO", 4L).hasSize(5);
    }

    @Test
    void resumoSemPedidosNaoDividePorZero() {
        when(pedidoRepository.totaisPorStatus()).thenReturn(List.of());

        ResumoPedidos resumo = service.resumoAdmin();

        assertThat(resumo.totalPedidos()).isZero();
        assertThat(resumo.ticketMedio()).isEqualByComparingTo("0");
        assertThat(resumo.porStatus().values()).containsOnly(0L);
    }

    // ---------- Apoio ----------

    private static PedidoRepository.TotalPorStatus total(String status, long quantidade, String valor) {
        return new PedidoRepository.TotalPorStatus() {
            @Override
            public String getStatus() {
                return status;
            }

            @Override
            public long getQuantidade() {
                return quantidade;
            }

            @Override
            public BigDecimal getValor() {
                return new BigDecimal(valor);
            }
        };
    }

    private void prepararCheckout(ProdutoRemoto produto) {
        when(freteRepository.findById("6")).thenReturn(Optional.of(frete()));
        when(produtoClient.buscar(produtoId)).thenReturn(produto);
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    private ProdutoRemoto produto(boolean ativo) {
        return new ProdutoRemoto(produtoId, "PERIF-001", "Fone", null, 10, List.of(
                new ProdutoRemoto.ItemPrecoRemoto(PedidoService.TIPO_VAREJO, new BigDecimal("10.00")),
                new ProdutoRemoto.ItemPrecoRemoto(PedidoService.TIPO_ATACADO, new BigDecimal("8.00"))),
                ativo);
    }

    private FreteRegiao frete() {
        FreteRegiao frete = new FreteRegiao();
        frete.setDigito("6");
        frete.setValor(new BigDecimal("15.00"));
        frete.setPrazoDias(3);
        return frete;
    }

    private NovoPedidoRequest request(NovoPedidoRequest.ItemSolicitado... itens) {
        return new NovoPedidoRequest(
                new NovoPedidoRequest.EnderecoSnapshot("60115000", "Rua A", "1", null, "Centro", "Fortaleza", "CE"),
                List.of(itens));
    }

    private Pedido pedido(String status) {
        Pedido pedido = new Pedido();
        pedido.setId(UUID.randomUUID());
        pedido.setUsuarioId(usuarioId);
        pedido.setStatus(status);
        return pedido;
    }

    private String evento(String tipo, UUID pedidoId) {
        return """
                {"event_id": "%s", "tipo": "%s", "pedido_id": "%s", "payload": {}}
                """.formatted(UUID.randomUUID(), tipo, pedidoId);
    }

    private String tipoPublicado() throws Exception {
        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(kafkaTemplate).send(eq("pedidos-events"), anyString(), json.capture());
        JsonNode evento = objectMapper.readTree(json.getValue());
        return evento.path("tipo").asText();
    }

    private static void assertStatus(Throwable erro, HttpStatusCode esperado) {
        assertThat(erro).isInstanceOf(ResponseStatusException.class);
        assertThat(((ResponseStatusException) erro).getStatusCode()).isEqualTo(esperado);
    }
}
