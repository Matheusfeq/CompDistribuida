package com.br.unifor.districommerce.usuarios.repositories;

import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UsuarioRepository extends JpaRepository<Usuario, UUID> {

    Optional<Usuario> findByEmail(String email);

    boolean existsByEmail(String email);
}
