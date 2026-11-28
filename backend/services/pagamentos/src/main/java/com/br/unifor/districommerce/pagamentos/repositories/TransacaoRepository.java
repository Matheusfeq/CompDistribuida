package com.br.unifor.districommerce.pagamentos.repositories;

import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.Transacao;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TransacaoRepository extends JpaRepository<Transacao, UUID> {

    Optional<Transacao> findByPedidoId(UUID pedidoId);

    /** Listagem do admin filtrada por status (índice idx_transacoes_status_criado, V4). */
    Page<Transacao> findByStatus(String status, Pageable pageable);

    /**
     * Pega a próxima transação PENDENTE cuja tentativa já venceu e trava a linha até o fim da transação.
     * SKIP LOCKED: se a outra réplica já travou essa linha, pula para a seguinte em vez de esperar,
     * então as 2 réplicas trabalham em paralelo sem cobrar o mesmo pedido.
     */
    @Query(value = """
            SELECT * FROM pagamentos.transacoes
             WHERE status = 'PENDENTE' AND proxima_tentativa_em <= now()
             ORDER BY proxima_tentativa_em
             LIMIT 1
               FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    Optional<Transacao> travarProximaPendente();

    // Updates condicionais: só mudam o status se ele ainda for o esperado (evita sobrescrever o worker)
    @Modifying(clearAutomatically = true)
    @Query("UPDATE Transacao t SET t.status = 'RECUSADO', t.motivo = :motivo, t.atualizadoEm = CURRENT_TIMESTAMP WHERE t.pedidoId = :pedidoId AND t.status = 'PENDENTE'")
    int recusarSePendente(@Param("pedidoId") UUID pedidoId, @Param("motivo") String motivo);

    @Modifying(clearAutomatically = true)
    @Query("UPDATE Transacao t SET t.status = 'REEMBOLSADO', t.atualizadoEm = CURRENT_TIMESTAMP WHERE t.pedidoId = :pedidoId AND t.status = 'APROVADO'")
    int reembolsarSeAprovado(@Param("pedidoId") UUID pedidoId);
}
