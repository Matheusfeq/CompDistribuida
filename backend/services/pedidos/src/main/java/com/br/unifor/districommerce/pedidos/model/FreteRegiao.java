package com.br.unifor.districommerce.pedidos.model;

import java.math.BigDecimal;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "frete_regiao")
@Getter
@Setter
@NoArgsConstructor
public class FreteRegiao {

    @Id
    private String digito;
    private BigDecimal valor;
    private int prazoDias;
}
