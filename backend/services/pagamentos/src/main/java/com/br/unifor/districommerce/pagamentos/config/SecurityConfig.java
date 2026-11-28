package com.br.unifor.districommerce.pagamentos.config;

import java.time.Duration;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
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
                        // Estado do circuito Pagamentos -> Gateway (porta do serviço, não passa pelo API Gateway)
                        .requestMatchers("/actuator/health", "/actuator/circuitbreakers", "/actuator/circuitbreakerevents/**").permitAll()
                        .requestMatchers("/pagamentos/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()));
        return http.build();
    }

    @Bean
    public NewTopic pagamentosEventsTopic() {
        return TopicBuilder.name("pagamentos-events").partitions(3).replicas(1).build();
    }

    @Bean
    public RestClient gatewayRestClient(@Value("${pagamentos.gateway-url}") String gatewayUrl) {
        // Timeout de leitura de 3s: o modo LENTO do gateway (5s) estoura e conta como falha no circuito
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(1));
        timeouts.setReadTimeout(Duration.ofSeconds(3));
        return RestClient.builder()
                .baseUrl(gatewayUrl)
                .requestFactory(timeouts)
                .build();
    }
}
