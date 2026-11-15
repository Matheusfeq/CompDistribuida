#!/bin/sh
# Roda uma única vez, quando o volume do PostgreSQL está vazio.
# Cada serviço tem seu usuário e seu schema, sem acesso ao schema dos outros.
set -e

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v usuarios_pwd="${USUARIOS_DB_PASSWORD:-usuarios_dev}" \
  -v produtos_pwd="${PRODUTOS_DB_PASSWORD:-produtos_dev}" \
  -v pedidos_pwd="${PEDIDOS_DB_PASSWORD:-pedidos_dev}" \
  -v estoque_pwd="${ESTOQUE_DB_PASSWORD:-estoque_dev}" \
  -v pagamentos_pwd="${PAGAMENTOS_DB_PASSWORD:-pagamentos_dev}" \
  -v logistica_pwd="${LOGISTICA_DB_PASSWORD:-logistica_dev}" <<'SQL'
CREATE ROLE usuarios_svc LOGIN PASSWORD :'usuarios_pwd';
CREATE SCHEMA usuarios AUTHORIZATION usuarios_svc;

CREATE ROLE produtos_svc LOGIN PASSWORD :'produtos_pwd';
CREATE SCHEMA catalogo AUTHORIZATION produtos_svc;

CREATE ROLE pedidos_svc LOGIN PASSWORD :'pedidos_pwd';
CREATE SCHEMA pedidos AUTHORIZATION pedidos_svc;

CREATE ROLE estoque_svc LOGIN PASSWORD :'estoque_pwd';
CREATE SCHEMA estoque AUTHORIZATION estoque_svc;

CREATE ROLE pagamentos_svc LOGIN PASSWORD :'pagamentos_pwd';
CREATE SCHEMA pagamentos AUTHORIZATION pagamentos_svc;

CREATE ROLE logistica_svc LOGIN PASSWORD :'logistica_pwd';
CREATE SCHEMA logistica AUTHORIZATION logistica_svc;
SQL
