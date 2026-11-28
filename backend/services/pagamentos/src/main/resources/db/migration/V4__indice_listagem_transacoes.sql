-- Listagem paginada do admin (GET /pagamentos/admin/transacoes): mais recentes primeiro,
-- com ou sem filtro por status. Sem estes índices, cada página ordenava a tabela inteira.
CREATE INDEX idx_transacoes_criado ON transacoes(criado_em DESC);
CREATE INDEX idx_transacoes_status_criado ON transacoes(status, criado_em DESC);
