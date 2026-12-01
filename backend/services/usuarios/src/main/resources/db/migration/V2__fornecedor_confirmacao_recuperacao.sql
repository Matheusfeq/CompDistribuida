-- Papel FORNECEDOR cabe no VARCHAR(10) de usuarios.papel, sem mudança de coluna.

-- Contas já existentes (inclusive as semeadas) continuam entrando: nascem confirmadas.
-- Só o cadastro público grava false e exige a confirmação por e-mail.
ALTER TABLE usuarios ADD COLUMN email_confirmado BOOLEAN NOT NULL DEFAULT true;

-- Tokens de confirmação de e-mail e de recuperação de senha. Guarda só o hash SHA-256 do token.
CREATE TABLE tokens_email (
  id          UUID PRIMARY KEY,
  usuario_id  UUID        NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo        VARCHAR(20) NOT NULL,  -- CONFIRMACAO, RECUPERACAO
  token_hash  VARCHAR(64) NOT NULL UNIQUE,
  expira_em   TIMESTAMPTZ NOT NULL,
  usado_em    TIMESTAMPTZ
);

CREATE INDEX idx_tokens_email_usuario ON tokens_email (usuario_id);
