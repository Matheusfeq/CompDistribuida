package com.br.unifor.districommerce.gatewaypagamento.model;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

public record CobrancaRequest(
        @NotNull @DecimalMin("0.00") BigDecimal valor
) {
}
