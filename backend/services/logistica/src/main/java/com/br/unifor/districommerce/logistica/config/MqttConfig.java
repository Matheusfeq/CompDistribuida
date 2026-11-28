package com.br.unifor.districommerce.logistica.config;

import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttConnectOptions;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class MqttConfig {

    /**
     * Conexão com o broker Mosquitto. O client id precisa ser único por réplica (HOSTNAME = nome do pod/container).
     * cleanSession=false: o broker guarda as mensagens QoS 1 enquanto o serviço reinicia.
     * automaticReconnect: se o broker cair, o Paho reconecta sozinho (as assinaturas são refeitas no MqttListener).
     */
    @Bean(destroyMethod = "disconnect")
    public MqttClient mqttClient(@Value("${logistica.mqtt-url}") String mqttUrl,
                                 @Value("${HOSTNAME:local}") String hostname) throws MqttException {
        MqttClient client = new MqttClient(mqttUrl, "logistica-" + hostname, new MemoryPersistence());
        MqttConnectOptions opcoes = new MqttConnectOptions();
        opcoes.setAutomaticReconnect(true);
        opcoes.setCleanSession(false);
        opcoes.setConnectionTimeout(10);
        client.connect(opcoes);
        return client;
    }
}
