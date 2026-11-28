#!/usr/bin/env bash
# Testes de tolerância a falhas: carga constante de 20 usuários (k6) enquanto uma falha é injetada
# num momento conhecido, exibindo os cenários e os logs de estado dos serviços em tempo real.
#
# Uso: ./backend/scripts/rodar-tolerancia-falhas.sh                (os 2 cenários, ~5 min)
#      ./backend/scripts/rodar-tolerancia-falhas.sh pagamento-fora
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

SERVICOS_LOG="pagamentos gateway-pagamento estoque pedidos api-gateway"

python_apoio() {
  docker run --rm --network "$rede" -v "$raiz:/repo" -w /repo python:3.12-alpine \
    python -u -B backend/scripts/tolerancia-falhas.py "$@"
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
  echo "[aviso] serviço na porta $porta não ficou pronto em 90 s"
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

# Acompanha os logs de estado dos serviços em tempo real (a cada 1 s), sem travar quando um container
# para/sobe e agrupando repetições ruidosas (circuito aberto / destino inacessível) por segundo.
acompanhar_logs() {
  local inicio_logs="$1" t0="$2" arquivo_parar="$3"
  declare -A vistos=()
  for s in $SERVICOS_LOG; do vistos[$s]=0; done

  while true; do
    local t_rel=$(( $(date +%s) - t0 ))
    for s in $SERVICOS_LOG; do
      local total novas
      novas="$(docker logs --since "$inicio_logs" "districommerce-$s-1" 2>&1)" || continue
      if [ -z "$novas" ]; then
        total=0
      else
        total="$(printf '%s\n' "$novas" | wc -l | tr -d ' ')"
      fi
      if [ "$total" -gt "${vistos[$s]}" ]; then
        printf '%s\n' "$novas" | tail -n +$(( vistos[$s] + 1 )) | awk -v svc="$s" -v t_rel="$t_rel" '
          BEGIN {
            etiqueta = (t_rel >= 0 ? "+" t_rel : t_rel) "s"
          }
          function corpo(linha,   idx) {
            idx = index(linha, " : ")
            if (idx > 0) return substr(linha, idx + 3)
            return linha
          }
          /^[0-9]{4}-[0-9]{2}-[0-9]{2}T/ {
            msg = corpo($0)
            if (msg ~ /Circuito '\''.*'\'' mudou de estado:/ ||
                msg ~ /Tentativa [0-9]+ de cobrança.*falhou/ ||
                msg ~ /Gateway falhou [0-9]+ vezes/ ||
                msg ~ /Modo do gateway:/ ||
                msg ~ /Modo FALHAR: respondendo 503/ ||
                msg ~ /Started [A-Za-z]+Application in/ ||
                msg ~ /partitions (revoked|assigned):/ ||
                msg ~ /Reserva .* expirou/ ||
                msg ~ /já processado; ignorado/) {
              printf "[%s] [%s] %s\n", etiqueta, svc, msg
              fflush()
            } else if (msg ~ /Circuito do gateway ABERTO/) {
              abertos++
            } else if (msg ~ /ResourceAccessException: I\/O error/) {
              erros_conn++
              if (match(msg, /http:\/\/[^"]+/)) alvo_conn = substr(msg, RSTART, RLENGTH)
            } else if ($0 ~ / ERROR /) {
              printf "[%s] [%s] ERROR: %s\n", etiqueta, svc, substr(msg, 1, 140)
              fflush()
            }
          }
          END {
            if (abertos > 0) {
              printf "[%s] [%s] Circuito do gateway ABERTO; cobranças reagendadas (x%d)\n", etiqueta, svc, abertos
            }
            if (erros_conn > 0) {
              printf "[%s] [%s] Destino inacessível (%s) (x%d)\n", etiqueta, svc, (alvo_conn != "" ? alvo_conn : "I/O error"), erros_conn
            }
            fflush()
          }
        '
        vistos[$s]=$total
      fi
    done
    [ -f "$arquivo_parar" ] && break
    sleep 1
  done
}

monitor=""
logs_pid=""
k6=""
limpar() {
  [ -n "$logs_pid" ] && kill "$logs_pid" 2>/dev/null
  [ -n "$monitor" ] && kill "$monitor" 2>/dev/null
  [ -n "$k6" ] && kill "$k6" 2>/dev/null
}
trap limpar INT TERM

falhou=0
for cenario in $cenarios; do
  echo ""
  echo "============================================================"
  echo "Cenário: $cenario"
  echo "============================================================"
  echo "----- logs -----"

  inicio_logs="$(date +%s)"
  t0=$(( inicio_logs + PREPARO_S ))
  t_falha=$(( t0 + ANTES_S ))
  t_restaura=$(( t_falha + FALHA_S ))
  t_fim=$(( t0 + DURACAO_S ))
  parar="$brutos/.parar-monitor-$cenario"
  parar_logs="$brutos/.parar-logs-$cenario"
  rm -f "$parar" "$parar_logs"

  acompanhar_logs "$inicio_logs" "$t0" "$parar_logs" &
  logs_pid=$!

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

  esperar_ate "$t_falha"
  echo "----- [+$(( t_falha - t0 ))s] falha injetada ($cenario) -----"
  injetar "$cenario" falhar

  esperar_ate "$t_restaura"
  echo "----- [+$(( t_restaura - t0 ))s] restaurando ($cenario) -----"
  injetar "$cenario" restaurar

  wait "$k6"; k6=""
  touch "$parar"
  echo "----- carga encerrada; aguardando a Saga concluir os pedidos (até 60 s) -----"
  wait "$monitor"; monitor=""
  touch "$parar_logs"
  wait "$logs_pid"; logs_pid=""

  echo "----- resumo ($cenario) -----"
  python_apoio resumo "$cenario" "$t0" "$t_falha" "$t_restaura" "$t_fim" || falhou=1
  rm -f "$parar" "$parar_logs" "$brutos/resumo-k6-falhas-$cenario.json"
done

exit $falhou
