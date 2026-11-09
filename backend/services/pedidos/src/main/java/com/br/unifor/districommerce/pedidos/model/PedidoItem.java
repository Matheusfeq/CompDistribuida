package com.br.unifor.districommerce.pedidos.model;

import java.math.BigDecimal;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "pedido_itens")
@Getter
@Setter
@NoArgsConstructor
public class PedidoItem {

    @Id
    private UUID id;

    @JsonIgnore
    @ManyToOne
    @JoinColumn(name = "pedido_id", nullable = false)
    private Pedido pedido;

    private UUID produtoId;
    private String nomeProduto;

    @Column(name = "imagem_url")
    private String imagemUrl;

    private int quantidade;
    private int tipoPreco; // 1 = VAREJO, 2 = ATACADO
    private BigDecimal precoUnitario;
}
