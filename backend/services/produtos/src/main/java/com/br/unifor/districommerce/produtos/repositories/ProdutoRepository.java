package com.br.unifor.districommerce.produtos.repositories;

import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.Produto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProdutoRepository extends JpaRepository<Produto, UUID> {

    Page<Produto> findByAtivoTrueAndNomeContainingIgnoreCase(String nome, Pageable pageable);

    Page<Produto> findByAtivoTrueAndCategoriaIdAndNomeContainingIgnoreCase(UUID categoriaId, String nome, Pageable pageable);

    boolean existsBySku(String sku);

    boolean existsByCategoriaId(UUID categoriaId);
}
