-- Idempotência do consumidor: um event_id só é aplicado uma vez (docs/decisoes.md, E.2).
CREATE TABLE eventos_processados (
  event_id      UUID        PRIMARY KEY,
  processado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
