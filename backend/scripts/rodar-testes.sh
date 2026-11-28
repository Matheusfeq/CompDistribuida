#!/usr/bin/env bash
# Roda os testes unitários dos serviços num container Maven (não precisa de Java local)
# e gera relatorios/relatorio-testes.csv a partir dos relatórios do Surefire.
#
# Uso: ./backend/scripts/rodar-testes.sh                 (todos os serviços com testes)
#      ./backend/scripts/rodar-testes.sh estoque pedidos  (só os informados)
set -u

# Git Bash no Windows converte caminhos dos argumentos; o docker precisa deles como estão
export MSYS_NO_PATHCONV=1

raiz="$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))"
servicos="${*:-usuarios produtos pedidos estoque pagamentos logistica}"
falhou=0

for servico in $servicos; do
  echo "==> Testando $servico"
  rm -rf "$raiz/backend/services/$servico/target/surefire-reports"
  docker run --rm \
    -v "$raiz/backend/services/$servico:/app" \
    -v districommerce-m2:/root/.m2 \
    -w /app \
    maven:3.9-eclipse-temurin-21 \
    mvn -B -q test || falhou=1
done

echo "==> Gerando relatorios/relatorio-testes.csv"
docker run --rm -v "$raiz:/repo" -w /repo python:3.12-alpine \
  python backend/scripts/relatorio-testes.py $servicos || falhou=1

exit $falhou
