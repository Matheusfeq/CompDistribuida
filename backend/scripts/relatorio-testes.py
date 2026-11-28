"""Converte os relatórios XML do Surefire em relatorios/relatorio-testes.csv.

Uso: python backend/scripts/relatorio-testes.py estoque pedidos pagamentos usuarios
Formato pensado para o Excel em pt-BR: separador ';', BOM UTF-8.
"""
import csv
import glob
import os
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

PASTA_SAIDA = "relatorios"
SAIDA = os.path.join(PASTA_SAIDA, "relatorio-testes.csv")
COLUNAS = ["servico", "classe", "teste", "status", "tempo_s", "executado_em", "mensagem"]


def status_do_caso(caso):
    for tag, status in (("failure", "FALHOU"), ("error", "ERRO"), ("skipped", "IGNORADO")):
        elemento = caso.find(tag)
        if elemento is not None:
            mensagem = (elemento.get("message") or elemento.get("type") or "").strip()
            return status, " ".join(mensagem.split())[:300]
    return "PASSOU", ""


def linhas_do_servico(servico):
    padrao = os.path.join("backend", "services", servico, "target", "surefire-reports", "TEST-*.xml")
    arquivos = sorted(glob.glob(padrao))
    if not arquivos:
        print(f"[aviso] nenhum relatório encontrado para {servico} (compilação falhou?)")
        yield [servico, "", "", "SEM_RELATORIO", "", "", "Nenhum TEST-*.xml gerado pelo Surefire"]
        return
    for arquivo in arquivos:
        suite = ET.parse(arquivo).getroot()
        # o XML do JUnit 5 não traz timestamp: usa a hora em que o Surefire gravou o relatório (UTC)
        executado_em = suite.get("timestamp") or datetime.fromtimestamp(
            os.path.getmtime(arquivo), tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        for caso in suite.iter("testcase"):
            status, mensagem = status_do_caso(caso)
            classe = caso.get("classname", "").rsplit(".", 1)[-1]
            tempo = caso.get("time", "0").replace(",", "")
            yield [servico, classe, caso.get("name", ""), status,
                   f"{float(tempo):.3f}".replace(".", ","), executado_em, mensagem]


def main():
    servicos = sys.argv[1:]
    linhas = [linha for servico in servicos for linha in linhas_do_servico(servico)]

    os.makedirs(PASTA_SAIDA, exist_ok=True)
    with open(SAIDA, "w", newline="", encoding="utf-8-sig") as saida:
        escritor = csv.writer(saida, delimiter=";")
        escritor.writerow(COLUNAS)
        escritor.writerows(linhas)

    total = len(linhas)
    por_status = {}
    for linha in linhas:
        por_status[linha[3]] = por_status.get(linha[3], 0) + 1
    resumo = ", ".join(f"{status}: {qtd}" for status, qtd in sorted(por_status.items()))
    print(f"{SAIDA}: {total} testes ({resumo})")

    return 0 if set(por_status) <= {"PASSOU", "IGNORADO"} else 1


if __name__ == "__main__":
    sys.exit(main())
