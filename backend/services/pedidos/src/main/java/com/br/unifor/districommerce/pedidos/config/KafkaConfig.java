package com.br.unifor.districommerce.pedidos.config;

import com.fasterxml.jackson.core.JsonProcessingException;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaAdmin;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@Configuration
public class KafkaConfig {

    /**
     * Se um @KafkaListener lançar exceção, a mensagem é reprocessada até 3 vezes (1s entre elas)
     * e depois vai para "<tópico>-dlt", onde fica visível no kafka-ui em vez de sumir.
     * Mensagem que nem é JSON/UUID válido não adianta repetir: vai direto para o DLT.
     */
    @Bean
    public DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<String, String> kafkaTemplate) {
        DefaultErrorHandler handler = new DefaultErrorHandler(
                new DeadLetterPublishingRecoverer(kafkaTemplate),
                new FixedBackOff(1000L, 2));
        handler.addNotRetryableExceptions(JsonProcessingException.class, IllegalArgumentException.class);
        return handler;
    }

    // O DLT usa a mesma partição da mensagem original, por isso também tem 3 partições
    @Bean
    public KafkaAdmin.NewTopics topicosDlt() {
        return new KafkaAdmin.NewTopics(
                TopicBuilder.name("estoque-events-dlt").partitions(3).replicas(1).build(),
                TopicBuilder.name("pagamentos-events-dlt").partitions(3).replicas(1).build(),
                TopicBuilder.name("logistica-events-dlt").partitions(3).replicas(1).build());
    }
}
