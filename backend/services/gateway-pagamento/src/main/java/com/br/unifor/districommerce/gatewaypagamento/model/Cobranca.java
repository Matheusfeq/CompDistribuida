package com.br.unifor.districommerce.gatewaypagamento.model;

import java.math.BigDecimal;
import java.time.Instant;

/** Resultado de uma cobrança. status: APROVADO ou RECUSADO. */
public record Cobranca(
        String id,
        String idempotencyKey,
        BigDecimal valor,
        String status,
        Instant processadoEm
) {
}
