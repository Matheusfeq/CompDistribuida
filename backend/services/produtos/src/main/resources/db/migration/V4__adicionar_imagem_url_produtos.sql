-- Adiciona coluna imagem_url na tabela produtos e popula imagens dos itens de demonstração.

ALTER TABLE produtos
  ADD COLUMN imagem_url TEXT;

UPDATE produtos
   SET imagem_url = 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=600&q=80'
 WHERE id = '22222222-0000-0000-0000-000000000001';

UPDATE produtos
   SET imagem_url = 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=600&q=80'
 WHERE id = '22222222-0000-0000-0000-000000000002';

UPDATE produtos
   SET imagem_url = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80'
 WHERE id = '22222222-0000-0000-0000-000000000003';

UPDATE produtos
   SET imagem_url = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=600&q=80'
 WHERE id = '22222222-0000-0000-0000-000000000004';
