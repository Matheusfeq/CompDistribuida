package com.br.unifor.districommerce.pagamentos.services;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.RespostaGateway;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/**
 * Chamadas HTTP ao gateway de pagamento externo (serviço gateway-pagamento).
 * Classe separada porque o @CircuitBreaker funciona por proxy.
 *
 * Sem fallback: quem chama (o worker do PagamentoService) decide o que fazer com cada falha.
 * Com o circuito aberto, cobrar() lança CallNotPermittedException na hora, sem ir à rede.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class GatewayPagamentoClient {

    public static final String CIRCUITO = "gateway-pagamento";

    private final RestClient gatewayRestClient;
    private final CircuitBreakerRegistry circuitBreakerRegistry;

    /** Registra no log cada mudança de estado do circuito (base da linha do tempo do teste de tolerância a falhas). */
    @PostConstruct
    void registrarLogDoCircuito() {
        circuitBreakerRegistry.circuitBreaker(CIRCUITO).getEventPublisher()
                .onStateTransition(evento -> log.warn("Circuito '{}' mudou de estado: {}",
                        evento.getCircuitBreakerName(), evento.getStateTransition()));
    }

    @CircuitBreaker(name = CIRCUITO)
    public RespostaGateway cobrar(UUID pedidoId, BigDecimal valor) {
        return gatewayRestClient.post()
                .uri("/cobrancas")
                .header("Idempotency-Key", pedidoId.toString()) // retry nunca cobra duas vezes
                .body(Map.of("valor", valor))
                .retrieve()
                .body(RespostaGateway.class);
    }

    public String estadoDoCircuito() {
        return circuitBreakerRegistry.circuitBreaker(CIRCUITO).getState().name();
    }

    // Configuração do mock (tela do admin): fora do circuito, não é tráfego de pagamento
    @SuppressWarnings("unchecked")
    public String consultarModo() {
        Map<String, String> config = gatewayRestClient.get().uri("/config").retrieve().body(Map.class);
        return config == null ? null : config.get("modo");
    }

    @SuppressWarnings("unchecked")
    public String configurarModo(String modo) {
        Map<String, String> config = gatewayRestClient.put().uri("/config")
                .body(Map.of("modo", modo))
                .retrieve()
                .body(Map.class);
        return config == null ? null : config.get("modo");
    }
}
