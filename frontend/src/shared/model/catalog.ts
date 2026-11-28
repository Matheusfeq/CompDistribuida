import type { components } from './contrato';

export type TipoPreco = components['schemas']['TipoPreco'];
export type ItemPreco = components['schemas']['ItemPreco'];
export type Produto = components['schemas']['Produto'];
export type ProdutoEntrada = components['schemas']['ProdutoEntrada'];
export type PaginaDeProdutos = components['schemas']['PaginaDeProdutos'];
export type Categoria = components['schemas']['Categoria'];
export type CategoriaEntrada = components['schemas']['CategoriaEntrada'];
export type ItemEstoque = components['schemas']['ItemEstoque'];

export const TIPO_VAREJO: TipoPreco = 1;
export const TIPO_ATACADO: TipoPreco = 2;

export function obterPrecoPorTipo(produto: Produto, tipo: number): number | null {
  const encontrado = produto.precos?.find((p) => p.tipo === tipo);
  return encontrado ? Number(encontrado.preco) : null;
}

export function resolverPrecoAplicado(
  produto: Produto,
  quantidade: number
): { tipo: number; modalidade: 'VAREJO' | 'ATACADO'; precoUnitario: number; economiaTotal: number } {
  const precoVarejo = obterPrecoPorTipo(produto, TIPO_VAREJO) ?? 0;
  const precoAtacado = obterPrecoPorTipo(produto, TIPO_ATACADO);

  const elegivelAtacado =
    produto.qtAtacado != null &&
    produto.qtAtacado >= 2 &&
    precoAtacado != null &&
    quantidade >= produto.qtAtacado;

  if (elegivelAtacado && precoAtacado != null) {
    return {
      tipo: TIPO_ATACADO,
      modalidade: 'ATACADO',
      precoUnitario: precoAtacado,
      economiaTotal: (precoVarejo - precoAtacado) * quantidade,
    };
  }

  return {
    tipo: TIPO_VAREJO,
    modalidade: 'VAREJO',
    precoUnitario: precoVarejo,
    economiaTotal: 0,
  };
}

export function formatarMoeda(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export type ResultadoImportacao = components['schemas']['ResultadoImportacao'];
