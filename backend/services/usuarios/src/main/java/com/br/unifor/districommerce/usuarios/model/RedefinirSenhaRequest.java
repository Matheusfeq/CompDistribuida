package com.br.unifor.districommerce.usuarios.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record RedefinirSenhaRequest(
        @NotBlank String token,
        @NotNull @Size(min = 8, max = 72, message = "novaSenha deve ter entre 8 e 72 caracteres") String novaSenha) {
}
