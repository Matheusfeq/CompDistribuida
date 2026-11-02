package com.br.unifor.districommerce.pedidos.model;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record NovoPedidoRequest(
        @Valid @NotNull EnderecoSnapshot enderecoEntrega,
        @Valid @NotEmpty List<ItemSolicitado> itens
) {
    public record EnderecoSnapshot(
            @NotBlank @Pattern(regexp = "\\d{8}") String cep,
            @NotBlank String logradouro,
            @NotBlank String numero,
            String complemento,
            @NotBlank String bairro,
            @NotBlank String cidade,
            @NotBlank String uf
    ) {
    }

    public record ItemSolicitado(
            @NotNull UUID produtoId,
            @NotNull @Min(1) Integer quantidade
    ) {
    }
}
