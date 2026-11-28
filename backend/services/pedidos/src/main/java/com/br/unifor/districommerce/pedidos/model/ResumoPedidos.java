package com.br.unifor.districommerce.pedidos.model;

import java.math.BigDecimal;
import java.util.Map;

/**
 * Totais de todos os pedidos para o painel admin (GET /admin/pedidos/resumo), calculados no banco.
 * Aprovados = PAGO, ENVIADO ou ENTREGUE. porStatus traz todos os status, com 0 quando não há pedido.
 */
public record ResumoPedidos(
        long totalPedidos,
        Map<String, Long> porStatus,
        long qtdAprovados,
        BigDecimal receitaAprovada,
        BigDecimal ticketMedio
) {
}
