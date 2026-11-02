package com.br.unifor.districommerce.estoque.model;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record AjusteEstoqueRequest(
        @NotNull @Min(0) Integer disponivel
) {
}
