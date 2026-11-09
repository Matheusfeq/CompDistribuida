package com.br.unifor.districommerce.produtos.model;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ItemPreco {

    public static final int TIPO_VAREJO = 1;
    public static final int TIPO_ATACADO = 2;

    @NotNull
    @Column(nullable = false)
    private Integer tipo; // 1 = VAREJO, 2 = ATACADO

    @NotNull
    @DecimalMin("0.00")
    @Column(nullable = false)
    private BigDecimal preco;
}
