-- Dados para demonstração

INSERT INTO categorias (id, nome, pai_id) VALUES
  ('11111111-0000-0000-0000-000000000001', 'Eletrônicos', NULL),
  ('11111111-0000-0000-0000-000000000002', 'Celulares',   '11111111-0000-0000-0000-000000000001'),
  ('11111111-0000-0000-0000-000000000003', 'Livros',      NULL);

INSERT INTO produtos (id, sku, nome, descricao, preco, categoria_id, atributos) VALUES
  ('22222222-0000-0000-0000-000000000001', 'CEL-001', 'Smartphone X10', 'Tela 6.5", 128 GB', 1899.90,
   '11111111-0000-0000-0000-000000000002', '{"cor": "preto", "armazenamento_gb": 128}'),
  ('22222222-0000-0000-0000-000000000002', 'CEL-002', 'Smartphone X20', 'Tela 6.7", 256 GB', 2799.00,
   '11111111-0000-0000-0000-000000000002', '{"cor": "azul", "armazenamento_gb": 256}'),
  ('22222222-0000-0000-0000-000000000003', 'FON-001', 'Fone Bluetooth', 'Cancelamento de ruído', 349.90,
   '11111111-0000-0000-0000-000000000001', '{"cor": "branco"}'),
  ('22222222-0000-0000-0000-000000000004', 'LIV-001', 'Sistemas Distribuídos', 'Livro-texto da disciplina', 189.00,
   '11111111-0000-0000-0000-000000000003', '{"autor": "Coulouris", "paginas": 1048}');
