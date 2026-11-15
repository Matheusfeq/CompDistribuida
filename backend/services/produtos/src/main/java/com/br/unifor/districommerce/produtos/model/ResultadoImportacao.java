package com.br.unifor.districommerce.produtos.model;

import java.util.List;

/** Relatório da carga de produtos por CSV: as linhas válidas são criadas, as inválidas voltam em `erros`. */
public record ResultadoImportacao(
        int total,
        int criados,
        List<ErroImportacao> erros
) {
    public record ErroImportacao(
            long linha,
            String sku,
            String mensagem
    ) {
    }
}
