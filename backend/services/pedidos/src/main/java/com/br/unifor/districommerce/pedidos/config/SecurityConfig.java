package com.br.unifor.districommerce.pedidos.config;

import java.time.Duration;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.client.RestClient;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health/**", "/actuator/prometheus", "/error").permitAll()
                        // Estado do circuito Pedidos -> Produtos (porta do serviço, não passa pelo gateway)
                        .requestMatchers("/actuator/health", "/actuator/circuitbreakers", "/actuator/circuitbreakerevents/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/pedidos/frete").permitAll()
                        .requestMatchers("/admin/pedidos/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()));
        return http.build();
    }

    @Bean
    public NewTopic pedidosEventsTopic() {
        return TopicBuilder.name("pedidos-events").partitions(3).replicas(1).build();
    }

    @Bean
    public RestClient produtosRestClient(@Value("${pedidos.produtos-url}") String produtosUrl) {
        // Sem timeout, um Produtos travado prenderia a thread do checkout indefinidamente
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(1));
        timeouts.setReadTimeout(Duration.ofSeconds(2));
        return RestClient.builder()
                .baseUrl(produtosUrl)
                .requestFactory(timeouts)
                .build();
    }
}
