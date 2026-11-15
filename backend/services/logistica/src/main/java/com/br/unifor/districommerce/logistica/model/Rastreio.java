package com.br.unifor.districommerce.logistica.model;

import java.util.List;

/** Resposta de GET /logistica/entregas/{pedidoId}: a entrega e o trajeto percorrido, do mais antigo ao mais novo. */
public record Rastreio(
        Entrega entrega,
        List<Leitura> trajeto
) {
}
