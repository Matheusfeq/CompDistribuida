package com.br.unifor.districommerce.pagamentos.model;

import jakarta.validation.constraints.NotNull;

public record MockConfigRequest(
        @NotNull Boolean aprovar
) {
}
