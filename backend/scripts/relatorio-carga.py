"""Gera o relatório do teste de carga a partir do resumo do k6 e das métricas do Prometheus.

Uso (dentro da rede do compose):
  python backend/scripts/relatorio-carga.py <inicio_epoch> <fim_epoch> [carga|estresse]

Saídas (Excel pt-BR: separador ';', decimal com vírgula, BOM UTF-8), com <base> = relatorio-carga
ou relatorio-estresse-1000 conforme o perfil:
  relatorios/<base>-servicos.csv   uma linha por microsserviço (e por container de infraestrutura)
  relatorios/<base>-endpoints.csv  uma linha por endpoint chamado pelo k6
  relatorios/<base>-degraus.csv    só no estresse: serviço x degrau de usuários (250, 500, 750, 1000)

Duas visões por serviço:
  - cliente (k6): tempo de resposta medido de fora, passando pelo API Gateway
  - servidor (Prometheus): o que cada serviço registrou, inclusive chamadas internas
    (ex.: Pedidos -> Produtos, Pagamentos -> gateway-pagamento), além de CPU, heap e conexões de banco
"""
import csv
import json
import os
import sys
import urllib.parse
import urllib.request

RESULTADOS = os.path.join("relatorios", "brutos")
DOCKER_STATS = os.path.join(RESULTADOS, "docker-stats.csv")
# Infraestrutura que não é serviço Java, mas cujo consumo importa (banco e mensageria)
INFRA = ["postgres", "kafka", "mosquitto"]
BASE_SAIDA = {"carga": "relatorio-carga", "estresse": "relatorio-estresse-1000"}
PASTA_SAIDA = "relatorios"
PROMETHEUS = os.environ.get("PROMETHEUS_URL", "http://prometheus:9090")

SERVICOS = ["api-gateway", "usuarios", "produtos", "pedidos", "estoque", "pagamentos", "logistica", "gateway-pagamento"]
META_P95_MS = 2000  # ficha de avaliação: respostas < 2 s
FILTRO = 'uri!~"/actuator.*"'


def num(valor, casas=1):
    if valor is None:
        return ""
    return f"{valor:.{casas}f}".replace(".", ",")


def consultar(expr, instante):
    """Consulta instantânea no Prometheus; devolve {servico: valor}."""
    url = f"{PROMETHEUS}/api/v1/query?" + urllib.parse.urlencode({"query": expr, "time": instante})
    with urllib.request.urlopen(url, timeout=30) as resposta:
        corpo = json.load(resposta)
    if corpo.get("status") != "success":
        raise RuntimeError(f"Prometheus recusou a consulta {expr}: {corpo}")
    valores = {}
    for serie in corpo["data"]["result"]:
        valor = float(serie["value"][1])
        if valor == valor:  # descarta NaN (ex.: serviço sem requisição na janela)
            valores[serie["metric"].get("servico", "")] = valor
    return valores


def metricas_servidor(inicio, fim):
    janela = f"{int(fim - inicio)}s"
    sub = f"[{janela}:5s]"
    consultas = {
        "requisicoes": f"sum by (servico) (increase(http_server_requests_seconds_count{{{FILTRO}}}[{janela}]))",
        "p95": f"histogram_quantile(0.95, sum by (servico, le) (increase(http_server_requests_seconds_bucket{{{FILTRO}}}[{janela}]))) * 1000",
        "erro5xx": (f'sum by (servico) (increase(http_server_requests_seconds_count{{status=~"5..",{FILTRO}}}[{janela}]))'
                    f" / sum by (servico) (increase(http_server_requests_seconds_count{{{FILTRO}}}[{janela}])) * 100"),
        "cpu_media": f"avg_over_time(process_cpu_usage[{janela}]) * 100",
        "cpu_max": f"max_over_time(process_cpu_usage[{janela}]) * 100",
        "nucleos": "max by (servico) (system_cpu_count)",
        "heap_max": f'max_over_time(sum by (servico) (jvm_memory_used_bytes{{area="heap"}}){sub}) / 1048576',
        "conexoes_db": f"max_over_time(sum by (servico) (hikaricp_connections_active){sub})",
        "conexoes_db_espera": f"max_over_time(sum by (servico) (hikaricp_connections_pending){sub})",
    }
    return {nome: consultar(expr, fim) for nome, expr in consultas.items()}


def valores_k6(metricas, nome):
    return metricas.get(nome, {}).get("values", {})


def em_mb(texto):
    """Converte o MemUsage do docker stats ("512.3MiB / 7.6GiB") para MB."""
    uso = texto.split("/")[0].strip()
    for sufixo, fator in (("GiB", 1024), ("MiB", 1), ("KiB", 1 / 1024), ("kB", 1 / 1024), ("B", 1 / 1048576)):
        if uso.endswith(sufixo):
            return float(uso[: -len(sufixo)]) * fator
    return None


def ler_docker_stats(inicio, fim):
    """RAM e CPU de cada container, amostrados pelo coletar-docker-stats.sh durante o teste.

    Devolve {nome: {ram_media, ram_max, cpu_media, cpu_max}}. CPU do docker: 100% = 1 núcleo inteiro.
    """
    amostras = {}
    if not os.path.exists(DOCKER_STATS):
        print(f"[aviso] {DOCKER_STATS} não encontrado; colunas de RAM ficam vazias")
        return {}
    with open(DOCKER_STATS, encoding="utf-8") as f:
        for linha in csv.DictReader(f, delimiter=";"):
            if not (inicio <= float(linha["timestamp"]) <= fim):
                continue
            # districommerce-usuarios-1 -> usuarios
            nome = linha["container"].removeprefix("districommerce-").rsplit("-", 1)[0]
            ram = em_mb(linha["mem_uso"])
            cpu = float(linha["cpu_pct"].rstrip("%") or 0)
            if ram is not None:
                amostras.setdefault(nome, []).append((ram, cpu))
    return {
        nome: {
            "ram_media": sum(r for r, _ in valores) / len(valores),
            "ram_max": max(r for r, _ in valores),
            "cpu_media": sum(c for _, c in valores) / len(valores),
            "cpu_max": max(c for _, c in valores),
        }
        for nome, valores in amostras.items()
    }


def escrever_csv(caminho, colunas, linhas):
    os.makedirs(PASTA_SAIDA, exist_ok=True)
    with open(caminho, "w", newline="", encoding="utf-8-sig") as f:
        escritor = csv.writer(f, delimiter=";")
        escritor.writerow(colunas)
        escritor.writerows(linhas)


def relatorio_por_degrau(resumo, caminho):
    """Serviço x degrau de usuários, medido só nos platôs (sem as rampas, com 15 s de margem no início)."""
    metricas = resumo["metrics"]
    setup = resumo.get("setup_data") or {}
    inicio_cenario = setup.get("inicioCenarioMs", 0) / 1000
    colunas = ["degrau_usuarios", "servico", "requisicoes_k6", "erro_pct_k6", "p50_ms", "p95_ms", "p99_ms",
               "rps_k6", "rps_servidor", "p95_servidor_ms", "erro_5xx_servidor_pct", "cpu_media_pct",
               "ram_media_mb", "cpu_container_media_pct", "conexoes_db_em_espera_max"]
    linhas = []
    for plato in setup.get("platos", []):
        degrau = plato["degrau"]
        t0 = inicio_cenario + plato["inicioMs"] / 1000 + 15
        t1 = inicio_cenario + plato["fimMs"] / 1000 - 5
        servidor = metricas_servidor(t0, t1)
        containers = ler_docker_stats(t0, t1)
        # Vazão vista pelo cliente na mesma janela do platô: contador do k6 enviado ao Prometheus (remote write)
        janela = f"{int(t1 - t0)}s"
        rps_k6 = {s: v / (t1 - t0) for s, v in consultar(
            f"sum by (servico) (increase(k6_http_reqs_total[{janela}]))", t1).items()}
        rps_k6_total = sum(consultar(f"sum(increase(k6_http_reqs_total[{janela}]))", t1).values()) / (t1 - t0)

        geral = valores_k6(metricas, f"http_req_duration{{degrau:{degrau}}}")
        falhas = valores_k6(metricas, f"http_req_failed{{degrau:{degrau}}}")
        linhas.append([degrau, "geral (k6, via gateway)", int(geral.get("count", 0)),
                       num(falhas.get("rate", 0) * 100, 2), num(geral.get("med")), num(geral.get("p(95)")),
                       num(geral.get("p(99)")), num(rps_k6_total) if rps_k6_total else "",
                       "", "", "", "", "", "", ""])
        for s in SERVICOS + INFRA:
            lat = valores_k6(metricas, f"http_req_duration{{servico:{s},degrau:{degrau}}}")
            falhas = valores_k6(metricas, f"http_req_failed{{servico:{s},degrau:{degrau}}}")
            requisicoes = servidor["requisicoes"].get(s)
            erro5xx = servidor["erro5xx"].get(s)
            if erro5xx is None and requisicoes:
                erro5xx = 0.0
            docker = containers.get(s, {})
            linhas.append([
                degrau, s,
                int(lat["count"]) if lat else "",
                num(falhas.get("rate", 0) * 100, 2) if falhas else "",
                num(lat.get("med")), num(lat.get("p(95)")), num(lat.get("p(99)")),
                num(rps_k6.get(s)),
                num(requisicoes / (t1 - t0)) if requisicoes else "",
                num(servidor["p95"].get(s)),
                num(erro5xx, 2),
                num(servidor["cpu_media"].get(s)),
                num(docker.get("ram_media")),
                num(docker.get("cpu_media")),
                num(servidor["conexoes_db_espera"].get(s), 0),
            ])
    escrever_csv(caminho, colunas, linhas)


def main():
    inicio, fim = float(sys.argv[1]), float(sys.argv[2])
    perfil = sys.argv[3] if len(sys.argv) > 3 else "carga"
    base = os.path.join(PASTA_SAIDA, BASE_SAIDA[perfil])
    saida_servicos, saida_endpoints = f"{base}-servicos.csv", f"{base}-endpoints.csv"
    with open(os.path.join(RESULTADOS, f"resumo-k6-{perfil}.json"), encoding="utf-8") as f:
        resumo = json.load(f)
    metricas = resumo["metrics"]
    duracao_s = resumo["state"]["testRunDurationMs"] / 1000
    servidor = metricas_servidor(inicio, fim)
    containers = ler_docker_stats(inicio, fim)

    colunas = ["servico", "requisicoes_k6", "rps_k6", "erro_pct_k6", "media_ms", "p50_ms", "p90_ms", "p95_ms",
               "p99_ms", "max_ms", "meta_p95_2s", "requisicoes_servidor", "rps_servidor", "p95_servidor_ms",
               "erro_5xx_servidor_pct",
               "cpu_media_pct", "cpu_max_pct", "nucleos_disponiveis", "ram_media_mb", "ram_max_mb",
               "cpu_container_media_pct", "cpu_container_max_pct", "heap_max_mb", "conexoes_db_max",
               "conexoes_db_em_espera_max"]
    linhas = []
    for s in SERVICOS:
        # sem nenhuma série 5xx o Prometheus não devolve nada: se o serviço recebeu requisições, o erro é 0
        erro5xx = servidor["erro5xx"].get(s)
        if erro5xx is None and servidor["requisicoes"].get(s):
            erro5xx = 0.0
        docker = containers.get(s, {})
        lat = valores_k6(metricas, f"http_req_duration{{servico:{s}}}")
        falhas = valores_k6(metricas, f"http_req_failed{{servico:{s}}}")
        reqs = valores_k6(metricas, f"http_reqs{{servico:{s}}}")
        p95 = lat.get("p(95)")
        meta = "" if p95 is None else ("OK" if p95 < META_P95_MS else "ACIMA")
        linhas.append([
            s,
            int(reqs["count"]) if reqs else "",
            num(reqs.get("count", 0) / duracao_s) if reqs else "",
            num(falhas.get("rate", 0) * 100, 2) if falhas else "",
            num(lat.get("avg")), num(lat.get("med")), num(lat.get("p(90)")), num(p95),
            num(lat.get("p(99)")), num(lat.get("max")), meta,
            num(servidor["requisicoes"].get(s), 0),
            # vazão registrada pelo próprio serviço, inclusive chamadas internas (ex.: pedidos -> produtos)
            num(servidor["requisicoes"].get(s, 0) / (fim - inicio)) if servidor["requisicoes"].get(s) else "",
            num(servidor["p95"].get(s)),
            num(erro5xx, 2),
            num(servidor["cpu_media"].get(s)),
            num(servidor["cpu_max"].get(s)),
            num(servidor["nucleos"].get(s), 0),
            num(docker.get("ram_media")),
            num(docker.get("ram_max")),
            num(docker.get("cpu_media")),
            num(docker.get("cpu_max")),
            num(servidor["heap_max"].get(s)),
            num(servidor["conexoes_db"].get(s), 0),
            num(servidor["conexoes_db_espera"].get(s), 0),
        ])

    for nome in INFRA:
        docker = containers.get(nome)
        if docker:
            linhas.append([nome] + [""] * 17 + [num(docker["ram_media"]), num(docker["ram_max"]),
                                                num(docker["cpu_media"]), num(docker["cpu_max"]), "", "", ""])

    # A Saga não é um serviço: é o tempo de ponta a ponta do pedido até PAGO, atravessando 3 serviços via Kafka
    saga = valores_k6(metricas, "saga_ate_pago")
    if saga:
        linhas.append(["saga (pedido até PAGO)", int(saga.get("count", 0)), "", "", num(saga.get("avg")),
                       num(saga.get("med")), num(saga.get("p(90)")), num(saga.get("p(95)")), num(saga.get("p(99)")),
                       num(saga.get("max"))] + [""] * (len(colunas) - 10))

    escrever_csv(saida_servicos, colunas, linhas)

    # Por endpoint
    linhas_endpoint = []
    for nome, metrica in metricas.items():
        if not nome.startswith("http_req_duration{endpoint:"):
            continue
        endpoint = nome[len("http_req_duration{endpoint:"):-1]
        lat = metrica["values"]
        falhas = valores_k6(metricas, f"http_req_failed{{endpoint:{endpoint}}}")
        linhas_endpoint.append([endpoint, int(lat.get("count", 0)), num(falhas.get("rate", 0) * 100, 2),
                                num(lat.get("avg")), num(lat.get("med")), num(lat.get("p(95)")),
                                num(lat.get("p(99)")), num(lat.get("max"))])
    linhas_endpoint.sort(key=lambda l: -float(l[5].replace(",", ".") or 0))
    escrever_csv(saida_endpoints,
                 ["endpoint", "requisicoes", "erro_pct", "media_ms", "p50_ms", "p95_ms", "p99_ms", "max_ms"],
                 linhas_endpoint)
    gerados = [saida_servicos, saida_endpoints]

    if perfil == "estresse":
        saida_degraus = f"{base}-degraus.csv"
        relatorio_por_degrau(resumo, saida_degraus)
        gerados.append(saida_degraus)

    total = valores_k6(metricas, "http_reqs")
    geral = valores_k6(metricas, "http_req_duration")
    erro = valores_k6(metricas, "http_req_failed")
    print(f"Duração: {duracao_s:.0f}s | requisições: {int(total.get('count', 0))} "
          f"({total.get('rate', 0):.1f}/s) | p95 geral: {geral.get('p(95)', 0):.0f} ms | "
          f"erro: {erro.get('rate', 0) * 100:.2f}%")
    print("Gerados: " + ", ".join(gerados))


if __name__ == "__main__":
    main()
