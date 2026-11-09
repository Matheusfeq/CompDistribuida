package com.br.unifor.districommerce.pagamentos.repositories;

import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.Transacao;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TransacaoRepository extends JpaRepository<Transacao, UUID> {

    Optional<Transacao> findByPedidoId(UUID pedidoId);
}
