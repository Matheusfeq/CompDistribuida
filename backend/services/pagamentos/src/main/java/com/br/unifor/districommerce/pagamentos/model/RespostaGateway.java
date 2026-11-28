package com.br.unifor.districommerce.pagamentos.model;

/** O que o gateway externo devolve em POST /cobrancas. status: APROVADO ou RECUSADO. */
public record RespostaGateway(
        String id,
        String status
) {
}
