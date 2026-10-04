-- O schema "catalogo" é criado pelo script de init do PostgreSQL (dono: produtos_svc).

CREATE TABLE categorias (
  id     UUID PRIMARY KEY,
  nome   VARCHAR(100) NOT NULL,
  pai_id UUID REFERENCES categorias(id)
);

CREATE TABLE produtos (
  id            UUID PRIMARY KEY,
  sku           VARCHAR(50)  NOT NULL UNIQUE,
  nome          VARCHAR(200) NOT NULL,
  descricao     TEXT,
  preco         NUMERIC(10,2) NOT NULL CHECK (preco >= 0),
  categoria_id  UUID REFERENCES categorias(id),
  atributos     JSONB,
  ativo         BOOLEAN      NOT NULL DEFAULT true,
  criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ  NOT NULL DEFAULT now()
);
