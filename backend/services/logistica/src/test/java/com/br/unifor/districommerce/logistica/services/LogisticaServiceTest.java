package com.br.unifor.districommerce.logistica.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.logistica.model.Entrega;
import com.br.unifor.districommerce.logistica.model.Leitura;
import com.br.unifor.districommerce.logistica.model.Rastreio;
import com.br.unifor.districommerce.logistica.model.Veiculo;
import com.br.unifor.districommerce.logistica.repositories.EntregaRepository;
import com.br.unifor.districommerce.logistica.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.logistica.repositories.LeituraRepository;
import com.br.unifor.districommerce.logistica.repositories.VeiculoRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class LogisticaServiceTest {

    @Mock
    private EntregaRepository entregaRepository;
    @Mock
    private LeituraRepository leituraRepository;
    @Mock
    private VeiculoRepository veiculoRepository;
    @Mock
    private EventoProcessadoRepository eventoProcessadoRepository;
    @Mock
    private MqttClient mqttClient;
    @Mock
    private KafkaTemplate<String, String> kafkaTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private LogisticaService service;

    private final UUID pedidoId = UUID.randomUUID();
    private final UUID usuarioId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new LogisticaService(entregaRepository, leituraRepository, veiculoRepository,
                eventoProcessadoRepository, mqttClient, kafkaTemplate, objectMapper);
        ReflectionTestUtils.setField(service, "frota", List.of("caminhao-01", "caminhao-02", "caminhao-03"));
    }

    // ---------- Despacho (Kafka -> MQTT) ----------

    @Test
    void pedidoEnviadoVaiParaVeiculoOnlineComMenosEntregas() throws Exception {
        when(entregaRepository.existsById(pedidoId)).thenReturn(false);
        when(veiculoRepository.findAll()).thenReturn(List.of(
                veiculo("caminhao-01", "ONLINE"), veiculo("caminhao-02", "ONLINE"), veiculo("caminhao-03", "OFFLINE")));
        when(entregaRepository.countByVeiculoIdAndStatus("caminhao-01", "EM_TRANSITO")).thenReturn(2L);
        when(entregaRepository.countByVeiculoIdAndStatus("caminhao-02", "EM_TRANSITO")).thenReturn(0L);

        service.consumirPedidosEvents(eventoPedidoEnviado());

        ArgumentCaptor<Entrega> entrega = ArgumentCaptor.forClass(Entrega.class);
        verify(entregaRepository).save(entrega.capture());
        assertThat(entrega.getValue().getVeiculoId()).isEqualTo("caminhao-02");
        assertThat(entrega.getValue().getStatus()).isEqualTo("EM_TRANSITO");
        assertThat(entrega.getValue().getUsuarioId()).isEqualTo(usuarioId);

        ArgumentCaptor<byte[]> conteudo = ArgumentCaptor.forClass(byte[].class);
        // QoS 1: o despacho não pode se perder
        verify(mqttClient).publish(eq("districommerce/veiculos/caminhao-02/despacho"), conteudo.capture(), eq(1), eq(false));
        JsonNode despacho = objectMapper.readTree(new String(conteudo.getValue(), StandardCharsets.UTF_8));
        assertThat(despacho.path("codigo_rastreio").asText()).isEqualTo("BR123");
    }

    @Test
    void semVeiculoOnlineDespachaParaAlguemDaFrota() throws Exception {
        when(entregaRepository.existsById(pedidoId)).thenReturn(false);
        when(veiculoRepository.findAll()).thenReturn(List.of());

        service.consumirPedidosEvents(eventoPedidoEnviado());

        // a mensagem fica retida no broker (QoS 1) até o veículo reconectar
        verify(mqttClient).publish(eq("districommerce/veiculos/caminhao-01/despacho"), any(byte[].class), eq(1), eq(false));
    }

    @Test
    void pedidoJaDespachadoNaoGeraNovaEntrega() throws Exception {
        when(entregaRepository.existsById(pedidoId)).thenReturn(true);

        service.consumirPedidosEvents(eventoPedidoEnviado());

        verify(entregaRepository, never()).save(any());
        verifyNoInteractions(mqttClient);
    }

    @Test
    void brokerForaDoArPropagaErroParaOKafkaReentregar() throws Exception {
        when(entregaRepository.existsById(pedidoId)).thenReturn(false);
        when(veiculoRepository.findAll()).thenReturn(List.of());
        doThrow(new MqttException(MqttException.REASON_CODE_CLIENT_NOT_CONNECTED))
                .when(mqttClient).publish(anyString(), any(byte[].class), anyInt(), anyBoolean());

        assertThatThrownBy(() -> service.consumirPedidosEvents(eventoPedidoEnviado()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Falha ao publicar no MQTT");
    }

    @Test
    void eventoRepetidoEIgnoradoPelaIdempotencia() throws Exception {
        when(eventoProcessadoRepository.existsById(any())).thenReturn(true);

        service.consumirPedidosEvents(eventoPedidoEnviado());

        verifyNoInteractions(entregaRepository, mqttClient);
    }

    // ---------- Telemetria e eventos (MQTT) ----------

    @Test
    void telemetriaGravaLeituraEAtualizaUltimaPosicao() throws Exception {
        Entrega entrega = entrega("EM_TRANSITO");
        when(entregaRepository.findById(pedidoId)).thenReturn(Optional.of(entrega));

        service.registrarTelemetria("caminhao-02", """
                {"pedido_id": "%s", "lat": -3.73, "lon": -38.52, "temperatura": 5.5, "ts": "2026-11-28T12:00:00Z"}
                """.formatted(pedidoId));

        verify(leituraRepository).save(any(Leitura.class));
        assertThat(entrega.getUltimaLatitude()).isEqualTo(-3.73);
        assertThat(entrega.getUltimaLongitude()).isEqualTo(-38.52);
        assertThat(entrega.getUltimaTemperatura()).isEqualTo(5.5);
        assertThat(entrega.getUltimaLeituraEm()).isEqualTo(Instant.parse("2026-11-28T12:00:00Z"));
    }

    @Test
    void telemetriaAtrasadaDeEntregaConcluidaEDescartada() throws Exception {
        when(entregaRepository.findById(pedidoId)).thenReturn(Optional.of(entrega("ENTREGUE")));

        service.registrarTelemetria("caminhao-02", """
                {"pedido_id": "%s", "lat": -3.73, "lon": -38.52}
                """.formatted(pedidoId));

        verifyNoInteractions(leituraRepository);
        verify(entregaRepository, never()).save(any());
    }

    @Test
    void veiculoConfirmaEntregaEPublicaEntregaConcluida() throws Exception {
        when(entregaRepository.concluirSeEmTransito(eq(pedidoId), any())).thenReturn(1);

        service.registrarEvento("caminhao-02", """
                {"tipo": "ENTREGUE", "pedido_id": "%s", "ts": "2026-11-28T12:05:00Z"}
                """.formatted(pedidoId));

        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(kafkaTemplate).send(eq("logistica-events"), eq(pedidoId.toString()), json.capture());
        JsonNode evento = objectMapper.readTree(json.getValue());
        assertThat(evento.path("tipo").asText()).isEqualTo("EntregaConcluida");
        assertThat(evento.path("payload").path("veiculo_id").asText()).isEqualTo("caminhao-02");
    }

    @Test
    void confirmacaoDeEntregaRepetidaNaoPublicaDeNovo() throws Exception {
        when(entregaRepository.concluirSeEmTransito(eq(pedidoId), any())).thenReturn(0);

        service.registrarEvento("caminhao-02", """
                {"tipo": "ENTREGUE", "pedido_id": "%s"}
                """.formatted(pedidoId));

        verifyNoInteractions(kafkaTemplate);
    }

    @Test
    void lastWillMarcaVeiculoComoOffline() {
        service.registrarStatus("caminhao-03", " OFFLINE\n");

        ArgumentCaptor<Veiculo> veiculo = ArgumentCaptor.forClass(Veiculo.class);
        verify(veiculoRepository).save(veiculo.capture());
        assertThat(veiculo.getValue().getId()).isEqualTo("caminhao-03");
        assertThat(veiculo.getValue().getStatus()).isEqualTo("OFFLINE");
    }

    // ---------- Rastreio ----------

    @Test
    void rastreioDevolveTrajetoDoMaisAntigoAoMaisNovo() {
        Entrega entrega = entrega("EM_TRANSITO");
        Leitura primeira = leitura(1L);
        Leitura segunda = leitura(2L);
        Leitura terceira = leitura(3L);
        when(entregaRepository.findById(pedidoId)).thenReturn(Optional.of(entrega));
        // o repositório devolve do mais novo para o mais antigo
        when(leituraRepository.findTop300ByPedidoIdOrderByLidoEmDesc(pedidoId))
                .thenReturn(List.of(terceira, segunda, primeira));

        Rastreio rastreio = service.rastrear(pedidoId, usuarioId, false);

        assertThat(rastreio.entrega()).isSameAs(entrega);
        assertThat(rastreio.trajeto()).containsExactly(primeira, segunda, terceira);
    }

    @Test
    void clienteNaoRastreiaEntregaDeOutroUsuario() {
        when(entregaRepository.findById(pedidoId)).thenReturn(Optional.of(entrega("EM_TRANSITO")));

        assertThatThrownBy(() -> service.rastrear(pedidoId, UUID.randomUUID(), false))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    // ---------- Apoio ----------

    private String eventoPedidoEnviado() {
        return """
                {"event_id": "%s", "tipo": "PedidoEnviado", "pedido_id": "%s",
                 "payload": {"usuario_id": "%s", "codigo_rastreio": "BR123"}}
                """.formatted(UUID.randomUUID(), pedidoId, usuarioId);
    }

    private Entrega entrega(String status) {
        Entrega e = new Entrega();
        e.setPedidoId(pedidoId);
        e.setUsuarioId(usuarioId);
        e.setVeiculoId("caminhao-02");
        e.setStatus(status);
        return e;
    }

    private Veiculo veiculo(String id, String status) {
        return new Veiculo(id, status, Instant.now());
    }

    private Leitura leitura(long id) {
        Leitura l = new Leitura();
        l.setId(id);
        l.setPedidoId(pedidoId);
        return l;
    }
}
