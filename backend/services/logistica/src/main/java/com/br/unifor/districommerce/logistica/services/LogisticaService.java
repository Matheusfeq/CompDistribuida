package com.br.unifor.districommerce.logistica.services;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.br.unifor.districommerce.logistica.model.Entrega;
import com.br.unifor.districommerce.logistica.model.EventoProcessado;
import com.br.unifor.districommerce.logistica.model.Leitura;
import com.br.unifor.districommerce.logistica.model.Rastreio;
import com.br.unifor.districommerce.logistica.model.Veiculo;
import com.br.unifor.districommerce.logistica.repositories.EntregaRepository;
import com.br.unifor.districommerce.logistica.repositories.EventoProcessadoRepository;
import com.br.unifor.districommerce.logistica.repositories.LeituraRepository;
import com.br.unifor.districommerce.logistica.repositories.VeiculoRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Ponte entre os serviços (Kafka) e os veículos (MQTT). Ver docs/decisoes.md, E.4.
 *   Kafka PedidoEnviado  -> cria a entrega e publica o despacho no MQTT
 *   MQTT telemetria      -> grava a posição
 *   MQTT evento ENTREGUE -> conclui a entrega e publica EntregaConcluida no Kafka
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class LogisticaService {

    public static final String PREFIXO_MQTT = "districommerce/veiculos/";

    private final EntregaRepository entregaRepository;
    private final LeituraRepository leituraRepository;
    private final VeiculoRepository veiculoRepository;
    private final EventoProcessadoRepository eventoProcessadoRepository;
    private final MqttClient mqttClient;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @Value("${logistica.veiculos}")
    private List<String> frota;

    // ---------- Consultas ----------

    public Rastreio rastrear(UUID pedidoId, UUID usuarioId, boolean isAdmin) {
        Entrega entrega = entregaRepository.findById(pedidoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Entrega ainda não iniciada para este pedido"));
        if (!isAdmin && !entrega.getUsuarioId().equals(usuarioId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso negado a esta entrega");
        }
        List<Leitura> trajeto = new ArrayList<>(leituraRepository.findTop300ByPedidoIdOrderByLidoEmDesc(pedidoId));
        Collections.reverse(trajeto); // do ponto de partida até a posição atual
        return new Rastreio(entrega, trajeto);
    }

    public List<Veiculo> listarVeiculos() {
        return veiculoRepository.findAllByOrderByIdAsc();
    }

    // ---------- Kafka: pedido enviado -> despacho ----------

    @KafkaListener(topics = "pedidos-events", groupId = "logistica-group")
    @Transactional
    public void consumirPedidosEvents(String mensagem) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(mensagem);
        if (jaProcessado(root)) {
            return;
        }
        if ("PedidoEnviado".equals(root.path("tipo").asText())) {
            UUID pedidoId = UUID.fromString(root.path("pedido_id").asText());
            despachar(pedidoId, root.path("payload"));
        }
    }

    private void despachar(UUID pedidoId, JsonNode payload) {
        if (entregaRepository.existsById(pedidoId)) {
            return;
        }
        String veiculoId = escolherVeiculo();

        Entrega entrega = new Entrega();
        entrega.setPedidoId(pedidoId);
        entrega.setUsuarioId(UUID.fromString(payload.path("usuario_id").asText()));
        entrega.setCodigoRastreio(payload.path("codigo_rastreio").asText(null));
        entrega.setVeiculoId(veiculoId);
        entrega.setStatus("EM_TRANSITO");
        entregaRepository.save(entrega);

        // QoS 1: o broker guarda o despacho até o veículo confirmar, mesmo que ele esteja reconectando.
        // Se o broker estiver fora, a exceção desfaz a transação e o Kafka reentrega o PedidoEnviado.
        publicarMqtt(PREFIXO_MQTT + veiculoId + "/despacho", Map.of(
                "pedido_id", pedidoId,
                "codigo_rastreio", entrega.getCodigoRastreio() == null ? "" : entrega.getCodigoRastreio()
        ), 1);
        log.info("Pedido {} despachado para o veículo {}", pedidoId, veiculoId);
    }

    /** Prefere veículos ONLINE e, entre eles, o que tem menos entregas em andamento. */
    private String escolherVeiculo() {
        List<String> online = veiculoRepository.findAll().stream()
                .filter(v -> "ONLINE".equals(v.getStatus()) && frota.contains(v.getId()))
                .map(Veiculo::getId)
                .toList();
        List<String> candidatos = online.isEmpty() ? frota : online;
        return candidatos.stream()
                .min(Comparator.comparingLong(v -> entregaRepository.countByVeiculoIdAndStatus(v, "EM_TRANSITO")))
                .orElseThrow();
    }

    // ---------- MQTT: mensagens dos veículos (chamadas pelo MqttListener) ----------

    @Transactional
    public void registrarTelemetria(String veiculoId, String json) throws JsonProcessingException {
        JsonNode dados = objectMapper.readTree(json);
        UUID pedidoId = UUID.fromString(dados.path("pedido_id").asText());
        Entrega entrega = entregaRepository.findById(pedidoId).orElse(null);
        if (entrega == null || !"EM_TRANSITO".equals(entrega.getStatus())) {
            return; // leitura atrasada de entrega já concluída: descarta
        }

        Leitura leitura = new Leitura();
        leitura.setPedidoId(pedidoId);
        leitura.setVeiculoId(veiculoId);
        leitura.setLatitude(dados.path("lat").asDouble());
        leitura.setLongitude(dados.path("lon").asDouble());
        leitura.setTemperatura(dados.hasNonNull("temperatura") ? dados.path("temperatura").asDouble() : null);
        leitura.setLidoEm(lerInstante(dados));
        leituraRepository.save(leitura);

        entrega.setUltimaLatitude(leitura.getLatitude());
        entrega.setUltimaLongitude(leitura.getLongitude());
        entrega.setUltimaTemperatura(leitura.getTemperatura());
        entrega.setUltimaLeituraEm(leitura.getLidoEm());
        entregaRepository.save(entrega);
    }

    @Transactional
    public void registrarEvento(String veiculoId, String json) throws JsonProcessingException {
        JsonNode dados = objectMapper.readTree(json);
        if (!"ENTREGUE".equals(dados.path("tipo").asText())) {
            return;
        }
        UUID pedidoId = UUID.fromString(dados.path("pedido_id").asText());
        Instant entregueEm = lerInstante(dados);
        if (entregaRepository.concluirSeEmTransito(pedidoId, entregueEm) == 0) {
            log.info("ENTREGUE repetido para o pedido {}; ignorado", pedidoId);
            return;
        }
        log.info("Veículo {} entregou o pedido {}", veiculoId, pedidoId);
        publicarEvento(pedidoId, "EntregaConcluida", Map.of(
                "veiculo_id", veiculoId,
                "entregue_em", entregueEm.toString()
        ));
    }

    /** ONLINE quando o veículo conecta; OFFLINE quando ele cai sem avisar (Last Will publicado pelo broker). */
    @Transactional
    public void registrarStatus(String veiculoId, String status) {
        veiculoRepository.save(new Veiculo(veiculoId, status.trim(), Instant.now()));
        log.info("Veículo {} agora está {}", veiculoId, status.trim());
    }

    // ---------- Apoio ----------

    private Instant lerInstante(JsonNode dados) {
        String ts = dados.path("ts").asText(null);
        try {
            return ts == null ? Instant.now() : Instant.parse(ts);
        } catch (RuntimeException e) {
            return Instant.now();
        }
    }

    private boolean jaProcessado(JsonNode root) {
        UUID eventId = UUID.fromString(root.path("event_id").asText());
        if (eventoProcessadoRepository.existsById(eventId)) {
            log.info("Evento {} ({}) já processado; ignorado", eventId, root.path("tipo").asText());
            return true;
        }
        eventoProcessadoRepository.save(new EventoProcessado(eventId, Instant.now()));
        return false;
    }

    private void publicarMqtt(String topico, Map<String, Object> conteudo, int qos) {
        try {
            byte[] json = objectMapper.writeValueAsString(conteudo).getBytes(StandardCharsets.UTF_8);
            mqttClient.publish(topico, json, qos, false);
        } catch (JsonProcessingException | MqttException e) {
            throw new IllegalStateException("Falha ao publicar no MQTT (" + topico + ")", e);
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
            kafkaTemplate.send("logistica-events", pedidoId.toString(), json);
        } catch (Exception e) {
            log.error("Falha ao publicar evento {} para pedido {}", tipo, pedidoId, e);
        }
    }
}
