package com.br.unifor.districommerce.pedidos.repositories;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.pedidos.model.Pedido;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PedidoRepository extends JpaRepository<Pedido, UUID> {

    List<Pedido> findByUsuarioIdOrderByCriadoEmDesc(UUID usuarioId);

    List<Pedido> findAllByOrderByCriadoEmDesc();

    List<Pedido> findByStatusAndCriadoEmBefore(String status, Instant limite);
}
