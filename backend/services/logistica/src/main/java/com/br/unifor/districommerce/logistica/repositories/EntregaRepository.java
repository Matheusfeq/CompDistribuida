package com.br.unifor.districommerce.logistica.repositories;

import java.time.Instant;
import java.util.UUID;

import com.br.unifor.districommerce.logistica.model.Entrega;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EntregaRepository extends JpaRepository<Entrega, UUID> {

    long countByVeiculoIdAndStatus(String veiculoId, String status);

    /**
     * O evento ENTREGUE chega com QoS 1 ("pelo menos uma vez") e pode vir repetido.
     * O update condicional garante que só a primeira cópia conclui a entrega (devolve 1; as outras, 0).
     */
    @Modifying
    @Query("UPDATE Entrega e SET e.status = 'ENTREGUE', e.entregueEm = :entregueEm WHERE e.pedidoId = :pedidoId AND e.status = 'EM_TRANSITO'")
    int concluirSeEmTransito(@Param("pedidoId") UUID pedidoId, @Param("entregueEm") Instant entregueEm);
}
