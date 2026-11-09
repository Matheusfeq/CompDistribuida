package com.br.unifor.districommerce.pagamentos.repositories;

import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.CancelamentoRecebido;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CancelamentoRecebidoRepository extends JpaRepository<CancelamentoRecebido, UUID> {
}
