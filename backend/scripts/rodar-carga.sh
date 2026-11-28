#!/usr/bin/env bash
# Teste de carga com k6 contra o API Gateway e relatório por serviço em relatorios/.
# Pré-requisito: stack no ar (docker compose --env-file .env.local up -d), incluindo prometheus e grafana.
# Acompanhe ao vivo em http://localhost:3001 (dashboard "Desempenho por serviço").
set -u

# Git Bash no Windows converte caminhos dos argumentos; o docker precisa deles como estão
export MSYS_NO_PATHCONV=1

# Uso: ./backend/scripts/rodar-carga.sh            (carga: até 50 usuários, ~5 min)
#      ./backend/scripts/rodar-carga.sh estresse   (degraus até 1000 usuários, ~11 min)
perfil="${1:-carga}"

raiz="$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))"
rede="districommerce_default"
# Saída bruta (resumo do k6 e amostras do docker stats), fora do git; os CSVs finais ficam em relatorios/
brutos="$raiz/relatorios/brutos"
mkdir -p "$brutos"

# RAM e CPU de cada container durante o teste (docker stats), em paralelo ao k6
bash "$(dirname "$0")/coletar-docker-stats.sh" "$brutos/docker-stats.csv" &
coletor=$!
trap 'kill $coletor 2>/dev/null' EXIT

inicio=$(date +%s)
docker run --rm --network "$rede" \
  -v "$raiz/backend/scripts/carga-servicos.js:/k6/carga-servicos.js:ro" \
  -v "$brutos:/brutos" \
  -e BASE_URL=http://api-gateway:8080 \
  -e PERFIL="$perfil" \
  -e K6_PROMETHEUS_RW_SERVER_URL=http://prometheus:9090/api/v1/write \
  -e K6_PROMETHEUS_RW_TREND_STATS="p(95),p(99),avg" \
  grafana/k6:1.0.0 run -o experimental-prometheus-rw --env PERFIL="$perfil" /k6/carga-servicos.js
k6_saida=$?
fim=$(date +%s)
kill $coletor 2>/dev/null

# Espera a última coleta do Prometheus (intervalo de 5s) antes de consultar
sleep 10

docker run --rm --network "$rede" -v "$raiz:/repo" -w /repo python:3.12-alpine \
  python backend/scripts/relatorio-carga.py "$inicio" "$fim" "$perfil" || exit 1

# 99 = algum threshold (meta) não foi atingido; o relatório é gerado mesmo assim
if [ "$k6_saida" -eq 99 ]; then
  echo "Atenção: alguma meta do teste não foi atingida (veja os thresholds acima)."
fi
exit $k6_saida
