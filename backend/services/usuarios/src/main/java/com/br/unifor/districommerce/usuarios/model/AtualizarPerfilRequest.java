package com.br.unifor.districommerce.usuarios.model;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AtualizarPerfilRequest(
        @NotBlank String nome,
        @NotBlank @Email String email,
        @Size(min = 8, max = 72, message = "novaSenha deve ter entre 8 e 72 caracteres") String novaSenha,
        String senhaAtual) { // obrigatória só para trocar e-mail ou senha
}
