-- Evolução do catálogo: suporte a catálogo de preços por modalidade (1 = VAREJO, 2 = ATACADO)
-- e quantidade mínima para atacado (qt_atacado) no produto.

ALTER TABLE produtos
  ADD COLUMN qt_atacado INT CHECK (qt_atacado IS NULL OR qt_atacado >= 2);

CREATE TABLE catalogo_precos (
  produto_id UUID          NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  tipo       INT           NOT NULL CHECK (tipo IN (1, 2)),
  preco      NUMERIC(10,2) NOT NULL CHECK (preco >= 0),
  PRIMARY KEY (produto_id, tipo)
);

-- Migra o preço único anterior para a modalidade 1 (VAREJO)
INSERT INTO catalogo_precos (produto_id, tipo, preco)
SELECT id, 1, preco FROM produtos;

ALTER TABLE produtos
  DROP COLUMN preco;

-- Configura atacado nos produtos de demonstração (Smartphone X20 permanece somente varejo)
UPDATE produtos SET qt_atacado = 5  WHERE id = '22222222-0000-0000-0000-000000000001';
UPDATE produtos SET qt_atacado = 3  WHERE id = '22222222-0000-0000-0000-000000000003';
UPDATE produtos SET qt_atacado = 10 WHERE id = '22222222-0000-0000-0000-000000000004';

INSERT INTO catalogo_precos (produto_id, tipo, preco) VALUES
  ('22222222-0000-0000-0000-000000000001', 2, 1699.90),
  ('22222222-0000-0000-0000-000000000003', 2,  299.90),
  ('22222222-0000-0000-0000-000000000004', 2,  149.90);
