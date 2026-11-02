package com.br.unifor.districommerce.pedidos.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "pedidos")
@Getter
@Setter
@NoArgsConstructor
public class Pedido {

    @Id
    private UUID id;
    private UUID usuarioId;
    private String status; // PENDENTE, PAGO, ENVIADO, ENTREGUE, CANCELADO
    private BigDecimal valor;
    private BigDecimal freteValor;
    private Integer prazoEntregaDias;

    @JdbcTypeCode(SqlTypes.JSON)
    private Map<String, Object> enderecoEntrega;

    private String codigoRastreio;
    private String motivoCancelamento;
    private Instant reembolsadoEm;
    private Instant enviadoEm;
    private Instant entregueEm;

    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private List<PedidoItem> itens = new ArrayList<>();

    @CreationTimestamp
    private Instant criadoEm;
    @UpdateTimestamp
    private Instant atualizadoEm;
}
