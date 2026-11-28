-- Schema "estoque" pertence ao usuário estoque_svc.

CREATE TABLE itens (
  produto_id    UUID        PRIMARY KEY,
  disponivel    INT         NOT NULL CHECK (disponivel >= 0),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reservas (
  id         UUID        PRIMARY KEY,
  pedido_id  UUID        NOT NULL,
  produto_id UUID        NOT NULL,
  quantidade INT         NOT NULL CHECK (quantidade > 0),
  status     VARCHAR(20) NOT NULL, -- RESERVADO, CONFIRMADO, LIBERADO, EXPIRADO
  expira_em  TIMESTAMPTZ NOT NULL,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_reservas_pedido ON reservas(pedido_id);
CREATE INDEX idx_reservas_status_expira ON reservas(status, expira_em);
