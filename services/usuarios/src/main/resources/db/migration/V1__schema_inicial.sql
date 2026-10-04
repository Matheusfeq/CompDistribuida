-- O schema "usuarios" é criado pelo script de init do PostgreSQL (dono: usuarios_svc).

CREATE TABLE usuarios (
  id         UUID PRIMARY KEY,
  email      VARCHAR(255) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  nome       VARCHAR(150) NOT NULL,
  papel      VARCHAR(10)  NOT NULL DEFAULT 'CLIENTE',  -- CLIENTE, ADMIN
  criado_em  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE enderecos (
  id          UUID PRIMARY KEY,
  usuario_id  UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  cep         VARCHAR(8)   NOT NULL,
  logradouro  VARCHAR(200) NOT NULL,
  numero      VARCHAR(20)  NOT NULL,
  complemento VARCHAR(100),
  bairro      VARCHAR(100) NOT NULL,
  cidade      VARCHAR(100) NOT NULL,
  uf          VARCHAR(2)   NOT NULL
);
