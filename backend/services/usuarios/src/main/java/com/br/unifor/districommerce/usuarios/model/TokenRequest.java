package com.br.unifor.districommerce.usuarios.model;

import jakarta.validation.constraints.NotBlank;

public record TokenRequest(@NotBlank String token) {
}
