import React, { useRef } from 'react';
import clsx from 'clsx';
import {
  formatarMoeda,
  obterPrecoPorTipo,
  TIPO_ATACADO,
  TIPO_VAREJO,
} from '../../../shared/model/catalog';
import {
  EstadoCircuito,
  ModoGateway,
  StatusPedido,
  StatusTransacao,
} from '../../../shared/model/order';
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
import { ControlesPaginacao } from '../components/ControlesPaginacao';
import { AdminSubRoute, useAdmin } from '../hooks/useAdmin';
import {
  baixarCsv,
  gerarCsvEstoque,
  gerarCsvPedidos,
  gerarCsvProdutos,
} from '../model/exportacaoCsv';

// Mesmo limite usado nos alertas de estoque do dashboard (useAdmin)
const LIMITE_ESTOQUE_CRITICO = 5;

export type { AdminSubRoute };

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

const MODOS_GATEWAY: Array<{ modo: ModoGateway; titulo: string; descricao: string }> = [
  { modo: 'APROVAR', titulo: 'Aprovar', descricao: 'Responde na hora e aprova a cobrança.' },
  { modo: 'RECUSAR', titulo: 'Recusar', descricao: 'Recusa: PagamentoFalhou cancela o pedido.' },
  { modo: 'FALHAR', titulo: 'Fora do ar', descricao: 'Responde 503: falha técnica, abre o circuito.' },
  { modo: 'LENTO', titulo: 'Lento', descricao: 'Demora 5s e estoura o timeout de 3s.' },
];

function circuitoInfo(circuito: EstadoCircuito | null): { label: string; variant: BadgeVariant } {
  switch (circuito) {
    case 'CLOSED':
      return { label: 'Circuito fechado', variant: 'success' };
    case 'OPEN':
      return { label: 'Circuito ABERTO', variant: 'danger' };
    case 'HALF_OPEN':
      return { label: 'Circuito meio-aberto', variant: 'amber' };
    default:
      return { label: circuito ?? 'Circuito ?', variant: 'neutral' };
  }
}

export const AdminPage: React.FC<AdminPageProps> = ({
  secaoAtiva = 'dashboard',
  onNavegarSecao,
  onVoltarParaLoja,
  onIrParaConta,
}) => {
  const {
    usuario,
    ehAdmin,
    encerrarSessao,
    aba,
    mudarAba,
    produtos,
    categorias,
    estoqueMap,
    categoriasMap,
    ultimosPedidos,
    paginacaoPedidos,
    paginacaoTransacoes,
    modoGateway,
    circuitoGateway,
    veiculos,
    metricas,
    produtosFiltrados,
    pedidosFiltrados,
    transacoesFiltradas,
    mostrarFormProduto,
    editandoProdutoId,
    skuForm,
    setSkuForm,
    nomeProdForm,
    setNomeProdForm,
    descProdForm,
    setDescProdForm,
    imagemUrlForm,
    setImagemUrlForm,
    catProdForm,
    setCatProdForm,
    precoVarejoForm,
    setPrecoVarejoForm,
    temAtacadoForm,
    setTemAtacadoForm,
    qtAtacadoForm,
    setQtAtacadoForm,
    precoAtacadoForm,
    setPrecoAtacadoForm,
    estoqueInicialForm,
    setEstoqueInicialForm,
    salvandoProduto,
    importandoCsv,
    resultadoImportacao,
    setResultadoImportacao,
    importarCsv,
    buscaItemAdmin,
    setBuscaItemAdmin,
    filtroCatAdmin,
    setFiltroCatAdmin,
    novaCategoriaNome,
    setNovaCategoriaNome,
    estoqueEditavel,
    setEstoqueEditavel,
    filtroStatusPedido,
    setFiltroStatusPedido,
    buscaPedidoId,
    setBuscaPedidoId,
    rastreioPorPedido,
    setRastreioPorPedido,
    filtroStatusTransacao,
    setFiltroStatusTransacao,
    recarregarPedidos,
    recarregarTransacoes,
    abrirNovoProduto,
    fecharFormProduto,
    iniciarEdicaoProduto,
    salvarProduto,
    desativarItemCatalogo,
    criarNovaCategoria,
    salvarEstoqueRapido,
    despacharPedido,
    confirmarEntregaPedido,
    configurarModoGateway,
  } = useAdmin({ secaoAtiva, onNavegarSecao });
  const inputCsvRef = useRef<HTMLInputElement>(null);
  const circuito = circuitoInfo(circuitoGateway);

  if (!ehAdmin || !usuario) {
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
      badge: metricas.porStatus.PAGO > 0 ? `${metricas.porStatus.PAGO} p/ envio` : metricas.totalPedidos,
    },
    {
      id: 'pagamentos',
      rotaPath: '/admin/pagamentos',
      titulo: 'Gerenciar Pagamentos',
      subtitulo: 'Transações e Gateway Saga',
      badge: circuitoGateway === 'OPEN' ? 'ABERTO' : (modoGateway ?? '?'),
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
              <Badge variant={modoGateway === 'APROVAR' ? 'success' : 'danger'}>
                {modoGateway ?? 'sem resposta'}
              </Badge>
              <Badge variant={circuito.variant}>{circuito.label}</Badge>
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
                  <Button variant="secondary" size="sm" onClick={abrirNovoProduto}>
                    + Adicionar novo item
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
                  {ultimosPedidos.length === 0 ? (
                    <p className="text-xs text-ink-muted py-4">Nenhum pedido registrado ainda.</p>
                  ) : (
                    <div className="divide-y divide-border-subtle">
                      {ultimosPedidos.map((p) => {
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
              {/* Cabeçalho superior à lista com o botão de Adicionar Novo Item */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-brand-black">
                    Itens Disponíveis à Venda
                  </h1>
                  <p className="text-xs text-ink-muted">
                    Gerencie os produtos publicados no catálogo, preços de varejo e atacado e saldo
                    em estoque.
                  </p>
                </div>

                {mostrarFormProduto ? (
                  <Button variant="secondary" onClick={fecharFormProduto}>
                    ← Voltar para a lista de itens
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="/modelo-produtos.csv"
                      download
                      className="text-xs font-medium text-brand-navy underline underline-offset-2"
                    >
                      Baixar modelo CSV
                    </a>
                    <input
                      ref={inputCsvRef}
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const arquivo = e.target.files?.[0];
                        e.target.value = ''; // permite reenviar o mesmo arquivo depois de corrigir
                        if (arquivo) void importarCsv(arquivo);
                      }}
                    />
                    <Button
                      variant="secondary"
                      disabled={importandoCsv}
                      onClick={() => inputCsvRef.current?.click()}
                    >
                      {importandoCsv ? 'Importando…' : 'Importar CSV'}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={produtosFiltrados.length === 0}
                      title="Exporta os itens listados abaixo, com o filtro atual"
                      onClick={() =>
                        baixarCsv(
                          'produtos',
                          gerarCsvProdutos(produtosFiltrados, estoqueMap, categoriasMap)
                        )
                      }
                    >
                      Exportar CSV
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={produtos.length === 0}
                      onClick={() =>
                        baixarCsv(
                          'estoque',
                          gerarCsvEstoque(produtos, estoqueMap, LIMITE_ESTOQUE_CRITICO)
                        )
                      }
                    >
                      Exportar estoque
                    </Button>
                    <Button variant="accent" onClick={abrirNovoProduto}>
                      + Adicionar novo item
                    </Button>
                  </div>
                )}
              </div>

              {/* Relatório da última carga por CSV */}
              {resultadoImportacao && (
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-brand-black">Importação por CSV</h3>
                      <Badge variant="success">{resultadoImportacao.criados} criados</Badge>
                      {resultadoImportacao.erros.length > 0 && (
                        <Badge variant="danger">{resultadoImportacao.erros.length} com erro</Badge>
                      )}
                      <span className="text-xs text-ink-muted">
                        de {resultadoImportacao.total} linhas
                      </span>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => setResultadoImportacao(null)}>
                      Fechar
                    </Button>
                  </div>
                  {resultadoImportacao.erros.length > 0 && (
                    <div className="max-h-56 overflow-y-auto divide-y divide-border-subtle text-xs">
                      {resultadoImportacao.erros.map((erro) => (
                        <div key={`${erro.linha}-${erro.sku}`} className="py-1.5 flex gap-3">
                          <span className="font-mono text-ink-muted w-16 shrink-0">
                            linha {erro.linha}
                          </span>
                          <span className="font-mono w-32 shrink-0 truncate">{erro.sku || '—'}</span>
                          <span className="text-danger-text">{erro.mensagem}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}

              {/* Formulário de Criação ou Edição (exibido ao clicar em "+ Adicionar novo item" ou "Editar") */}
              {mostrarFormProduto && (
                <Card className="space-y-5 border-2 border-brand-navy/20">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                    <div>
                      <h3 className="text-base font-bold text-brand-black">
                        {editandoProdutoId
                          ? 'Editar item do catálogo'
                          : 'Adicionar novo item ao catálogo'}
                      </h3>
                      <p className="text-xs text-ink-muted">
                        Preencha os campos abaixo e defina a regra de preço para varejo e atacado.
                      </p>
                    </div>
                    {editandoProdutoId && (
                      <Badge variant="amber">Editando #{editandoProdutoId.slice(0, 6)}</Badge>
                    )}
                  </div>

                  <form onSubmit={salvarProduto} className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-3">
                      <Input
                        label="SKU interno"
                        required
                        placeholder="Ex.: PERIF-010"
                        value={skuForm}
                        onChange={(e) => setSkuForm(e.target.value)}
                        // Código único: definido na criação e nunca alterado depois
                        disabled={editandoProdutoId != null}
                        title={editandoProdutoId ? 'O SKU não pode ser alterado' : undefined}
                        className={editandoProdutoId ? 'opacity-60 cursor-not-allowed' : undefined}
                      />
                      {editandoProdutoId && (
                        <p className="mt-1 text-[11px] text-ink-muted">
                          Código único: não pode ser alterado.
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-5">
                      <Input
                        label="Título comercial do produto"
                        required
                        value={nomeProdForm}
                        onChange={(e) => setNomeProdForm(e.target.value)}
                      />
                    </div>

                    <div className="md:col-span-4">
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

                    <div className="md:col-span-6 flex items-center gap-3">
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

                    <div className="md:col-span-6">
                      <Input
                        label="Descrição detalhada"
                        value={descProdForm}
                        onChange={(e) => setDescProdForm(e.target.value)}
                      />
                    </div>

                    <div className="md:col-span-3">
                      <Input
                        label="Preço Varejo (R$)"
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={precoVarejoForm}
                        onChange={(e) => setPrecoVarejoForm(e.target.value)}
                      />
                    </div>

                    <div className="md:col-span-3">
                      <Input
                        label="Saldo em Estoque"
                        type="number"
                        min="0"
                        required
                        value={estoqueInicialForm}
                        onChange={(e) => setEstoqueInicialForm(e.target.value)}
                      />
                    </div>

                    <div className="md:col-span-6 p-3 rounded-md bg-brand-amber-soft border border-brand-amber/30 space-y-2.5">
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

                    <div className="md:col-span-12 flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                      <Button type="button" variant="secondary" onClick={fecharFormProduto}>
                        Cancelar
                      </Button>
                      <Button type="submit" variant="primary" disabled={salvandoProduto}>
                        {salvandoProduto
                          ? 'Salvando…'
                          : editandoProdutoId
                            ? 'Salvar alterações do item'
                            : 'Publicar novo item'}
                      </Button>
                    </div>
                  </form>

                  <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-brand-black">
                      Precisa de uma nova categoria?
                    </span>
                    <form onSubmit={criarNovaCategoria} className="flex items-center gap-2">
                      <Input
                        placeholder="Nome da nova categoria…"
                        value={novaCategoriaNome}
                        onChange={(e) => setNovaCategoriaNome(e.target.value)}
                      />
                      <Button type="submit" variant="secondary" size="sm">
                        Criar categoria
                      </Button>
                    </form>
                  </div>
                </Card>
              )}

              {/* Lista principal de itens disponíveis à venda */}
              <Card className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-7">
                    <Input
                      placeholder="Buscar item por nome ou código SKU…"
                      value={buscaItemAdmin}
                      onChange={(e) => setBuscaItemAdmin(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <Select
                      value={filtroCatAdmin}
                      onChange={(e) => setFiltroCatAdmin(e.target.value)}
                    >
                      <option value="">Todas as categorias ({produtos.length} itens)</option>
                      {categorias.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                {produtosFiltrados.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-xs text-ink-muted">
                      Nenhum item encontrado para o filtro selecionado.
                    </p>
                    <Button variant="secondary" size="sm" onClick={abrirNovoProduto}>
                      + Adicionar novo item
                    </Button>
                  </div>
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
                        <div
                          key={p.id}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <ProductImage
                              src={p.imagemUrl}
                              alt={p.nome}
                              className="w-16 h-16 rounded-md border border-border-subtle shrink-0"
                            />
                            <div className="space-y-1 min-w-0">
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
                              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-ink-secondary">
                                <span>
                                  Varejo:{' '}
                                  <strong className="text-brand-black">
                                    {formatarMoeda(obterPrecoPorTipo(p, TIPO_VAREJO) ?? 0)}
                                  </strong>
                                </span>
                                {p.qtAtacado != null && (
                                  <span className="text-brand-navy font-semibold">
                                    Atacado (≥ {p.qtAtacado} un.):{' '}
                                    {formatarMoeda(obterPrecoPorTipo(p, TIPO_ATACADO) ?? 0)}
                                  </span>
                                )}
                                <Badge variant={saldoAtual <= 5 ? 'danger' : 'success'}>
                                  Estoque: {saldoAtual} un.
                                </Badge>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:justify-end">
                            <div className="flex items-center gap-1.5 mr-1">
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
                                className="w-18 rounded-md border border-border-strong bg-bg-surface px-2 py-1.5 text-xs text-brand-black"
                              />
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  void salvarEstoqueRapido(p.id, Number(valorInputEstoque))
                                }
                              >
                                Salvar saldo
                              </Button>
                            </div>

                            <Button
                              variant="primary"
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
                      );
                    })}
                  </div>
                )}
              </Card>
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
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pedidosFiltrados.length === 0}
                    title="Exporta os pedidos desta página, com o filtro atual"
                    onClick={() => baixarCsv('pedidos', gerarCsvPedidos(pedidosFiltrados))}
                  >
                    Exportar CSV
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => void recarregarPedidos()}>
                    Atualizar lista
                  </Button>
                </div>
              </div>

              {/* Frota IoT: status vem do MQTT (ONLINE ao conectar, OFFLINE pelo Last Will) */}
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-brand-black">Frota de entrega (IoT)</h3>
                    <p className="text-xs text-ink-muted">
                      Ao despachar, o pedido vai para um caminhão via MQTT; ele envia a posição a
                      cada 2s e confirma a entrega sozinho ao chegar.
                    </p>
                  </div>
                </div>
                {veiculos.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    Nenhum veículo conectou ainda (o iot-simulador está rodando?).
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {veiculos.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border-subtle text-xs"
                      >
                        <span
                          className={clsx(
                            'w-2 h-2 rounded-full',
                            v.status === 'ONLINE' ? 'bg-success-text' : 'bg-danger-text'
                          )}
                        />
                        <span className="font-mono font-semibold">{v.id}</span>
                        <Badge variant={v.status === 'ONLINE' ? 'success' : 'danger'}>
                          {v.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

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
                          ? `Todos (${metricas.totalPedidos})`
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
                                onClick={() => void despacharPedido(p.id)}
                              >
                                Despachar pedido
                              </Button>
                            </div>
                          )}

                          {p.status === 'ENVIADO' && (
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                              <span className="text-ink-secondary">
                                Código de rastreio: <strong>{p.codigoRastreio}</strong> • em rota
                                com veículo IoT, a entrega é confirmada automaticamente
                              </span>
                              <Button
                                size="sm"
                                variant="secondary"
                                title="Plano B, caso o veículo não confirme"
                                onClick={() => void confirmarEntregaPedido(p.id)}
                              >
                                Confirmar manualmente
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
                <ControlesPaginacao paginacao={paginacaoPedidos} rotuloItens="pedidos" />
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

              <Card className="space-y-4 bg-brand-navy text-white border-brand-navy">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 max-w-xl">
                    <h3 className="text-base font-bold">Gateway de pagamento externo (simulado)</h3>
                    <p className="text-xs text-white/75">
                      A cobrança é assíncrona: o pedido nasce pendente e um worker chama o gateway.
                      Falhas técnicas (fora do ar ou lento) são repetidas com espera crescente e, se
                      se acumularem, o <strong>circuit breaker</strong> abre e as cobranças esperam
                      sem chamar o gateway.
                    </p>
                  </div>
                  <Badge variant={circuito.variant}>{circuito.label}</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {MODOS_GATEWAY.map((m) => (
                    <button
                      key={m.modo}
                      type="button"
                      onClick={() => void configurarModoGateway(m.modo)}
                      className={clsx(
                        'text-left rounded-md border px-3 py-2 transition-colors',
                        modoGateway === m.modo
                          ? 'border-brand-amber bg-white/10'
                          : 'border-white/20 hover:bg-white/5'
                      )}
                    >
                      <span className="block text-sm font-semibold">
                        {m.titulo}
                        {modoGateway === m.modo && (
                          <span className="ml-2 text-[11px] text-brand-amber">● ativo</span>
                        )}
                      </span>
                      <span className="block text-[11px] text-white/70">{m.descricao}</span>
                    </button>
                  ))}
                </div>
              </Card>

              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(['TODOS', 'PENDENTE', 'APROVADO', 'RECUSADO', 'REEMBOLSADO'] as const).map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={filtroStatusTransacao === st ? 'primary' : 'secondary'}
                        onClick={() => setFiltroStatusTransacao(st)}
                      >
                        {st === 'TODOS' ? 'Todas' : st}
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
                              Gateway ID: {t.gatewayId || '—'} • {t.tentativas}{' '}
                              {t.tentativas === 1 ? 'tentativa' : 'tentativas'} •{' '}
                              {new Date(t.criadoEm).toLocaleString('pt-BR')}
                            </p>
                            {t.status === 'PENDENTE' && t.proximaTentativaEm && (
                              <p className="text-ink-muted">
                                Próxima tentativa:{' '}
                                {new Date(t.proximaTentativaEm).toLocaleTimeString('pt-BR')}
                              </p>
                            )}
                            {t.motivo && (
                              <p className="text-danger-text">
                                Motivo: {t.motivo.toLowerCase().replace(/_/g, ' ')}
                              </p>
                            )}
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
                <ControlesPaginacao paginacao={paginacaoTransacoes} rotuloItens="transações" />
              </Card>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminPage;
