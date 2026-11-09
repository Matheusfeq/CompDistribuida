package com.br.unifor.districommerce.usuarios.repositories;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.Endereco;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EnderecoRepository extends JpaRepository<Endereco, UUID> {

    List<Endereco> findByUsuarioId(UUID usuarioId);

    Optional<Endereco> findByIdAndUsuarioId(UUID id, UUID usuarioId);
}
