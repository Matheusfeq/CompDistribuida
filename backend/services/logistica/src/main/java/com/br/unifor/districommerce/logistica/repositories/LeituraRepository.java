package com.br.unifor.districommerce.logistica.repositories;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.logistica.model.Leitura;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LeituraRepository extends JpaRepository<Leitura, Long> {

    List<Leitura> findTop300ByPedidoIdOrderByLidoEmDesc(UUID pedidoId);
}
