package com.br.unifor.districommerce.pagamentos.model;

/**
 * Para a tela do admin: modo do gateway simulado e estado do circuito Pagamentos -> Gateway.
 * modo é null quando o gateway não respondeu. circuito: CLOSED, OPEN ou HALF_OPEN.
 */
public record EstadoGateway(
        String modo,
        String circuito
) {
}
