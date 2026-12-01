package com.br.unifor.districommerce.usuarios.repositories;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.TokenEmail;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TokenEmailRepository extends JpaRepository<TokenEmail, UUID> {

    Optional<TokenEmail> findByTokenHashAndTipo(String tokenHash, String tipo);

    /** Marca o token como usado só se ainda estiver válido; devolve 1 para quem conseguiu (uso único). */
    @Modifying
    @Query("""
            UPDATE TokenEmail t SET t.usadoEm = :agora
            WHERE t.id = :id AND t.usadoEm IS NULL AND t.expiraEm > :agora
            """)
    int consumir(@Param("id") UUID id, @Param("agora") Instant agora);

    /** Invalida os tokens pendentes de um tipo, para que só o mais recente valha. */
    @Modifying
    @Query("""
            UPDATE TokenEmail t SET t.usadoEm = :agora
            WHERE t.usuarioId = :usuarioId AND t.tipo = :tipo AND t.usadoEm IS NULL
            """)
    int invalidarPendentes(@Param("usuarioId") UUID usuarioId, @Param("tipo") String tipo, @Param("agora") Instant agora);

    @Modifying
    @Query("DELETE FROM TokenEmail t WHERE t.usuarioId = :usuarioId")
    int apagarDoUsuario(@Param("usuarioId") UUID usuarioId);
}
