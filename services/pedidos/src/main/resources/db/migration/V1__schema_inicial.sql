-- Schema "pedidos" pertence ao usuário pedidos_svc.

CREATE TABLE pedidos (
  id                  UUID          PRIMARY KEY,
  usuario_id          UUID          NOT NULL,
  status              VARCHAR(20)   NOT NULL, -- PENDENTE, PAGO, ENVIADO, ENTREGUE, CANCELADO
  valor               NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  frete_valor         NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (frete_valor >= 0),
  prazo_entrega_dias  INT,
  endereco_entrega    JSONB         NOT NULL,
  codigo_rastreio     VARCHAR(30),
  motivo_cancelamento VARCHAR(50),
  reembolsado_em      TIMESTAMPTZ,
  enviado_em          TIMESTAMPTZ,
  entregue_em         TIMESTAMPTZ,
  criado_em           TIMESTAMPTZ   NOT NULL DEFAULT now(),
  atualizado_em       TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE pedido_itens (
  id             UUID          PRIMARY KEY,
  pedido_id      UUID          NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  produto_id     UUID          NOT NULL,
  nome_produto   VARCHAR(200)  NOT NULL,
  quantidade     INT           NOT NULL CHECK (quantidade > 0),
  tipo_preco     INT           NOT NULL CHECK (tipo_preco IN (1, 2)), -- 1 = VAREJO, 2 = ATACADO
  preco_unitario NUMERIC(10,2) NOT NULL CHECK (preco_unitario >= 0)
);

CREATE TABLE frete_regiao (
  digito     VARCHAR(1)    PRIMARY KEY,
  valor      NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  prazo_dias INT           NOT NULL CHECK (prazo_dias > 0)
);

CREATE INDEX idx_pedidos_usuario ON pedidos(usuario_id, criado_em DESC);
CREATE INDEX idx_pedidos_status_criado ON pedidos(status, criado_em);

INSERT INTO frete_regiao (digito, valor, prazo_dias) VALUES
  ('0', 25.00, 3), ('1', 25.00, 3), ('2', 30.00, 4), ('3', 30.00, 4),
  ('4', 35.00, 5), ('5', 35.00, 5), ('6', 40.00, 6), ('7', 40.00, 6),
  ('8', 45.00, 7), ('9', 45.00, 7);
