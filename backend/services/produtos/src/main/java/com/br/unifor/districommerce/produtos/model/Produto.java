package com.br.unifor.districommerce.produtos.model;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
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
    // Código único definido na criação; nunca é alterado depois
    @NotBlank
    @Column(updatable = false)
    private String sku;
    @NotBlank
    private String nome;
    private String descricao;

    @Column(name = "imagem_url")
    private String imagemUrl;

    private UUID categoriaId;

    @Column(name = "qt_atacado")
    private Integer qtAtacado;

    @Valid
    @NotEmpty
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "catalogo_precos", joinColumns = @JoinColumn(name = "produto_id"))
    @OrderBy("tipo ASC")
    private List<ItemPreco> precos = new ArrayList<>();

    // Atributos que variam por tipo de produto (cor, tamanho, autor...), guardados em JSONB
    @JdbcTypeCode(SqlTypes.JSON)
    private Map<String, Object> atributos;

    private boolean ativo = true;

    @CreationTimestamp
    private Instant criadoEm;
    @UpdateTimestamp
    private Instant atualizadoEm;
}
