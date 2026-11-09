import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import {
  formatarMoeda,
  ItemPreco,
  obterPrecoPorTipo,
  Produto,
  TIPO_ATACADO,
  TIPO_VAREJO,
} from '../../../shared/model/catalog';
import { StatusPedido, StatusTransacao } from '../../../shared/model/order';
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  Input,
  ProductImage,
  Select,
  statusPedidoInfo,
} from '../../../shared/ui/primitives';
import { adminApi } from '../api/adminApi';

export type AdminSubRoute = 'dashboard' | 'itens' | 'pedidos' | 'pagamentos';

type AdminPageProps = {
  secaoAtiva?: AdminSubRoute;
  onNavegarSecao?: (secao: AdminSubRoute) => void;
  onVoltarParaLoja?: () => void;
  onIrParaConta?: () => void;
};

function statusTransacaoInfo(status: StatusTransacao): { label: string; variant: BadgeVariant } {
  switch (status) {
    case 'APROVADO':
      return { label: 'Aprovado', variant: 'success' };
    case 'RECUSADO':
      return { label: 'Recusado', variant: 'danger' };
    case 'REEMBOLSADO':
      return { label: 'Estornado (Saga)', variant: 'amber' };
    case 'PENDENTE':
    default:
      return { label: 'Pendente', variant: 'neutral' };
  }
}

export const AdminPage: React.FC<AdminPageProps> = ({
  secaoAtiva = 'dashboard',
  onNavegarSecao,
  onVoltarParaLoja,
  onIrParaConta,
}) => {
  const { usuario, encerrarSessao } = useSession();
  const { mostrarAviso } = useToast();
  const ehAdmin = usuario?.papel === 'ADMIN';

  const [abaInterna, setAbaInterna] = useState<AdminSubRoute>(secaoAtiva);
  const aba = onNavegarSecao ? secaoAtiva : abaInterna;
  const mudarAba = (nova: AdminSubRoute) => {
    setAbaInterna(nova);
    onNavegarSecao?.(nova);
  };

  // Estado CRUD de produtos e categorias
  const [editandoProdutoId, setEditandoProdutoId] = useState<string | null>(null);
  const [skuForm, setSkuForm] = useState('');
  const [nomeProdForm, setNomeProdForm] = useState('');
  const [descProdForm, setDescProdForm] = useState('');
  const [imagemUrlForm, setImagemUrlForm] = useState('');
  const [catProdForm, setCatProdForm] = useState('');
  const [precoVarejoForm, setPrecoVarejoForm] = useState('');
  const [temAtacadoForm, setTemAtacadoForm] = useState(true);
  const [qtAtacadoForm, setQtAtacadoForm] = useState('5');
  const [precoAtacadoForm, setPrecoAtacadoForm] = useState('');
  const [estoqueInicialForm, setEstoqueInicialForm] = useState('30');
  const [salvandoProduto, setSalvandoProduto] = useState(false);

  const [buscaItemAdmin, setBuscaItemAdmin] = useState('');
  const [filtroCatAdmin, setFiltroCatAdmin] = useState('');
  const [novaCategoriaNome, setNovaCategoriaNome] = useState('');
  const [estoqueEditavel, setEstoqueEditavel] = useState<Record<string, string>>({});

  // Estado de pedidos e expedição
  const [filtroStatusPedido, setFiltroStatusPedido] = useState<'TODOS' | StatusPedido>('TODOS');
  const [buscaPedidoId, setBuscaPedidoId] = useState('');
  const [rastreioPorPedido, setRastreioPorPedido] = useState<Record<string, string>>({});

  // Estado de pagamentos
  const [filtroStatusTransacao, setFiltroStatusTransacao] = useState<'TODOS' | StatusTransacao>(
    'TODOS'
  );

  const { data: dadosCatalogo, refetch: recarregarCatalogo } = useServerQuery(
    'admin:catalogo',
    async () => {
      const [prodRes, catRes, estRes] = await Promise.all([
        sharedQueries.listarProdutos(),
        sharedQueries.listarCategorias(),
        sharedQueries.listarEstoque().catch(() => []),
      ]);
      return {
        produtos: prodRes.content ?? [],
        categorias: catRes,
        estoque: estRes,
      };
    },
    { enabled: ehAdmin }
  );

  const { data: pedidosAdmin, refetch: recarregarPedidos } = useServerQuery(
    'admin:pedidos',
    () => adminApi.listarTodosPedidos(),
    { enabled: ehAdmin, refetchIntervalMs: 4000 }
  );

  const { data: transacoesAdmin, refetch: recarregarTransacoes } = useServerQuery(
    'admin:transacoes',
    () => adminApi.listarTransacoes().catch(() => []),
    { enabled: ehAdmin, refetchIntervalMs: 4000 }
  );

  const { data: mockStatus, refetch: recarregarMock } = useServerQuery(
    'admin:gateway-mock',
    () => adminApi.consultarGatewayMock(),
    { enabled: ehAdmin }
  );

  const estoqueMap = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const item of dadosCatalogo?.estoque ?? []) {
      mapa[item.produtoId] = item.disponivel;
    }
    return mapa;
  }, [dadosCatalogo?.estoque]);

  const categoriasMap = useMemo(() => {
    const mapa: Record<string, string> = {};
    for (const c of dadosCatalogo?.categorias ?? []) {
      mapa[c.id] = c.nome;
    }
    return mapa;
  }, [dadosCatalogo?.categorias]);

  const produtos = dadosCatalogo?.produtos ?? [];
  const categorias = dadosCatalogo?.categorias ?? [];
  const listaPedidos = pedidosAdmin ?? [];
  const listaTransacoes = transacoesAdmin ?? [];
  const aprovarMock = mockStatus?.aprovar ?? true;

  // Métricas consolidadas do Dashboard de Vendas
  const metricas = useMemo(() => {
    const aprovados = listaPedidos.filter(
      (p) => p.status === 'PAGO' || p.status === 'ENVIADO' || p.status === 'ENTREGUE'
    );
    const receitaAprovada = aprovados.reduce((acc, p) => acc + Number(p.valor || 0), 0);
    const ticketMedio = aprovados.length > 0 ? receitaAprovada / aprovados.length : 0;

    const porStatus: Record<StatusPedido, number> = {
      PENDENTE: 0,
      PAGO: 0,
      ENVIADO: 0,
      ENTREGUE: 0,
      CANCELADO: 0,
    };
    for (const p of listaPedidos) {
      porStatus[p.status] = (porStatus[p.status] ?? 0) + 1;
    }

    const itensEstoqueBaixo = produtos.filter((p) => (estoqueMap[p.id] ?? 0) <= 5);

    return {
      receitaAprovada,
      ticketMedio,
      totalPedidos: listaPedidos.length,
      qtdAprovados: aprovados.length,
      porStatus,
      itensEstoqueBaixo,
    };
  }, [listaPedidos, produtos, estoqueMap]);

  const produtosFiltrados = useMemo(() => {
    const termo = buscaItemAdmin.trim().toLowerCase();
    return produtos.filter((p) => {
      if (filtroCatAdmin && p.categoriaId !== filtroCatAdmin) return false;
      if (!termo) return true;
      return p.nome.toLowerCase().includes(termo) || p.sku.toLowerCase().includes(termo);
    });
  }, [produtos, buscaItemAdmin, filtroCatAdmin]);

  const pedidosFiltrados = useMemo(() => {
    const termo = buscaPedidoId.trim().toLowerCase();
    return listaPedidos.filter((p) => {
      if (filtroStatusPedido !== 'TODOS' && p.status !== filtroStatusPedido) return false;
      if (!termo) return true;
      return (
        p.id.toLowerCase().includes(termo) ||
        p.enderecoEntrega.cidade.toLowerCase().includes(termo) ||
        p.itens.some((i) => i.nomeProduto.toLowerCase().includes(termo))
      );
    });
  }, [listaPedidos, filtroStatusPedido, buscaPedidoId]);

  const transacoesFiltradas = useMemo(() => {
    return listaTransacoes.filter((t) =>
      filtroStatusTransacao === 'TODOS' ? true : t.status === filtroStatusTransacao
    );
  }, [listaTransacoes, filtroStatusTransacao]);

  if (!ehAdmin) {
    return (
      <div className="max-w-md mx-auto py-12">
        <Card className="space-y-4 text-center p-7">
          <div className="w-12 h-12 rounded-full bg-brand-navy text-brand-amber mx-auto flex items-center justify-center font-bold">
            ADM
          </div>
          <h2 className="text-lg font-bold text-brand-black">Painel Administrativo Restrito</h2>
          <p className="text-xs text-ink-secondary">
            Faça login com uma conta de administrador (<strong>admin@districommerce.com</strong>)
            para gerenciar catálogo, pedidos e pagamentos.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            {onIrParaConta && (
              <Button variant="primary" onClick={onIrParaConta}>
                Entrar como Admin
              </Button>
            )}
            {onVoltarParaLoja && (
              <Button variant="secondary" onClick={onVoltarParaLoja}>
                Voltar para a Loja
              </Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  const iniciarEdicaoProduto = (p: Produto) => {
    setEditandoProdutoId(p.id);
    setSkuForm(p.sku);
    setNomeProdForm(p.nome);
    setDescProdForm(p.descricao || '');
    setImagemUrlForm(p.imagemUrl || '');
    setCatProdForm(p.categoriaId || '');
    const varejo = obterPrecoPorTipo(p, TIPO_VAREJO);
    const atacado = obterPrecoPorTipo(p, TIPO_ATACADO);
    setPrecoVarejoForm(varejo != null ? String(varejo) : '');
    if (p.qtAtacado != null && atacado != null) {
      setTemAtacadoForm(true);
      setQtAtacadoForm(String(p.qtAtacado));
      setPrecoAtacadoForm(String(atacado));
    } else {
      setTemAtacadoForm(false);
      setQtAtacadoForm('');
      setPrecoAtacadoForm('');
    }
    setEstoqueInicialForm(String(estoqueMap[p.id] ?? 0));
    mudarAba('itens');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const limparFormProduto = () => {
    setEditandoProdutoId(null);
    setSkuForm('');
    setNomeProdForm('');
    setDescProdForm('');
    setImagemUrlForm('');
    setPrecoVarejoForm('');
    setTemAtacadoForm(true);
    setQtAtacadoForm('5');
    setPrecoAtacadoForm('');
    setEstoqueInicialForm('30');
  };

  const salvarProduto = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvandoProduto(true);
    try {
      const precoVarejo = Number(precoVarejoForm);
      const precos: ItemPreco[] = [{ tipo: TIPO_VAREJO, preco: precoVarejo }];
      let qtAtacado: number | null = null;
      if (temAtacadoForm) {
        const precoAtacado = Number(precoAtacadoForm);
        if (precoAtacado >= precoVarejo) {
          mostrarAviso('erro', 'O preço de atacado deve ser menor que o preço de varejo.');
          setSalvandoProduto(false);
          return;
        }
        qtAtacado = Number(qtAtacadoForm);
        precos.push({ tipo: TIPO_ATACADO, preco: precoAtacado });
      }
      const payload = {
        sku: skuForm.trim(),
        nome: nomeProdForm.trim(),
        descricao: descProdForm.trim() || null,
        imagemUrl: imagemUrlForm.trim() || null,
        categoriaId: catProdForm || null,
        qtAtacado,
        precos,
        atributos: {},
        ativo: true,
      };
      const salvo = editandoProdutoId
        ? await adminApi.atualizarProduto(editandoProdutoId, payload)
        : await adminApi.criarProduto(payload);

      await adminApi.ajustarEstoque(salvo.id, Number(estoqueInicialForm));
      limparFormProduto();
      await recarregarCatalogo();
      mostrarAviso(
        'ok',
        editandoProdutoId
          ? 'Item atualizado com sucesso no catálogo.'
          : 'Novo item publicado no catálogo.'
      );
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao salvar produto');
    } finally {
      setSalvandoProduto(false);
    }
  };

  const desativarItemCatalogo = async (p: Produto) => {
    try {
      await adminApi.desativarProduto(p.id);
      if (editandoProdutoId === p.id) {
        limparFormProduto();
      }
      await recarregarCatalogo();
      mostrarAviso('ok', `Item "${p.nome}" desativado do catálogo.`);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao desativar produto');
    }
  };

  const criarNovaCategoria = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaCategoriaNome.trim()) return;
    try {
      const criada = await adminApi.criarCategoria({ nome: novaCategoriaNome.trim(), paiId: null });
      setNovaCategoriaNome('');
      setCatProdForm(criada.id);
      await recarregarCatalogo();
      mostrarAviso('ok', `Categoria "${criada.nome}" criada.`);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao criar categoria');
    }
  };

  const salvarEstoqueRapido = async (produtoId: string, novoSaldo: number) => {
    const saldoLimpo = Math.max(0, Math.floor(novoSaldo));
    try {
      await adminApi.ajustarEstoque(produtoId, saldoLimpo);
      await recarregarCatalogo();
      mostrarAviso('ok', `Estoque atualizado para ${saldoLimpo} un.`);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao ajustar estoque');
    }
  };

  const alternarGatewayMock = async () => {
    try {
      const novoEstado = !aprovarMock;
      await adminApi.configurarGatewayMock(novoEstado);
      await recarregarMock();
      mostrarAviso(
        novoEstado ? 'ok' : 'erro',
        novoEstado
          ? 'Gateway simulado configurado para APROVAR pagamentos.'
          : 'Gateway simulado configurado para RECUSAR pagamentos (teste de compensação Saga).'
      );
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao alterar gateway mock');
    }
  };

  const itensMenu: Array<{
    id: AdminSubRoute;
    rotaPath: string;
    titulo: string;
    subtitulo: string;
    badge?: string | number;
  }> = [
    {
      id: 'dashboard',
      rotaPath: '/admin',
      titulo: 'Dashboard de Vendas',
      subtitulo: 'Indicadores e resumo',
    },
    {
      id: 'itens',
      rotaPath: '/admin/itens',
      titulo: 'Gerenciar Itens',
      subtitulo: 'Catálogo, preços e estoque',
      badge: produtos.length,
    },
    {
      id: 'pedidos',
      rotaPath: '/admin/pedidos',
      titulo: 'Gerenciar Pedidos',
      subtitulo: 'Expedição e entregas',
      badge: metricas.porStatus.PAGO > 0 ? `${metricas.porStatus.PAGO} p/ envio` : listaPedidos.length,
    },
    {
      id: 'pagamentos',
      rotaPath: '/admin/pagamentos',
      titulo: 'Gerenciar Pagamentos',
      subtitulo: 'Transações e Gateway Saga',
      badge: aprovarMock ? 'ON' : 'RECUSA',
    },
  ];

  const rotaAtualLabel = itensMenu.find((m) => m.id === aba)?.rotaPath ?? '/admin';

  return (
    <div className="min-h-screen flex flex-col bg-bg-page">
      {/* Topbar exclusiva do Painel Admin */}
      <header className="bg-brand-black text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-brand-amber text-brand-black font-bold text-sm flex items-center justify-center">
              DC
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight">
                  Distri<span className="text-brand-amber">Commerce</span>
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-sm bg-brand-navy text-brand-amber border border-brand-amber/30">
                  Backoffice Admin
                </span>
              </div>
              <p className="text-[11px] text-white/60 font-mono">Rota ativa: {rotaAtualLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-xs">
              <span className="text-white/70">Gateway:</span>
              <Badge variant={aprovarMock ? 'success' : 'danger'}>
                {aprovarMock ? 'Aprovando' : 'Recusando'}
              </Badge>
            </div>

            {onVoltarParaLoja && (
              <Button variant="accent" size="sm" onClick={onVoltarParaLoja}>
                ← Voltar para a Loja
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                encerrarSessao();
                onVoltarParaLoja?.();
              }}
            >
              Sair ({usuario.nome.split(' ')[0]})
            </Button>
          </div>
        </div>
      </header>

      {/* Corpo do Painel com Sidebar de sub-rotas admin/* */}
      <div className="max-w-7xl mx-auto w-full px-4 py-6 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 space-y-3">
          <Card className="p-3 bg-brand-navy text-white border-brand-navy space-y-1.5">
            <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/60">
              Navegação do Painel
            </p>
            {itensMenu.map((item) => {
              const ativo = aba === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => mudarAba(item.id)}
                  className={clsx(
                    'w-full text-left px-3 py-2.5 rounded-md transition-colors flex items-center justify-between gap-2 cursor-pointer',
                    ativo
                      ? 'bg-brand-amber text-brand-black font-semibold'
                      : 'text-white/85 hover:bg-white/10'
                  )}
                >
                  <div>
                    <span className="block text-xs sm:text-sm leading-tight">{item.titulo}</span>
                    <span
                      className={clsx(
                        'block text-[11px] leading-tight mt-0.5',
                        ativo ? 'text-brand-black/75' : 'text-white/55'
                      )}
                    >
                      {item.subtitulo}
                    </span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={clsx(
                        'text-[10px] font-bold px-2 py-0.5 rounded-sm shrink-0',
                        ativo
                          ? 'bg-brand-black text-brand-amber'
                          : 'bg-white/15 text-white'
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </Card>

          <Card className="p-4 space-y-2 text-xs">
            <p className="font-semibold text-brand-black">Status da Operação</p>
            <div className="flex justify-between text-ink-secondary">
              <span>Itens ativos:</span>
              <strong className="text-brand-black">{produtos.length}</strong>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <span>Categorias:</span>
              <strong className="text-brand-black">{categorias.length}</strong>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <span>Pedidos pagos p/ envio:</span>
              <strong className="text-brand-navy">{metricas.porStatus.PAGO}</strong>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <span>Alertas de estoque (≤ 5):</span>
              <strong
                className={
                  metricas.itensEstoqueBaixo.length > 0 ? 'text-danger-text' : 'text-success-text'
                }
              >
                {metricas.itensEstoqueBaixo.length}
              </strong>
            </div>
          </Card>
        </aside>

        <section className="lg:col-span-9 space-y-6">
          {/* ==================== SUB-ROTA 1: /admin (DASHBOARD DE VENDAS) ==================== */}
          {aba === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold text-brand-black">Dashboard de Vendas</h1>
                  <p className="text-xs text-ink-muted">
                    Acompanhamento em tempo real de faturamento, funil de pedidos e alertas de
                    estoque.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => mudarAba('itens')}>
                    + Novo Produto
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => mudarAba('pedidos')}>
                    Ver Expedição ({metricas.porStatus.PAGO})
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <Card className="space-y-1 border-l-4 border-l-brand-navy">
                  <span className="text-xs font-medium text-ink-muted">Receita Aprovada</span>
                  <p className="text-xl font-bold text-brand-black">
                    {formatarMoeda(metricas.receitaAprovada)}
                  </p>
                  <span className="text-[11px] text-ink-secondary">
                    {metricas.qtdAprovados} pedidos confirmados
                  </span>
                </Card>

                <Card className="space-y-1 border-l-4 border-l-brand-amber">
                  <span className="text-xs font-medium text-ink-muted">Ticket Médio</span>
                  <p className="text-xl font-bold text-brand-black">
                    {formatarMoeda(metricas.ticketMedio)}
                  </p>
                  <span className="text-[11px] text-ink-secondary">
                    Varejo &amp; Atacado combinados
                  </span>
                </Card>

                <Card className="space-y-1">
                  <span className="text-xs font-medium text-ink-muted">Total de Pedidos</span>
                  <p className="text-xl font-bold text-brand-black">{metricas.totalPedidos}</p>
                  <span className="text-[11px] text-ink-secondary">
                    {metricas.porStatus.ENTREGUE} entregues • {metricas.porStatus.CANCELADO}{' '}
                    cancelados
                  </span>
                </Card>

                <Card className="space-y-1">
                  <span className="text-xs font-medium text-ink-muted">Catálogo &amp; Estoque</span>
                  <p className="text-xl font-bold text-brand-black">{produtos.length} itens</p>
                  <span
                    className={clsx(
                      'text-[11px] font-medium',
                      metricas.itensEstoqueBaixo.length > 0
                        ? 'text-danger-text'
                        : 'text-success-text'
                    )}
                  >
                    {metricas.itensEstoqueBaixo.length} com estoque crítico (≤ 5)
                  </span>
                </Card>
              </div>

              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-brand-black">
                    Distribuição de Pedidos por Etapa da Saga
                  </h3>
                  <span className="text-xs text-ink-muted">
                    Clique em um status para filtrar em /admin/pedidos
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(
                    [
                      ['PENDENTE', 'Processando'],
                      ['PAGO', 'Pago (Enviar)'],
                      ['ENVIADO', 'Em Transporte'],
                      ['ENTREGUE', 'Entregues'],
                      ['CANCELADO', 'Cancelados'],
                    ] as Array<[StatusPedido, string]>
                  ).map(([stKey, label]) => {
                    const info = statusPedidoInfo(stKey);
                    const qtd = metricas.porStatus[stKey] ?? 0;
                    return (
                      <button
                        key={stKey}
                        type="button"
                        onClick={() => {
                          setFiltroStatusPedido(stKey);
                          mudarAba('pedidos');
                        }}
                        className="p-3 rounded-md border border-border-subtle hover:border-brand-navy text-left transition-colors cursor-pointer space-y-1.5"
                      >
                        <Badge variant={info.variant}>{label}</Badge>
                        <p className="text-2xl font-bold text-brand-black">{qtd}</p>
                      </button>
                    );
                  })}
                </div>
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-brand-black">
                      Últimos Pedidos Recebidos
                    </h3>
                    <button
                      type="button"
                      onClick={() => mudarAba('pedidos')}
                      className="text-xs font-semibold text-brand-navy hover:underline cursor-pointer"
                    >
                      Ver todos →
                    </button>
                  </div>
                  {listaPedidos.length === 0 ? (
                    <p className="text-xs text-ink-muted py-4">Nenhum pedido registrado ainda.</p>
                  ) : (
                    <div className="divide-y divide-border-subtle">
                      {listaPedidos.slice(0, 6).map((p) => {
                        const st = statusPedidoInfo(p.status);
                        return (
                          <div
                            key={p.id}
                            className="py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-brand-black">
                                #{p.id.slice(0, 8)}
                              </span>{' '}
                              <span className="text-ink-muted">
                                • {p.enderecoEntrega.cidade}/{p.enderecoEntrega.uf}
                              </span>
                              <p className="text-ink-secondary">
                                {p.itens.length} item(ns) •{' '}
                                <strong>{formatarMoeda(p.valor)}</strong>
                              </p>
                            </div>
                            <Badge variant={st.variant}>{st.label}</Badge>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-brand-black">
                      Monitoramento de Estoque Crítico
                    </h3>
                    <button
                      type="button"
                      onClick={() => mudarAba('itens')}
                      className="text-xs font-semibold text-brand-navy hover:underline cursor-pointer"
                    >
                      Gerenciar estoque →
                    </button>
                  </div>
                  {metricas.itensEstoqueBaixo.length === 0 ? (
                    <p className="text-xs text-success-text py-4">
                      Todos os produtos estão com saldo saudável acima de 5 unidades.
                    </p>
                  ) : (
                    <div className="divide-y divide-border-subtle">
                      {metricas.itensEstoqueBaixo.map((p) => {
                        const saldo = estoqueMap[p.id] ?? 0;
                        return (
                          <div
                            key={p.id}
                            className="py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-brand-black">{p.nome}</p>
                              <p className="text-ink-muted">SKU: {p.sku}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={saldo === 0 ? 'danger' : 'amber'}>
                                {saldo === 0 ? 'Esgotado (0)' : `Restam ${saldo} un.`}
                              </Badge>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void salvarEstoqueRapido(p.id, saldo + 20)}
                              >
                                +20 un.
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* ==================== SUB-ROTA 2: /admin/itens (GERENCIAR ITENS E ESTOQUE) ==================== */}
          {aba === 'itens' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-brand-black">
                  Gerenciar Itens Disponíveis à Venda
                </h1>
                <p className="text-xs text-ink-muted">
                  Cadastre produtos, edite preços de varejo e atacado, gerencie categorias e ajuste
                  o saldo de estoque.
                </p>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Formulário CRUD do Produto */}
                <Card className="xl:col-span-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-brand-black">
                      {editandoProdutoId ? 'Editar item selecionado' : 'Cadastrar novo item'}
                    </h3>
                    {editandoProdutoId && (
                      <Badge variant="amber">Editando #{editandoProdutoId.slice(0, 6)}</Badge>
                    )}
                  </div>

                  <form onSubmit={salvarProduto} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        label="SKU interno"
                        required
                        placeholder="Ex.: PERIF-010"
                        value={skuForm}
                        onChange={(e) => setSkuForm(e.target.value)}
                      />
                      <Select
                        label="Categoria"
                        value={catProdForm}
                        onChange={(e) => setCatProdForm(e.target.value)}
                      >
                        <option value="">Sem categoria</option>
                        {categorias.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nome}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <Input
                      label="Título comercial do produto"
                      required
                      value={nomeProdForm}
                      onChange={(e) => setNomeProdForm(e.target.value)}
                    />

                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <Input
                          label="URL da imagem (banco de dados)"
                          type="url"
                          placeholder="https://images.unsplash.com/..."
                          value={imagemUrlForm}
                          onChange={(e) => setImagemUrlForm(e.target.value)}
                        />
                      </div>
                      <ProductImage
                        src={imagemUrlForm.trim() || null}
                        alt={nomeProdForm || 'Prévia'}
                        className="w-12 h-12 rounded-md border border-border-subtle shrink-0 mt-4"
                      />
                    </div>

                    <Input
                      label="Descrição detalhada"
                      value={descProdForm}
                      onChange={(e) => setDescProdForm(e.target.value)}
                    />

                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        label="Preço Varejo (R$)"
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={precoVarejoForm}
                        onChange={(e) => setPrecoVarejoForm(e.target.value)}
                      />
                      <Input
                        label="Saldo em Estoque"
                        type="number"
                        min="0"
                        required
                        value={estoqueInicialForm}
                        onChange={(e) => setEstoqueInicialForm(e.target.value)}
                      />
                    </div>

                    <div className="p-3 rounded-md bg-brand-amber-soft border border-brand-amber/30 space-y-2.5">
                      <label className="flex items-center gap-2 text-xs font-semibold text-brand-navy cursor-pointer">
                        <input
                          type="checkbox"
                          checked={temAtacadoForm}
                          onChange={(e) => setTemAtacadoForm(e.target.checked)}
                        />
                        Habilitar preço progressivo de Atacado
                      </label>
                      {temAtacadoForm && (
                        <div className="grid grid-cols-2 gap-3">
                          <Input
                            label="Qtd. mínima (≥ 2)"
                            type="number"
                            min="2"
                            required
                            value={qtAtacadoForm}
                            onChange={(e) => setQtAtacadoForm(e.target.value)}
                          />
                          <Input
                            label="Preço Atacado (R$)"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={precoAtacadoForm}
                            onChange={(e) => setPrecoAtacadoForm(e.target.value)}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        type="submit"
                        variant="primary"
                        className="flex-1"
                        disabled={salvandoProduto}
                      >
                        {salvandoProduto
                          ? 'Salvando…'
                          : editandoProdutoId
                            ? 'Salvar alterações'
                            : 'Publicar no catálogo'}
                      </Button>
                      {editandoProdutoId && (
                        <Button type="button" variant="secondary" onClick={limparFormProduto}>
                          Cancelar
                        </Button>
                      )}
                    </div>
                  </form>

                  <div className="pt-4 border-t border-border-subtle space-y-2">
                    <p className="text-xs font-semibold text-brand-black">
                      Nova Categoria de Produtos
                    </p>
                    <form onSubmit={criarNovaCategoria} className="flex gap-2">
                      <div className="flex-1">
                        <Input
                          placeholder="Nome da nova categoria…"
                          value={novaCategoriaNome}
                          onChange={(e) => setNovaCategoriaNome(e.target.value)}
                        />
                      </div>
                      <Button type="submit" variant="secondary" size="sm">
                        Criar
                      </Button>
                    </form>
                  </div>
                </Card>

                {/* Listagem, busca, ajuste de estoque e exclusão de itens */}
                <Card className="xl:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-brand-black">
                        Itens Cadastrados ({produtosFiltrados.length})
                      </h3>
                      <p className="text-xs text-ink-muted">
                        Edite dados, ajuste o estoque rapidamente ou desative itens fora de linha.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <Input
                        placeholder="Filtrar por nome ou SKU…"
                        value={buscaItemAdmin}
                        onChange={(e) => setBuscaItemAdmin(e.target.value)}
                      />
                    </div>
                    <Select
                      value={filtroCatAdmin}
                      onChange={(e) => setFiltroCatAdmin(e.target.value)}
                    >
                      <option value="">Todas as categorias</option>
                      {categorias.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {produtosFiltrados.length === 0 ? (
                    <p className="text-xs text-ink-muted py-8 text-center">
                      Nenhum item encontrado para o filtro selecionado.
                    </p>
                  ) : (
                    <div className="divide-y divide-border-subtle">
                      {produtosFiltrados.map((p) => {
                        const saldoAtual = estoqueMap[p.id] ?? 0;
                        const valorInputEstoque =
                          estoqueEditavel[p.id] !== undefined
                            ? estoqueEditavel[p.id]
                            : String(saldoAtual);
                        const nomeCategoria = p.categoriaId
                          ? categoriasMap[p.categoriaId] || 'Categoria'
                          : 'Sem categoria';

                        return (
                          <div key={p.id} className="py-3.5 space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <ProductImage
                                  src={p.imagemUrl}
                                  alt={p.nome}
                                  className="w-14 h-14 rounded-md border border-border-subtle shrink-0"
                                />
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-sm text-brand-black">
                                      {p.nome}
                                    </span>
                                    <Badge variant="neutral">{p.sku}</Badge>
                                    <Badge variant="amber">{nomeCategoria}</Badge>
                                  </div>
                                  {p.descricao && (
                                    <p className="text-ink-muted line-clamp-1">{p.descricao}</p>
                                  )}
                                  <p className="text-ink-secondary pt-0.5">
                                    Varejo:{' '}
                                    <strong className="text-brand-black">
                                      {formatarMoeda(obterPrecoPorTipo(p, TIPO_VAREJO) ?? 0)}
                                    </strong>
                                    {p.qtAtacado != null && (
                                      <span className="text-brand-navy font-semibold">
                                        {' '}
                                        • Atacado (mín. {p.qtAtacado} un.):{' '}
                                        {formatarMoeda(obterPrecoPorTipo(p, TIPO_ATACADO) ?? 0)}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => iniciarEdicaoProduto(p)}
                                >
                                  Editar
                                </Button>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() => void desativarItemCatalogo(p)}
                                >
                                  Desativar
                                </Button>
                              </div>
                            </div>

                            {/* Controle rápido de saldo em estoque */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pl-17 pt-1">
                              <div className="flex items-center gap-2">
                                <span className="text-ink-muted">Estoque:</span>
                                <Badge variant={saldoAtual <= 5 ? 'danger' : 'success'}>
                                  {saldoAtual} disp.
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  aria-label={`Saldo de ${p.nome}`}
                                  value={valorInputEstoque}
                                  onChange={(e) =>
                                    setEstoqueEditavel({
                                      ...estoqueEditavel,
                                      [p.id]: e.target.value,
                                    })
                                  }
                                  className="w-20 rounded-md border border-border-strong bg-bg-surface px-2 py-1 text-xs text-brand-black"
                                />
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() =>
                                    void salvarEstoqueRapido(p.id, Number(valorInputEstoque))
                                  }
                                >
                                  Atualizar saldo
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* ==================== SUB-ROTA 3: /admin/pedidos (GERENCIAR PEDIDOS) ==================== */}
          {aba === 'pedidos' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-brand-black">
                    Gerenciar Pedidos e Expedição
                  </h1>
                  <p className="text-xs text-ink-muted">
                    Filtre pedidos por status, confira itens e endereço de entrega, informe o
                    código de rastreio e confirme entregas.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => void recarregarPedidos()}>
                  Atualizar lista
                </Button>
              </div>

              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      ['TODOS', 'PAGO', 'ENVIADO', 'ENTREGUE', 'PENDENTE', 'CANCELADO'] as const
                    ).map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={filtroStatusPedido === st ? 'primary' : 'secondary'}
                        onClick={() => setFiltroStatusPedido(st)}
                      >
                        {st === 'TODOS'
                          ? `Todos (${listaPedidos.length})`
                          : `${st} (${metricas.porStatus[st] ?? 0})`}
                      </Button>
                    ))}
                  </div>

                  <div className="w-full sm:w-64">
                    <Input
                      placeholder="Buscar por ID, cidade ou produto…"
                      value={buscaPedidoId}
                      onChange={(e) => setBuscaPedidoId(e.target.value)}
                    />
                  </div>
                </div>

                {pedidosFiltrados.length === 0 ? (
                  <p className="text-xs text-ink-muted py-8 text-center">
                    Nenhum pedido encontrado com os critérios selecionados.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pedidosFiltrados.map((p) => {
                      const st = statusPedidoInfo(p.status);
                      return (
                        <div
                          key={p.id}
                          className="p-4 rounded-md border border-border-subtle space-y-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
                            <div>
                              <span className="font-bold text-sm text-brand-black">
                                Pedido #{p.id.slice(0, 8)}
                              </span>
                              <span className="text-ink-muted ml-2">
                                • {new Date(p.criadoEm).toLocaleString('pt-BR')}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-brand-black">
                                {formatarMoeda(p.valor)}
                              </span>
                              <Badge variant={st.variant}>{st.label}</Badge>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <p className="font-semibold text-brand-black">Itens do pedido:</p>
                              {p.itens.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between text-ink-secondary"
                                >
                                  <span>
                                    {item.quantidade}x {item.nomeProduto}{' '}
                                    <Badge
                                      variant={item.tipoPreco === TIPO_ATACADO ? 'amber' : 'neutral'}
                                    >
                                      {item.tipoPreco === TIPO_ATACADO ? 'Atacado' : 'Varejo'}
                                    </Badge>
                                  </span>
                                  <span className="font-medium">
                                    {formatarMoeda(item.precoUnitario * item.quantidade)}
                                  </span>
                                </div>
                              ))}
                            </div>

                            <div className="space-y-1 text-ink-secondary">
                              <p className="font-semibold text-brand-black">Destino de entrega:</p>
                              <p>
                                {p.enderecoEntrega.logradouro}, {p.enderecoEntrega.numero}
                                {p.enderecoEntrega.complemento
                                  ? ` (${p.enderecoEntrega.complemento})`
                                  : ''}
                              </p>
                              <p>
                                {p.enderecoEntrega.bairro} — {p.enderecoEntrega.cidade}/
                                {p.enderecoEntrega.uf} • CEP {p.enderecoEntrega.cep}
                              </p>
                              <p className="text-ink-muted">
                                Frete: {formatarMoeda(p.freteValor)} • Prazo:{' '}
                                {p.prazoEntregaDias ?? '-'} dias úteis
                              </p>
                            </div>
                          </div>

                          {p.status === 'PAGO' && (
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle">
                              <div className="flex-1 min-w-48">
                                <Input
                                  placeholder="Código de rastreio (ex.: BR987654321)"
                                  value={rastreioPorPedido[p.id] || ''}
                                  onChange={(e) =>
                                    setRastreioPorPedido({
                                      ...rastreioPorPedido,
                                      [p.id]: e.target.value,
                                    })
                                  }
                                />
                              </div>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={async () => {
                                  await adminApi.registrarEnvio(
                                    p.id,
                                    rastreioPorPedido[p.id]?.trim() || 'BR123456789'
                                  );
                                  await recarregarPedidos();
                                  mostrarAviso('ok', `Pedido #${p.id.slice(0, 8)} despachado!`);
                                }}
                              >
                                Despachar pedido
                              </Button>
                            </div>
                          )}

                          {p.status === 'ENVIADO' && (
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                              <span className="text-ink-secondary">
                                Código de rastreio: <strong>{p.codigoRastreio}</strong>
                              </span>
                              <Button
                                size="sm"
                                variant="accent"
                                onClick={async () => {
                                  await adminApi.registrarEntrega(p.id);
                                  await recarregarPedidos();
                                  mostrarAviso(
                                    'ok',
                                    `Entrega do pedido #${p.id.slice(0, 8)} confirmada!`
                                  );
                                }}
                              >
                                Confirmar entrega ao cliente
                              </Button>
                            </div>
                          )}

                          {p.status === 'CANCELADO' && p.motivoCancelamento && (
                            <div className="pt-2 border-t border-border-subtle text-danger-text font-medium">
                              Motivo do cancelamento (Saga): {p.motivoCancelamento}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* ==================== SUB-ROTA 4: /admin/pagamentos (GERENCIAR PAGAMENTOS) ==================== */}
          {aba === 'pagamentos' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-brand-black">
                  Gerenciar Pagamentos &amp; Gateway Simulado
                </h1>
                <p className="text-xs text-ink-muted">
                  Controle o comportamento do serviço de pagamentos na Saga coreografada via Kafka
                  e audite todas as transações processadas.
                </p>
              </div>

              <Card className="flex flex-wrap items-center justify-between gap-4 bg-brand-navy text-white border-brand-navy">
                <div className="space-y-1 max-w-xl">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold">Simulador do Gateway de Pagamentos</h3>
                    <Badge variant={aprovarMock ? 'success' : 'danger'}>
                      {aprovarMock ? 'Aprovando cobranças' : 'Recusando cobranças'}
                    </Badge>
                  </div>
                  <p className="text-xs text-white/75">
                    Quando configurado para recusar, o microsserviço publica{' '}
                    <code className="text-brand-amber">PagamentoFalhou</code> no Kafka, acionando a
                    compensação automática de estoque e o cancelamento do pedido.
                  </p>
                </div>

                <Button
                  variant={aprovarMock ? 'danger' : 'accent'}
                  onClick={() => void alternarGatewayMock()}
                >
                  {aprovarMock ? 'Simular recusa de pagamentos' : 'Voltar a aprovar pagamentos'}
                </Button>
              </Card>

              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(['TODOS', 'APROVADO', 'RECUSADO', 'REEMBOLSADO'] as const).map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={filtroStatusTransacao === st ? 'primary' : 'secondary'}
                        onClick={() => setFiltroStatusTransacao(st)}
                      >
                        {st === 'TODOS' ? `Todas (${listaTransacoes.length})` : st}
                      </Button>
                    ))}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void recarregarTransacoes()}
                  >
                    Atualizar transações
                  </Button>
                </div>

                {transacoesFiltradas.length === 0 ? (
                  <p className="text-xs text-ink-muted py-8 text-center">
                    Nenhuma transação registrada para o filtro selecionado.
                  </p>
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {transacoesFiltradas.map((t) => {
                      const st = statusTransacaoInfo(t.status);
                      return (
                        <div
                          key={t.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-0.5">
                            <p className="font-semibold text-brand-black">
                              Transação #{t.id.slice(0, 8)} • Pedido #{t.pedidoId.slice(0, 8)}
                            </p>
                            <p className="text-ink-muted">
                              Gateway ID: {t.gatewayId || 'N/A (recusado)'} •{' '}
                              {new Date(t.criadoEm).toLocaleString('pt-BR')}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-bold text-sm text-brand-black">
                              {formatarMoeda(Number(t.valor))}
                            </span>
                            <Badge variant={st.variant}>{st.label}</Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminPage;
