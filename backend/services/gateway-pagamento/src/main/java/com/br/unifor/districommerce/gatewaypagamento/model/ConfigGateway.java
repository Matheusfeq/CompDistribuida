package com.br.unifor.districommerce.gatewaypagamento.model;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record ConfigGateway(
        @NotNull
        @Pattern(regexp = "APROVAR|RECUSAR|FALHAR|LENTO", message = "modo deve ser APROVAR, RECUSAR, FALHAR ou LENTO")
        String modo
) {
}
