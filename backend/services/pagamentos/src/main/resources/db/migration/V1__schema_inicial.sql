-- Schema "pagamentos" pertence ao usuário pagamentos_svc.

CREATE TABLE transacoes (
  id            UUID          PRIMARY KEY,
  pedido_id     UUID          NOT NULL UNIQUE,
  valor         NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  gateway_id    VARCHAR(100),
  status        VARCHAR(20)   NOT NULL, -- PENDENTE, APROVADO, RECUSADO, REEMBOLSADO
  tentativas    INT           NOT NULL DEFAULT 1,
  criado_em     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE cancelamentos_recebidos (
  pedido_id    UUID        PRIMARY KEY,
  cancelado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
