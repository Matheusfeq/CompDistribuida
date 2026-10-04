#!/bin/sh
# Roda uma única vez, quando o volume do PostgreSQL está vazio.
# Cada serviço tem seu usuário e seu schema, sem acesso ao schema dos outros.
set -e

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v usuarios_pwd="$USUARIOS_DB_PASSWORD" \
  -v produtos_pwd="$PRODUTOS_DB_PASSWORD" <<'SQL'
CREATE ROLE usuarios_svc LOGIN PASSWORD :'usuarios_pwd';
CREATE SCHEMA usuarios AUTHORIZATION usuarios_svc;

CREATE ROLE produtos_svc LOGIN PASSWORD :'produtos_pwd';
CREATE SCHEMA catalogo AUTHORIZATION produtos_svc;
SQL
