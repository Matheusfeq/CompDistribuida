import { obterPrecoPorTipo, Produto, TIPO_ATACADO, TIPO_VAREJO } from '../../../shared/model/catalog';
import { Pedido } from '../../../shared/model/order';

/**
 * Exportação CSV do painel admin, gerada no navegador a partir do que já está carregado na tela.
 * Formato pensado para o Excel em pt-BR: separador `;`, decimal com vírgula, BOM UTF-8 e CRLF.
 */

type ValorCelula = string | number | null | undefined;

export type ColunaCsv<T> = {
  titulo: string;
  valor: (linha: T) => ValorCelula;
};

const SEPARADOR = ';';
const QUEBRA_LINHA = '\r\n';
const BOM = '﻿';

// Planilhas interpretam célula iniciada por estes caracteres como fórmula (CSV injection)
const INICIO_DE_FORMULA = /^[=+\-@\t\r]/;

function formatarCelula(valor: ValorCelula): string {
  if (valor === null || valor === undefined) return '';

  let texto: string;
  if (typeof valor === 'number') {
    texto = Number.isInteger(valor) ? String(valor) : valor.toFixed(2).replace('.', ',');
  } else {
    texto = INICIO_DE_FORMULA.test(valor) ? `'${valor}` : valor;
  }

  const precisaAspas = /[";\r\n]/.test(texto);
  return precisaAspas ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function gerarCsv<T>(colunas: ColunaCsv<T>[], linhas: T[]): string {
  const cabecalho = colunas.map((c) => formatarCelula(c.titulo)).join(SEPARADOR);
  const corpo = linhas.map((linha) =>
    colunas.map((c) => formatarCelula(c.valor(linha))).join(SEPARADOR)
  );
  return BOM + [cabecalho, ...corpo].join(QUEBRA_LINHA) + QUEBRA_LINHA;
}

function formatarDataHora(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('pt-BR') : '';
}

export function gerarCsvProdutos(
  produtos: Produto[],
  saldoPorProduto: Record<string, number>,
  nomeCategoriaPorId: Record<string, string>
): string {
  return gerarCsv<Produto>(
    [
      { titulo: 'SKU', valor: (p) => p.sku },
      { titulo: 'Nome', valor: (p) => p.nome },
      { titulo: 'Categoria', valor: (p) => (p.categoriaId ? nomeCategoriaPorId[p.categoriaId] : '') },
      { titulo: 'Preço varejo (R$)', valor: (p) => obterPrecoPorTipo(p, TIPO_VAREJO) },
      { titulo: 'Qtd. mínima atacado', valor: (p) => p.qtAtacado },
      { titulo: 'Preço atacado (R$)', valor: (p) => obterPrecoPorTipo(p, TIPO_ATACADO) },
      { titulo: 'Estoque disponível', valor: (p) => saldoPorProduto[p.id] ?? 0 },
      { titulo: 'Descrição', valor: (p) => p.descricao },
    ],
    produtos
  );
}

export function gerarCsvEstoque(
  produtos: Produto[],
  saldoPorProduto: Record<string, number>,
  limiteCritico: number
): string {
  return gerarCsv<Produto>(
    [
      { titulo: 'SKU', valor: (p) => p.sku },
      { titulo: 'Produto', valor: (p) => p.nome },
      { titulo: 'Disponível', valor: (p) => saldoPorProduto[p.id] ?? 0 },
      {
        titulo: 'Situação',
        valor: (p) => {
          const saldo = saldoPorProduto[p.id] ?? 0;
          if (saldo === 0) return 'Esgotado';
          return saldo <= limiteCritico ? 'Crítico' : 'Normal';
        },
      },
    ],
    produtos
  );
}

export function gerarCsvPedidos(pedidos: Pedido[]): string {
  return gerarCsv<Pedido>(
    [
      { titulo: 'Pedido', valor: (p) => p.id },
      { titulo: 'Criado em', valor: (p) => formatarDataHora(p.criadoEm) },
      { titulo: 'Status', valor: (p) => p.status },
      { titulo: 'Itens', valor: (p) => p.itens.map((i) => `${i.quantidade}x ${i.nomeProduto}`).join(', ') },
      { titulo: 'Frete (R$)', valor: (p) => p.freteValor },
      { titulo: 'Total (R$)', valor: (p) => p.valor },
      { titulo: 'Cidade', valor: (p) => p.enderecoEntrega.cidade },
      { titulo: 'UF', valor: (p) => p.enderecoEntrega.uf },
      { titulo: 'Código de rastreio', valor: (p) => p.codigoRastreio },
      { titulo: 'Enviado em', valor: (p) => formatarDataHora(p.enviadoEm) },
      { titulo: 'Entregue em', valor: (p) => formatarDataHora(p.entregueEm) },
      { titulo: 'Motivo do cancelamento', valor: (p) => p.motivoCancelamento },
    ],
    pedidos
  );
}

export function baixarCsv(prefixoArquivo: string, conteudo: string): void {
  const data = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${prefixoArquivo}-${data}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
