package com.br.unifor.districommerce.pedidos.repositories;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.pedidos.model.Pedido;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PedidoRepository extends JpaRepository<Pedido, UUID> {

    List<Pedido> findByUsuarioIdOrderByCriadoEmDesc(UUID usuarioId);

    List<Pedido> findByStatusAndCriadoEmBefore(String status, Instant limite);

    /**
     * Listagem paginada do admin, mais recentes primeiro. Filtros opcionais (null = sem filtro):
     * status exato e busca pelo início do ID, por trecho da cidade de entrega ou do nome de um produto do pedido.
     * A busca chega com %, _ e \ já escapados (PedidoService). Ordenação fixa: o Pageable só define página e tamanho.
     */
    @Query(value = """
            SELECT p.* FROM pedidos.pedidos p
             WHERE (CAST(:status AS text) IS NULL OR p.status = CAST(:status AS text))
               AND (CAST(:busca AS text) IS NULL
                    OR CAST(p.id AS text) ILIKE CAST(:busca AS text) || '%'
                    OR p.endereco_entrega ->> 'cidade' ILIKE '%' || CAST(:busca AS text) || '%'
                    OR EXISTS (SELECT 1 FROM pedidos.pedido_itens i
                                WHERE i.pedido_id = p.id
                                  AND i.nome_produto ILIKE '%' || CAST(:busca AS text) || '%'))
             ORDER BY p.criado_em DESC
            """,
            countQuery = """
            SELECT count(*) FROM pedidos.pedidos p
             WHERE (CAST(:status AS text) IS NULL OR p.status = CAST(:status AS text))
               AND (CAST(:busca AS text) IS NULL
                    OR CAST(p.id AS text) ILIKE CAST(:busca AS text) || '%'
                    OR p.endereco_entrega ->> 'cidade' ILIKE '%' || CAST(:busca AS text) || '%'
                    OR EXISTS (SELECT 1 FROM pedidos.pedido_itens i
                                WHERE i.pedido_id = p.id
                                  AND i.nome_produto ILIKE '%' || CAST(:busca AS text) || '%'))
            """,
            nativeQuery = true)
    Page<Pedido> buscarAdmin(@Param("status") String status, @Param("busca") String busca, Pageable pageable);

    /** Quantidade e soma dos valores por status, para o resumo do painel admin. */
    @Query("SELECT p.status AS status, count(p) AS quantidade, coalesce(sum(p.valor), 0) AS valor "
            + "FROM Pedido p GROUP BY p.status")
    List<TotalPorStatus> totaisPorStatus();

    interface TotalPorStatus {
        String getStatus();

        long getQuantidade();

        BigDecimal getValor();
    }
}
