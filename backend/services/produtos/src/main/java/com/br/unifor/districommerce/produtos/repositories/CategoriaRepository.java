package com.br.unifor.districommerce.produtos.repositories;

import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.Categoria;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoriaRepository extends JpaRepository<Categoria, UUID> {

    boolean existsByPaiId(UUID paiId);
}
