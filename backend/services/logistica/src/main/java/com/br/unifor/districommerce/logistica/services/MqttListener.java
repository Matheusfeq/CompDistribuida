package com.br.unifor.districommerce.logistica.services;

import java.nio.charset.StandardCharsets;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken;
import org.eclipse.paho.client.mqttv3.MqttCallbackExtended;
import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.eclipse.paho.client.mqttv3.MqttMessage;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Equivalente MQTT do @KafkaListener: recebe o que os veículos publicam e repassa ao LogisticaService.
 *
 * Telemetria e eventos usam "shared subscription" ($share/logistica/...): com 2 réplicas do serviço,
 * o broker entrega cada mensagem a só uma delas, como um consumer group do Kafka.
 * O status NÃO é compartilhado: o MQTT não entrega mensagens retained em shared subscription,
 * e é a retained "ONLINE" que avisa quem conectou antes da Logística subir. As duas réplicas
 * recebem o status, mas gravar ONLINE/OFFLINE duas vezes dá no mesmo.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class MqttListener implements MqttCallbackExtended {

    private static final String GRUPO = "$share/logistica/";
    private static final String[] TOPICOS = {
            GRUPO + LogisticaService.PREFIXO_MQTT + "+/telemetria",
            GRUPO + LogisticaService.PREFIXO_MQTT + "+/eventos",
            LogisticaService.PREFIXO_MQTT + "+/status"
    };
    // Telemetria em QoS 0 (perder uma posição não faz falta); evento e status em QoS 1 (não podem se perder)
    private static final int[] QOS = {0, 1, 1};

    private final MqttClient mqttClient;
    private final LogisticaService logisticaService;

    @EventListener(ApplicationReadyEvent.class)
    public void iniciar() throws MqttException {
        mqttClient.setCallback(this);
        assinar();
    }

    /** O Paho reconecta sozinho; as assinaturas são refeitas aqui, caso o broker tenha reiniciado sem memória. */
    @Override
    public void connectComplete(boolean reconnect, String serverURI) {
        if (reconnect) {
            log.info("Reconectado ao broker MQTT {}; refazendo assinaturas", serverURI);
            try {
                assinar();
            } catch (MqttException e) {
                log.error("Falha ao refazer as assinaturas MQTT", e);
            }
        }
    }

    private void assinar() throws MqttException {
        mqttClient.subscribe(TOPICOS, QOS);
        log.info("Assinando tópicos MQTT dos veículos");
    }

    /**
     * Tópico recebido: districommerce/veiculos/{veiculo}/{tipo}.
     * Nunca deixa exceção escapar: no Paho isso derrubaria a conexão com o broker.
     */
    @Override
    public void messageArrived(String topico, MqttMessage mensagem) {
        String conteudo = new String(mensagem.getPayload(), StandardCharsets.UTF_8);
        try {
            String[] partes = topico.split("/");
            if (partes.length != 4) {
                return;
            }
            String veiculoId = partes[2];
            switch (partes[3]) {
                case "telemetria" -> logisticaService.registrarTelemetria(veiculoId, conteudo);
                case "eventos" -> logisticaService.registrarEvento(veiculoId, conteudo);
                case "status" -> logisticaService.registrarStatus(veiculoId, conteudo);
                default -> { }
            }
        } catch (Exception e) {
            log.error("Erro ao tratar mensagem MQTT em {}: {}", topico, conteudo, e);
        }
    }

    @Override
    public void connectionLost(Throwable causa) {
        log.warn("Conexão com o broker MQTT perdida: {}", causa.getMessage());
    }

    @Override
    public void deliveryComplete(IMqttDeliveryToken token) {
        // QoS 1 confirmado pelo broker; nada a fazer
    }
}
