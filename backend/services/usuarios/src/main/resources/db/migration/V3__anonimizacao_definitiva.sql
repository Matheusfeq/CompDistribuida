-- Marca a conta anonimizada (LGPD). Com ela preenchida, o serviço recusa a conta mesmo com um JWT ainda válido.
ALTER TABLE usuarios ADD COLUMN anonimizado_em TIMESTAMPTZ;
