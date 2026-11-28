#!/usr/bin/env bash
# Amostra CPU e RAM de cada container do compose até ser encerrado (kill).
# Usado pelo rodar-carga.sh durante o teste. Uso: coletar-docker-stats.sh <arquivo_saida>
saida="$1"
echo "timestamp;container;cpu_pct;mem_uso" > "$saida"
while true; do
  ts=$(date +%s)
  # MemUsage = memória do container (o que o processo realmente ocupa de RAM), ex.: "512.3MiB / 7.6GiB"
  docker stats --no-stream --format "{{.Name}};{{.CPUPerc}};{{.MemUsage}}" | sed "s/^/$ts;/" >> "$saida"
  sleep 3
done
