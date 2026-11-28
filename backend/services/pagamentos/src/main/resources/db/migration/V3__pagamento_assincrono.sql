-- Pagamento assíncrono (docs/decisoes.md, E.3): a transação nasce PENDENTE e um worker
-- chama o gateway externo, com novas tentativas agendadas em proxima_tentativa_em.

ALTER TABLE transacoes
  ADD COLUMN motivo               VARCHAR(50),  -- RECUSADO_PELO_GATEWAY, GATEWAY_INDISPONIVEL, PEDIDO_CANCELADO
  ADD COLUMN proxima_tentativa_em TIMESTAMPTZ;

ALTER TABLE transacoes ALTER COLUMN tentativas SET DEFAULT 0;

-- O worker busca: status = 'PENDENTE' AND proxima_tentativa_em <= now()
CREATE INDEX idx_transacoes_pendentes ON transacoes(status, proxima_tentativa_em);
