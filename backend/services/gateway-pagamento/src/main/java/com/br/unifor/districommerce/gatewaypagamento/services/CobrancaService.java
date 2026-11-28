package com.br.unifor.districommerce.gatewaypagamento.services;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import com.br.unifor.districommerce.gatewaypagamento.model.Cobranca;
import com.br.unifor.districommerce.gatewaypagamento.model.CobrancaRequest;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Simula um gateway de pagamento externo, com falhas configuráveis para testar
 * a resiliência do serviço de Pagamentos. Guarda as cobranças em memória:
 * é um mock, reiniciar o container zera tudo.
 */
@Service
@Slf4j
public class CobrancaService {

    @Value("${gateway.modo-inicial:APROVAR}")
    private String modoInicial;

    @Value("${gateway.atraso-lento-ms:5000}")
    private long atrasoLentoMs;

    private volatile String modo;

    // Idempotência: a mesma chave (pedido_id) devolve sempre a mesma cobrança, sem cobrar duas vezes
    private final Map<String, Cobranca> cobrancasPorChave = new ConcurrentHashMap<>();

    @PostConstruct
    void init() {
        modo = modoInicial;
    }

    public String getModo() {
        return modo;
    }

    public void setModo(String novoModo) {
        log.info("Modo do gateway: {} -> {}", modo, novoModo);
        modo = novoModo;
    }

    public Cobranca cobrar(String idempotencyKey, CobrancaRequest request) {
        Cobranca existente = cobrancasPorChave.get(idempotencyKey);
        if (existente != null) {
            log.info("Cobrança repetida para a chave {}; devolvendo o resultado anterior ({})", idempotencyKey, existente.status());
            return existente;
        }

        if ("FALHAR".equals(modo)) {
            log.warn("Modo FALHAR: respondendo 503 para a chave {}", idempotencyKey);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Gateway de pagamento indisponível");
        }
        if ("LENTO".equals(modo)) {
            log.warn("Modo LENTO: segurando a resposta por {} ms", atrasoLentoMs);
            dormir(atrasoLentoMs);
        }

        String status = "RECUSAR".equals(modo) ? "RECUSADO" : "APROVADO";
        Cobranca cobranca = new Cobranca("gw-" + UUID.randomUUID().toString().substring(0, 8),
                idempotencyKey, request.valor(), status, Instant.now());

        // putIfAbsent: se duas chamadas com a mesma chave chegarem juntas, vale a primeira
        Cobranca anterior = cobrancasPorChave.putIfAbsent(idempotencyKey, cobranca);
        Cobranca resultado = anterior != null ? anterior : cobranca;
        log.info("Cobrança {} para a chave {}: {} (R$ {})", resultado.id(), idempotencyKey, resultado.status(), resultado.valor());
        return resultado;
    }

    private void dormir(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
