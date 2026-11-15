package com.br.unifor.districommerce.pedidos.services;

import java.util.UUID;

import com.br.unifor.districommerce.pedidos.model.ProdutoRemoto;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

/**
 * Leitura síncrona do catálogo (preço e situação do produto) protegida por Resilience4j.
 * Fica numa classe separada do PedidoService porque as anotações funcionam por proxy:
 * chamada de dentro da própria classe não passaria pelo Retry nem pelo Circuit Breaker.
 *
 * Ordem: Retry( CircuitBreaker( chamada HTTP ) ). Cada tentativa conta no circuito;
 * com o circuito aberto a chamada falha na hora (CallNotPermittedException) e cai no fallback.
 * Configuração em application.yml (resilience4j.*.instances.produtos).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ProdutoClient {

    private final RestClient produtosRestClient;

    @Retry(name = "produtos", fallbackMethod = "catalogoIndisponivel")
    @CircuitBreaker(name = "produtos")
    public ProdutoRemoto buscar(UUID produtoId) {
        try {
            ProdutoRemoto produto = produtosRestClient.get()
                    .uri("/produtos/{id}", produtoId)
                    .retrieve()
                    .body(ProdutoRemoto.class);
            if (produto == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Produto não encontrado: " + produtoId);
            }
            return produto;
        } catch (HttpClientErrorException.NotFound e) {
            // 404 é resposta válida do catálogo, não falha técnica: não repete nem abre o circuito
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Produto não encontrado: " + produtoId);
        }
    }

    /** Chamado quando as tentativas acabam ou o circuito está aberto. */
    private ProdutoRemoto catalogoIndisponivel(UUID produtoId, Throwable erro) {
        if (erro instanceof ResponseStatusException e) {
            throw e; // erro de negócio (produto inexistente): repassa como veio
        }
        if (erro instanceof CallNotPermittedException) {
            log.warn("Circuito 'produtos' aberto; checkout recusado sem chamar o catálogo");
        } else {
            log.warn("Catálogo não respondeu para o produto {}: {}", produtoId, erro.toString());
        }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Catálogo indisponível no momento. Tente novamente em instantes.");
    }
}
