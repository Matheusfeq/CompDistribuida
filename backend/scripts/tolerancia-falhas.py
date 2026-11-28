"""Apoio ao teste de tolerância a falhas (rodar-tolerancia-falhas.sh). Roda dentro da rede do compose.

Subcomandos:
  gateway <APROVAR|FALHAR>
      Muda o modo do gateway de pagamento simulado (falha injetada no cenário gateway-pagamento).
  monitorar <cenario> <t0> <arquivo_parar>
      A cada 3 s conta os pedidos do cenário ainda PENDENTE há mais de 10 s ("presos") e grava
      relatorios/brutos/presos-<cenario>.csv. Depois que <arquivo_parar> aparece (fim da carga),
      continua por até 60 s esperando os presos zerarem.
  relatorio <cenario> <t0> <t_falha> <t_restaura> <t_fim>
      Cruza o resumo do k6, o monitoramento, os logs dos serviços (relatorios/brutos/logs-<cenario>/)
      e o estado final dos pedidos, e atualiza em relatorios/ o resumo (relatorio-tolerancia-falhas.csv),
      a linha do tempo em janelas de 5 s (-linha-do-tempo.csv) e os eventos dos logs (-eventos.csv).

Critério de aprovação de um cenário: nenhum pedido aceito pela API (201) sumiu ou ficou preso em
PENDENTE ao fim da tolerância, e os últimos 30 s da carga não tiveram erro.
"""
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

BASE = os.environ.get("BASE_URL", "http://api-gateway:8080")
BRUTOS = os.path.join("relatorios", "brutos")
SAIDA_RESUMO = os.path.join("relatorios", "relatorio-tolerancia-falhas.csv")
SAIDA_LINHA = os.path.join("relatorios", "relatorio-tolerancia-falhas-linha-do-tempo.csv")
SAIDA_EVENTOS = os.path.join("relatorios", "relatorio-tolerancia-falhas-eventos.csv")
PRESO_APOS_S = 10  # pedido PENDENTE há mais que isto conta como preso (a Saga normal leva ~0,5 s)
TOLERANCIA_S = 60  # espera máxima, após o fim da carga, para a Saga concluir os pedidos
INTERVALO_MONITOR_S = 3
JANELA_S = 5  # mesma resolução da linha do tempo do k6

# Eventos procurados nos logs dos serviços: (regex, descrição). A primeira que casar vale;
# a descrição pode usar os grupos da regex. "log de erro" fica por último como pega-tudo.
PADROES_EVENTOS = [
    (r"Circuito '([^']+)' mudou de estado: (\w+)", "circuito {0}: {1}"),
    (r"Circuito do gateway ABERTO; cobrança do pedido", "cobrança reagendada sem chamar o gateway (circuito aberto)"),
    (r"Tentativa \d+ de cobrança do pedido .* falhou", "cobrança falhou; nova tentativa agendada"),
    (r"Gateway falhou \d+ vezes", "cobrança recusada após esgotar as tentativas"),
    (r"Started (\w+Application) in ([\d.]+) seconds", "serviço iniciado em {1} s"),
    (r"partitions assigned: \[", "consumidor Kafka recebeu partições"),
    (r"Reserva .* expirou", "reserva de estoque expirou"),
    (r"já processado; ignorado", "evento repetido ignorado (idempotência)"),
    (r"Connection refused|ConnectException|UnknownHostException", "destino recusou a conexão"),
    (r"\bERROR\b", "log de erro"),
]


# ---------- HTTP ----------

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
    texto = iso.replace("Z", "+00:00")
    if "." in texto:  # o Java pode mandar até 9 casas de fração; o Python aceita até 6
        base, resto = texto.split(".", 1)
        fracao = "".join(c for c in resto if c.isdigit())
        texto = f"{base}.{fracao[:6].ljust(6, '0')}{resto[len(fracao):]}"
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


# ---------- Subcomandos ----------

def gateway(modo):
    chamar("POST", "/pagamentos/admin/mock", {"modo": modo}, token=token_admin())
    print(f"gateway de pagamento em modo {modo}")


def monitorar(cenario, t0, arquivo_parar):
    saida = os.path.join(BRUTOS, f"presos-{cenario}.csv")
    os.makedirs(BRUTOS, exist_ok=True)
    token, fim_da_carga = None, None
    with open(saida, "w", newline="", encoding="utf-8") as f:
        escritor = csv.writer(f, delimiter=";")
        escritor.writerow(["t_s", "pendentes", "presos"])
        while True:
            agora = time.time()
            try:
                token = token or token_admin()
                pendentes = pedidos_desde(token, t0, status="PENDENTE")
                presos = sum(1 for p in pendentes if agora - instante(p["criadoEm"]) > PRESO_APOS_S)
                escritor.writerow([f"{agora - t0:.0f}", len(pendentes), presos])
            except (urllib.error.URLError, OSError, KeyError, ValueError):
                # API ou serviço de pedidos fora do ar durante a falha: registra a lacuna e segue
                escritor.writerow([f"{agora - t0:.0f}", "", ""])
                presos = None
                token = None
            f.flush()
            if fim_da_carga is None and os.path.exists(arquivo_parar):
                fim_da_carga = agora
            if fim_da_carga is not None and (presos == 0 or agora - fim_da_carga > TOLERANCIA_S):
                return
            time.sleep(INTERVALO_MONITOR_S)


def num(valor, casas=1):
    return "" if valor is None else f"{valor:.{casas}f}".replace(".", ",")


def relatorio(cenario, t0, t_falha, t_restaura, t_fim):
    with open(os.path.join(BRUTOS, f"resumo-k6-falhas-{cenario}.json"), encoding="utf-8") as f:
        metricas = json.load(f)["metrics"]
    valores = lambda nome: metricas.get(nome, {}).get("values", {})

    # Estado final de todos os pedidos criados no cenário (a carga só roda entre t0 e t_fim)
    pedidos = [p for p in pedidos_desde(token_admin(), t0 - 1) if instante(p["criadoEm"]) <= t_fim + 15]
    por_status = {}
    for p in pedidos:
        por_status[p["status"]] = por_status.get(p["status"], 0) + 1
    aceitos_k6 = int(valores("pedidos_aceitos").get("count", 0))
    presos_final = por_status.get("PENDENTE", 0)
    sumiram = max(0, aceitos_k6 - len(pedidos))
    pagos = sum(por_status.get(s, 0) for s in ("PAGO", "ENVIADO", "ENTREGUE"))
    cancelados = por_status.get("CANCELADO", 0)

    # Monitoramento: maior número de presos e quando zerou depois da restauração
    linhas_presos = []
    caminho_presos = os.path.join(BRUTOS, f"presos-{cenario}.csv")
    if os.path.exists(caminho_presos):
        with open(caminho_presos, encoding="utf-8") as f:
            linhas_presos = [l for l in csv.DictReader(f, delimiter=";")]
    medidos = [(float(l["t_s"]), int(l["presos"])) for l in linhas_presos if l["presos"] != ""]
    max_presos = max((p for _, p in medidos), default=0)
    restaura_rel = t_restaura - t0
    recuperacao_saga = None
    if max_presos == 0:
        recuperacao_saga = 0.0
    else:
        depois = [(t, p) for t, p in medidos if t >= restaura_rel]
        for i, (t, p) in enumerate(depois):
            if p == 0 and all(q == 0 for _, q in depois[i:]):
                recuperacao_saga = t - restaura_rel
                break

    # Recuperação HTTP: da restauração até a última requisição com erro
    falhas = valores("momento_falha_s")
    ultima_falha = falhas.get("max") if falhas.get("count") else None
    primeira_falha = falhas.get("min") if falhas.get("count") else None
    recuperacao_http = 0.0 if ultima_falha is None else max(0.0, ultima_falha - restaura_rel)

    fase = lambda f, m="http_req_failed": valores(f"{m}{{fase:{f}}}")
    erro_final = fase("final").get("rate", 0) * 100
    aprovado = sumiram == 0 and presos_final == 0 and erro_final == 0

    colunas = ["cenario", "falha_aos_s", "restauracao_aos_s", "requisicoes", "erro_antes_pct",
               "erro_durante_falha_pct", "p95_durante_falha_ms", "erro_checkout_durante_falha_pct",
               "erro_recuperacao_pct", "erro_30s_finais_pct", "primeira_falha_s", "ultima_falha_s",
               "recuperacao_http_s", "pedidos_aceitos", "pedidos_pagos", "pedidos_cancelados",
               "pedidos_presos_max", "recuperacao_saga_s", "pedidos_presos_final", "pedidos_sumidos",
               "resultado"]
    linha = [
        cenario, f"{t_falha - t0:.0f}", f"{restaura_rel:.0f}",
        int(valores("http_reqs").get("count", 0)),
        num(fase("antes").get("rate", 0) * 100, 2),
        num(fase("falha").get("rate", 0) * 100, 2),
        num(fase("falha", "http_req_duration").get("p(95)")),
        num(valores("http_req_failed{fase:falha,endpoint:POST /pedidos}").get("rate", 0) * 100, 2),
        num(fase("recuperacao").get("rate", 0) * 100, 2),
        num(erro_final, 2),
        num(primeira_falha), num(ultima_falha), num(recuperacao_http),
        aceitos_k6, pagos, cancelados, max_presos,
        num(recuperacao_saga) if recuperacao_saga is not None else "não zerou",
        presos_final, sumiram,
        "OK" if aprovado else "FALHOU",
    ]
    atualizar_csv(SAIDA_RESUMO, colunas, [linha], cenario)

    # Eventos dos logs dos serviços (circuito, retentativas, serviço subindo...)
    eventos = extrair_eventos(cenario, t0)
    atualizar_csv(SAIDA_EVENTOS, ["cenario", "t_s", "servico", "evento", "ocorrencias", "exemplo"],
                  [[cenario, num(e["t"]), e["servico"], e["evento"], e["ocorrencias"], e["exemplo"]] for e in eventos],
                  cenario)

    # Linha do tempo em janelas de 5 s, com os eventos de cada janela
    linhas_tempo = []
    for nome, metrica in sorted(metricas.items(), key=lambda kv: kv[0]):
        if not nome.startswith("http_req_duration{janela:"):
            continue
        janela = int(nome[len("http_req_duration{janela:"):-1])
        erro = valores(f"http_req_failed{{janela:{janela}}}")
        presos_janela = [p for t, p in medidos if janela <= t < janela + JANELA_S]
        eventos_janela = "; ".join(
            f"{e['servico']}: {e['evento']}" + (f" (x{e['ocorrencias']})" if e["ocorrencias"] > 1 else "")
            for e in eventos if janela <= e["t"] < janela + JANELA_S)
        if janela < t_falha - t0:
            etapa = "antes"
        elif janela < restaura_rel:
            etapa = "falha"
        else:
            etapa = "recuperacao"
        linhas_tempo.append([cenario, janela, etapa, int(metrica["values"].get("count", 0)),
                             num(erro.get("rate", 0) * 100, 2), num(metrica["values"].get("p(95)")),
                             max(presos_janela) if presos_janela else "", eventos_janela])
    linhas_tempo.sort(key=lambda l: l[1])
    atualizar_csv(SAIDA_LINHA, ["cenario", "janela_s", "etapa", "requisicoes", "erro_pct", "p95_ms",
                                "pedidos_presos", "eventos"], linhas_tempo, cenario)

    print(f"{cenario}: {'OK' if aprovado else 'FALHOU'} | erro durante a falha {linha[5]}% | "
          f"recuperação HTTP {linha[12]} s | aceitos {aceitos_k6}, presos {presos_final}, sumidos {sumiram}")


def extrair_eventos(cenario, t0):
    """Lê os logs (docker logs -t) do cenário e agrupa os eventos por serviço, tipo e janela de 5 s."""
    pasta = os.path.join(BRUTOS, f"logs-{cenario}")
    if not os.path.isdir(pasta):
        return []
    padroes = [(re.compile(regex), descricao) for regex, descricao in PADROES_EVENTOS]
    agrupados = {}
    for arquivo in sorted(os.listdir(pasta)):
        servico = arquivo.removesuffix(".log")
        with open(os.path.join(pasta, arquivo), encoding="utf-8", errors="replace") as f:
            for linha in f:
                carimbo, _, mensagem = linha.partition(" ")
                try:
                    t = instante(carimbo) - t0
                except ValueError:
                    continue  # continuação de stack trace, sem carimbo de tempo
                for regex, descricao in padroes:
                    achado = regex.search(mensagem)
                    if achado:
                        evento = descricao.format(*achado.groups())
                        chave = (servico, evento, int(t // JANELA_S))
                        if chave not in agrupados:
                            agrupados[chave] = {"t": t, "servico": servico, "evento": evento,
                                                "ocorrencias": 0, "exemplo": mensagem.strip()[:160]}
                        agrupados[chave]["ocorrencias"] += 1
                        break
    return sorted(agrupados.values(), key=lambda e: e["t"])


def atualizar_csv(caminho, colunas, novas_linhas, cenario):
    """Substitui as linhas do cenário e mantém as dos outros (cada cenário pode ser rodado sozinho)."""
    existentes = []
    if os.path.exists(caminho):
        with open(caminho, encoding="utf-8-sig") as f:
            leitor = csv.reader(f, delimiter=";")
            cabecalho = next(leitor, None)
            if cabecalho == colunas:
                existentes = [l for l in leitor if l and l[0] != cenario]
    with open(caminho, "w", newline="", encoding="utf-8-sig") as f:
        escritor = csv.writer(f, delimiter=";")
        escritor.writerow(colunas)
        escritor.writerows(existentes + novas_linhas)


def main():
    comando, args = sys.argv[1], sys.argv[2:]
    if comando == "gateway":
        gateway(args[0])
    elif comando == "monitorar":
        monitorar(args[0], float(args[1]), args[2])
    elif comando == "relatorio":
        relatorio(args[0], *map(float, args[1:5]))
    else:
        raise SystemExit(f"subcomando desconhecido: {comando}")


if __name__ == "__main__":
    main()
