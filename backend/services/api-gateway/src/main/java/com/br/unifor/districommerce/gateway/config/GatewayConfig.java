package com.br.unifor.districommerce.gateway.config;

import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.servlet.function.RouterFunction;
import org.springframework.web.servlet.function.ServerResponse;

import static org.springframework.cloud.gateway.server.mvc.filter.BeforeFilterFunctions.uri;
import static org.springframework.cloud.gateway.server.mvc.handler.GatewayRouterFunctions.route;
import static org.springframework.cloud.gateway.server.mvc.handler.HandlerFunctions.http;
import static org.springframework.cloud.gateway.server.mvc.predicate.GatewayRequestPredicates.path;

@Configuration
public class GatewayConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .cors(Customizer.withDefaults())
                .csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/actuator/health/**", "/actuator/prometheus", "/error").permitAll()
                        .requestMatchers("/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/produtos/**", "/categorias/**", "/estoque/**", "/pedidos/frete").permitAll()
                        .requestMatchers("/admin/**", "/pagamentos/admin/**", "/logistica/admin/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/produtos/**", "/categorias/**", "/estoque/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/produtos/**", "/categorias/**", "/estoque/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/produtos/**", "/categorias/**", "/estoque/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()));
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(List.of("*"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Authorization", "Content-Type"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public RouterFunction<ServerResponse> usuariosRoutes(@Value("${gateway.usuarios-url}") String usuariosUrl) {
        return route("usuarios")
                .route(path("/auth/**", "/usuarios/**"), http())
                .before(uri(usuariosUrl))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> produtosRoutes(@Value("${gateway.produtos-url}") String produtosUrl) {
        return route("produtos")
                .route(path("/produtos/**", "/categorias/**"), http())
                .before(uri(produtosUrl))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> pedidosRoutes(@Value("${gateway.pedidos-url}") String pedidosUrl) {
        return route("pedidos")
                .route(path("/pedidos/**", "/admin/pedidos/**"), http())
                .before(uri(pedidosUrl))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> estoqueRoutes(@Value("${gateway.estoque-url}") String estoqueUrl) {
        return route("estoque")
                .route(path("/estoque/**"), http())
                .before(uri(estoqueUrl))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> pagamentosRoutes(@Value("${gateway.pagamentos-url}") String pagamentosUrl) {
        return route("pagamentos")
                .route(path("/pagamentos/**"), http())
                .before(uri(pagamentosUrl))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> logisticaRoutes(@Value("${gateway.logistica-url}") String logisticaUrl) {
        return route("logistica")
                .route(path("/logistica/**"), http())
                .before(uri(logisticaUrl))
                .build();
    }
}
