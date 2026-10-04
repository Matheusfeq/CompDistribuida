package com.br.unifor.districommerce.produtos.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "produtos")
@Getter
@Setter
@NoArgsConstructor
public class Produto {

    @Id
    private UUID id;
    @NotBlank
    private String sku;
    @NotBlank
    private String nome;
    private String descricao;
    @NotNull
    @DecimalMin("0.00")
    private BigDecimal preco;
    private UUID categoriaId;

    // Atributos que variam por tipo de produto (cor, tamanho, autor...), guardados em JSONB
    @JdbcTypeCode(SqlTypes.JSON)
    private Map<String, Object> atributos;

    private boolean ativo = true;

    @CreationTimestamp
    private Instant criadoEm;
    @UpdateTimestamp
    private Instant atualizadoEm;
}
