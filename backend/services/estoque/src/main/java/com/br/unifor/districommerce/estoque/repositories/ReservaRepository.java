package com.br.unifor.districommerce.estoque.repositories;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.estoque.model.Reserva;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReservaRepository extends JpaRepository<Reserva, UUID> {

    List<Reserva> findByPedidoId(UUID pedidoId);

    List<Reserva> findByStatusAndExpiraEmBefore(String status, Instant agora);

    @Modifying
    @Query("UPDATE Reserva r SET r.status = :novoStatus WHERE r.id = :id AND r.status = :statusAtual")
    int atualizarStatusCondicional(@Param("id") UUID id,
                                   @Param("statusAtual") String statusAtual,
                                   @Param("novoStatus") String novoStatus);
}
