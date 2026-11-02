export const TIPO_VAREJO = 1;
export const TIPO_ATACADO = 2;

export interface ItemPreco {
  tipo: number; // 1 = VAREJO, 2 = ATACADO
  preco: number;
}

export interface Produto {
  id: string;
  sku: string;
  nome: string;
  descricao?: string;
  imagemUrl?: string | null;
  categoriaId?: string | null;
  qtAtacado?: number | null;
  precos: ItemPreco[];
  atributos?: Record<string, unknown>;
  ativo: boolean;
}

export interface Categoria {
  id: string;
  nome: string;
  paiId?: string | null;
}

export interface ItemEstoque {
  produtoId: string;
  disponivel: number;
}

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
