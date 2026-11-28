-- Schema "logistica" pertence ao usuário logistica_svc (docs/decisoes.md, E.4).

-- Uma entrega por pedido enviado; guarda a última leitura para a consulta ser barata
CREATE TABLE entregas (
  pedido_id          UUID         PRIMARY KEY,
  usuario_id         UUID         NOT NULL,      -- dono do pedido (vem no PedidoEnviado)
  veiculo_id         VARCHAR(50)  NOT NULL,
  codigo_rastreio    VARCHAR(30),
  status             VARCHAR(20)  NOT NULL,      -- EM_TRANSITO, ENTREGUE
  ultima_latitude    DOUBLE PRECISION,
  ultima_longitude   DOUBLE PRECISION,
  ultima_temperatura DOUBLE PRECISION,
  ultima_leitura_em  TIMESTAMPTZ,
  criado_em          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  entregue_em        TIMESTAMPTZ
);

-- Telemetria recebida por MQTT (trajeto do veículo)
CREATE TABLE leituras (
  id          BIGSERIAL        PRIMARY KEY,
  pedido_id   UUID             NOT NULL REFERENCES entregas(pedido_id) ON DELETE CASCADE,
  veiculo_id  VARCHAR(50)      NOT NULL,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  temperatura DOUBLE PRECISION,
  lido_em     TIMESTAMPTZ      NOT NULL
);

-- Situação de cada veículo: ONLINE ao conectar, OFFLINE pelo Last Will do MQTT
CREATE TABLE veiculos (
  id            VARCHAR(50) PRIMARY KEY,
  status        VARCHAR(20) NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE eventos_processados (
  event_id      UUID        PRIMARY KEY,
  processado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_leituras_pedido ON leituras(pedido_id, lido_em);
CREATE INDEX idx_entregas_veiculo_status ON entregas(veiculo_id, status);
