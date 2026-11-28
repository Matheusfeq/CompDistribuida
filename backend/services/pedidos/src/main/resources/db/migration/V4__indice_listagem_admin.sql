-- Listagem paginada do admin (GET /admin/pedidos) sem filtro de status: mais recentes primeiro.
-- Com filtro de status, o idx_pedidos_status_criado (V1) já atende.
CREATE INDEX idx_pedidos_criado ON pedidos(criado_em DESC);
