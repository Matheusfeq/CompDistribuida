"""Apoio ao teste de tolerância a falhas (rodar-tolerancia-falhas.sh). Roda dentro da rede do compose.

Subcomandos:
  gateway <APROVAR|FALHAR>
      Muda o modo do gateway de pagamento simulado (falha injetada no cenário pagamento-fora).
  monitorar <cenario> <t0> <arquivo_parar>
      A cada 3 s conta os pedidos do cenário ainda PENDENTE há mais de 10 s ("presos") e imprime
      o acompanhamento em tempo real no terminal. Depois que <arquivo_parar> aparece (fim da carga),
      continua por até 60 s esperando os presos zerarem.
  resumo <cenario> <t0> <t_falha> <t_restaura> <t_fim>
      Cruza o resumo do k6 com o estado final dos pedidos e imprime o resultado do cenário no terminal
      (sem gerar arquivos CSV). Sai com código 1 se o cenário falhar.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime

BASE = os.environ.get("BASE_URL", "http://api-gateway:8080")
BRUTOS = os.path.join("relatorios", "brutos")
PRESO_APOS_S = 10  # pedido PENDENTE há mais que isto conta como preso (a Saga normal leva ~0,5 s)
TOLERANCIA_S = 60  # espera máxima, após o fim da carga, para a Saga concluir os pedidos
INTERVALO_MONITOR_S = 3


def chamar(metodo, caminho, corpo=None, token=None, timeout=10):
    dados = json.dumps(corpo).encode() if corpo is not None else None
    req = urllib.request.Request(BASE + caminho, data=dados, method=metodo)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=timeout) as resposta:
        texto = resposta.read().decode()
        return json.loads(texto) if texto else None


def token_admin():
    return chamar("POST", "/auth/login", {"email": "admin@districommerce.com", "senha": "admin12345"})["token"]


def instante(iso):
    texto = iso.strip().replace("Z", "+00:00")
    texto = re.sub(r"\.(\d+)", lambda m: "." + m.group(1)[:6].ljust(6, "0"), texto, count=1)
    return datetime.fromisoformat(texto).timestamp()


def pedidos_desde(token, t0, status=None):
    """Pedidos criados a partir de t0 (a listagem do admin vem do mais novo para o mais antigo)."""
    encontrados, pagina = [], 0
    while True:
        filtro = f"&status={status}" if status else ""
        resposta = chamar("GET", f"/admin/pedidos?page={pagina}&size=100{filtro}", token=token)
        conteudo = resposta["content"]
        for pedido in conteudo:
            if instante(pedido["criadoEm"]) < t0:
                return encontrados
            encontrados.append(pedido)
        if pagina + 1 >= resposta["page"]["totalPages"]:
            return encontrados
        pagina += 1


def gateway(modo):
    chamar("POST", "/pagamentos/admin/mock", {"modo": modo}, token=token_admin())
    print(f"[gateway] modo alterado para {modo}", flush=True)


def monitorar(cenario, t0, arquivo_parar):
    token, fim_da_carga, ultimo_presos = None, None, 0
    while True:
        agora = time.time()
        t_rel = agora - t0
        try:
            token = token or token_admin()
            pendentes = pedidos_desde(token, t0, status="PENDENTE")
            presos = sum(1 for p in pendentes if agora - instante(p["criadoEm"]) > PRESO_APOS_S)
            if t_rel >= 0 and (presos > 0 or ultimo_presos > 0):
                print(f"[+{t_rel:.0f}s] [monitor] pendentes={len(pendentes)} | presos(>10s)={presos}", flush=True)
            ultimo_presos = presos
        except (urllib.error.URLError, OSError, KeyError, ValueError):
            if t_rel >= 0:
                print(f"[+{t_rel:.0f}s] [monitor] API indisponível no momento", flush=True)
            presos = None
            token = None

        if fim_da_carga is None and os.path.exists(arquivo_parar):
            fim_da_carga = agora
        if fim_da_carga is not None and (presos == 0 or agora - fim_da_carga > TOLERANCIA_S):
            return
        time.sleep(INTERVALO_MONITOR_S)


def num(valor, casas=1):
    return "-" if valor is None else f"{valor:.{casas}f}".replace(".", ",")


def resumo(cenario, t0, t_falha, t_restaura, t_fim):
    caminho_k6 = os.path.join(BRUTOS, f"resumo-k6-falhas-{cenario}.json")
    with open(caminho_k6, encoding="utf-8") as f:
        metricas = json.load(f)["metrics"]
    valores = lambda nome: metricas.get(nome, {}).get("values", {})

    pedidos = [p for p in pedidos_desde(token_admin(), t0 - 1) if instante(p["criadoEm"]) <= t_fim + 15]
    por_status = {}
    for p in pedidos:
        por_status[p["status"]] = por_status.get(p["status"], 0) + 1

    aceitos_k6 = int(valores("pedidos_aceitos").get("count", 0))
    presos_final = por_status.get("PENDENTE", 0)
    sumiram = max(0, aceitos_k6 - len(pedidos))
    pagos = sum(por_status.get(s, 0) for s in ("PAGO", "ENVIADO", "ENTREGUE"))
    cancelados = por_status.get("CANCELADO", 0)

    restaura_rel = t_restaura - t0
    falhas = valores("momento_falha_s")
    ultima_falha = falhas.get("max") if falhas.get("count") else None
    recuperacao_http = 0.0 if ultima_falha is None else max(0.0, ultima_falha - restaura_rel)

    fase = lambda f, m="http_req_failed": valores(f"{m}{{fase:{f}}}")
    erro_falha = fase("falha").get("rate", 0) * 100
    erro_checkout = valores("http_req_failed{fase:falha,endpoint:POST /pedidos}").get("rate", 0) * 100
    erro_final = fase("final").get("rate", 0) * 100
    aprovado = sumiram == 0 and presos_final == 0 and erro_final == 0

    print(
        f"{cenario}: {'OK' if aprovado else 'FALHOU'} | "
        f"erro na falha {num(erro_falha, 2)}% (checkout {num(erro_checkout, 2)}%) | "
        f"erro 30s finais {num(erro_final, 2)}% | "
        f"recuperação HTTP {num(recuperacao_http)} s | "
        f"pedidos: {aceitos_k6} aceitos, {pagos} pagos, {cancelados} cancelados, "
        f"{presos_final} presos, {sumiram} sumidos",
        flush=True,
    )
    if not aprovado:
        raise SystemExit(1)


def main():
    comando, args = sys.argv[1], sys.argv[2:]
    if comando == "gateway":
        gateway(args[0])
    elif comando == "monitorar":
        monitorar(args[0], float(args[1]), args[2])
    elif comando == "resumo":
        resumo(args[0], *map(float, args[1:5]))
    else:
        raise SystemExit(f"subcomando desconhecido: {comando}")


if __name__ == "__main__":
    main()
