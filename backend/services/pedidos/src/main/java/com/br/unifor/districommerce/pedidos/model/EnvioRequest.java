package com.br.unifor.districommerce.pedidos.model;

import jakarta.validation.constraints.NotBlank;

public record EnvioRequest(
        @NotBlank String codigoRastreio
) {
}
