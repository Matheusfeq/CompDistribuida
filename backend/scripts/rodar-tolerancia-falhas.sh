#!/usr/bin/env bash
# Testes de tolerância a falhas: carga constante de 20 usuários (k6) enquanto uma falha é injetada
# num momento conhecido. Gera em relatorios/ o resumo por cenário, a linha do tempo (janelas de 5 s)
# e os eventos tirados dos logs dos serviços (circuito abrindo/fechando, retentativas, serviço subindo).
#
# Uso: ./backend/scripts/rodar-tolerancia-falhas.sh                (os 2 cenários, ~5 min)
#      ./backend/scripts/rodar-tolerancia-falhas.sh estoque-fora
#
# Linha do tempo de cada cenário: 20 s normais, 30 s de falha, 60 s de observação da recuperação.
#   pagamento-fora   gateway de pagamento externo "Fora do ar": o circuito abre, as cobranças ficam
#                    PENDENTE e precisam ser aprovadas sozinhas quando o gateway volta
#   estoque-fora     docker stop no serviço de estoque: os pedidos são aceitos, mas a Saga para na
#                    reserva e precisa retomar quando o estoque volta (eventos acumulados no Kafka)
#
# Pré-requisito: stack no ar (docker compose --env-file .env.local up -d).
set -u

# Git Bash no Windows converte caminhos dos argumentos; o docker precisa deles como estão
export MSYS_NO_PATHCONV=1

raiz="$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))"
rede="districommerce_default"
brutos="$raiz/relatorios/brutos"
mkdir -p "$brutos"
cenarios="${*:-pagamento-fora estoque-fora}"

ANTES_S=20
FALHA_S=30
OBSERVACAO_S=60
DURACAO_S=$(( ANTES_S + FALHA_S + OBSERVACAO_S ))
PREPARO_S=12   # tempo para o k6 subir e rodar o setup antes do T0

# Serviços cujos logs entram na linha do tempo de eventos
SERVICOS_LOG="pedidos estoque pagamentos gateway-pagamento api-gateway"

python_apoio() {
  docker run --rm --network "$rede" -v "$raiz:/repo" -w /repo python:3.12-alpine \
    python -B backend/scripts/tolerancia-falhas.py "$@"
}

esperar_ate() {
  while [ "$(date +%s)" -lt "$1" ]; do sleep 1; done
}

# Espera o serviço responder UP no actuator (porta publicada no host), até 90 s
esperar_saude() {
  local porta=$1 limite=$(( $(date +%s) + 90 ))
  while [ "$(date +%s)" -lt "$limite" ]; do
    curl -fs "http://localhost:$porta/actuator/health/readiness" 2>/dev/null | grep -q '"UP"' && return 0
    sleep 2
  done
  echo "    aviso: serviço na porta $porta não ficou pronto em 90 s"
}

injetar() {   # injetar <cenario> <falhar|restaurar>
  case "$1:$2" in
    pagamento-fora:falhar)    python_apoio gateway FALHAR ;;
    pagamento-fora:restaurar) python_apoio gateway APROVAR ;;
    estoque-fora:falhar)      docker stop districommerce-estoque-1 >/dev/null ;;
    estoque-fora:restaurar)   docker start districommerce-estoque-1 >/dev/null; esperar_saude 8084 ;;
    *) echo "cenário desconhecido: $1"; exit 2 ;;
  esac
}

falhou=0
for cenario in $cenarios; do
  echo "==> Cenário $cenario"
  t0=$(( $(date +%s) + PREPARO_S ))
  t_falha=$(( t0 + ANTES_S ))
  t_restaura=$(( t_falha + FALHA_S ))
  t_fim=$(( t0 + DURACAO_S ))
  parar="$brutos/.parar-monitor-$cenario"
  rm -f "$parar"

  # Monitor de pedidos presos e carga rodam em paralelo; a falha é injetada daqui, nos horários combinados
  python_apoio monitorar "$cenario" "$t0" "relatorios/brutos/.parar-monitor-$cenario" &
  monitor=$!
  docker run --rm --network "$rede" \
    -v "$raiz/backend/scripts/tolerancia-falhas.js:/k6/tolerancia-falhas.js:ro" \
    -v "$brutos:/brutos" \
    grafana/k6:1.0.0 run --quiet \
      --env BASE_URL=http://api-gateway:8080 --env CENARIO="$cenario" \
      --env T0="$t0" --env T_FALHA="$t_falha" --env T_RESTAURA="$t_restaura" \
      --env DURACAO_S="$DURACAO_S" --env PREPARO_S="$PREPARO_S" \
      /k6/tolerancia-falhas.js &
  k6=$!

  esperar_ate "$t_falha";    echo "    $(date +%T) falha injetada";  injetar "$cenario" falhar
  esperar_ate "$t_restaura"; echo "    $(date +%T) restaurando";     injetar "$cenario" restaurar
  wait "$k6"
  touch "$parar"
  echo "    $(date +%T) carga encerrada; aguardando a Saga concluir os pedidos (até 60 s)"
  wait "$monitor"
  rm -f "$parar"

  # Logs dos serviços na janela do cenário (com horário), para extrair os eventos
  mkdir -p "$brutos/logs-$cenario"
  for servico in $SERVICOS_LOG; do
    docker logs -t --since "$(( t0 - 5 ))" --until "$(date +%s)" "districommerce-$servico-1" \
      > "$brutos/logs-$cenario/$servico.log" 2>&1
  done

  python_apoio relatorio "$cenario" "$t0" "$t_falha" "$t_restaura" "$t_fim" || falhou=1
  grep -q "^$cenario;.*;FALHOU" "$raiz/relatorios/relatorio-tolerancia-falhas.csv" && falhou=1
done

echo "Relatórios em relatorios/: relatorio-tolerancia-falhas.csv, -linha-do-tempo.csv e -eventos.csv"
exit $falhou
