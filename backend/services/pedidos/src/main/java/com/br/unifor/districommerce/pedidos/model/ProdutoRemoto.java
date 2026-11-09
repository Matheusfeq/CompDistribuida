package com.br.unifor.districommerce.pedidos.model;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record ProdutoRemoto(
        UUID id,
        String sku,
        String nome,
        String imagemUrl,
        Integer qtAtacado,
        List<ItemPrecoRemoto> precos,
        boolean ativo
) {
    public record ItemPrecoRemoto(
            Integer tipo,
            BigDecimal preco
    ) {
    }
}
