package com.br.unifor.districommerce.pagamentos.model;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record ConfigGatewayRequest(
        @NotNull
        @Pattern(regexp = "APROVAR|RECUSAR|FALHAR|LENTO", message = "modo deve ser APROVAR, RECUSAR, FALHAR ou LENTO")
        String modo
) {
}
