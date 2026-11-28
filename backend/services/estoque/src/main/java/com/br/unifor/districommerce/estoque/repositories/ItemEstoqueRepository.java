package com.br.unifor.districommerce.estoque.repositories;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.estoque.model.ItemEstoque;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ItemEstoqueRepository extends JpaRepository<ItemEstoque, UUID> {

    List<ItemEstoque> findByProdutoIdIn(List<UUID> produtoIds);

    @Modifying
    @Query("UPDATE ItemEstoque i SET i.disponivel = i.disponivel - :qtd, i.atualizadoEm = CURRENT_TIMESTAMP WHERE i.produtoId = :produtoId AND i.disponivel >= :qtd")
    int decrementarDisponivel(@Param("produtoId") UUID produtoId, @Param("qtd") int qtd);

    @Modifying
    @Query("UPDATE ItemEstoque i SET i.disponivel = i.disponivel + :qtd, i.atualizadoEm = CURRENT_TIMESTAMP WHERE i.produtoId = :produtoId")
    int incrementarDisponivel(@Param("produtoId") UUID produtoId, @Param("qtd") int qtd);
}
