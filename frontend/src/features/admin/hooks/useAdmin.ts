import React, { useEffect, useMemo, useState } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import {
  ItemPreco,
  obterPrecoPorTipo,
  Produto,
  ResultadoImportacao,
  TIPO_ATACADO,
  TIPO_VAREJO,
} from '../../../shared/model/catalog';
import { ModoGateway, StatusPedido, StatusTransacao } from '../../../shared/model/order';
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import { adminApi } from '../api/adminApi';
import { Paginacao, TAMANHO_PAGINA_ADMIN } from '../model/adminTypes';

export type AdminSubRoute = 'dashboard' | 'itens' | 'pedidos' | 'pagamentos';

type UseAdminOptions = {
  secaoAtiva: AdminSubRoute;
  onNavegarSecao?: (secao: AdminSubRoute) => void;
};

export function useAdmin({ secaoAtiva, onNavegarSecao }: UseAdminOptions) {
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
  const [mostrarFormProduto, setMostrarFormProduto] = useState(false);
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

  // Carga de produtos por CSV
  const [importandoCsv, setImportandoCsv] = useState(false);
  const [resultadoImportacao, setResultadoImportacao] = useState<ResultadoImportacao | null>(null);

  const [buscaItemAdmin, setBuscaItemAdmin] = useState('');
  const [filtroCatAdmin, setFiltroCatAdmin] = useState('');
  const [novaCategoriaNome, setNovaCategoriaNome] = useState('');
  const [estoqueEditavel, setEstoqueEditavel] = useState<Record<string, string>>({});

  // Estado de pedidos e expedição (filtros e página aplicados no backend)
  const [filtroStatusPedido, setFiltroStatusPedidoBruto] = useState<'TODOS' | StatusPedido>('TODOS');
  const [buscaPedidoId, setBuscaPedidoId] = useState('');
  const [buscaPedidoAplicada, setBuscaPedidoAplicada] = useState('');
  const [paginaPedidos, setPaginaPedidos] = useState(0);
  const [rastreioPorPedido, setRastreioPorPedido] = useState<Record<string, string>>({});

  // Estado de pagamentos
  const [filtroStatusTransacao, setFiltroStatusTransacaoBruto] = useState<
    'TODOS' | StatusTransacao
  >('TODOS');
  const [paginaTransacoes, setPaginaTransacoes] = useState(0);

  // Mudar filtro volta para a primeira página
  const setFiltroStatusPedido = (status: 'TODOS' | StatusPedido) => {
    setFiltroStatusPedidoBruto(status);
    setPaginaPedidos(0);
  };
  const setFiltroStatusTransacao = (status: 'TODOS' | StatusTransacao) => {
    setFiltroStatusTransacaoBruto(status);
    setPaginaTransacoes(0);
  };

  // A busca só vai ao servidor 300 ms depois da última tecla
  useEffect(() => {
    const termo = buscaPedidoId.trim();
    if (termo === buscaPedidoAplicada) return;
    const timer = setTimeout(() => {
      setBuscaPedidoAplicada(termo);
      setPaginaPedidos(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [buscaPedidoId, buscaPedidoAplicada]);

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

  // Antes o painel baixava todos os pedidos a cada 4 s e calculava as métricas no navegador.
  // Agora: só a página visível da aba ativa, os 6 últimos para o dashboard e o resumo agregado no banco.
  const statusPedidoFiltro = filtroStatusPedido === 'TODOS' ? undefined : filtroStatusPedido;
  const { data: paginaPedidosAdmin, refetch: recarregarPaginaPedidos } = useServerQuery(
    `admin:pedidos:${statusPedidoFiltro ?? ''}:${buscaPedidoAplicada}:${paginaPedidos}`,
    () =>
      adminApi.listarPedidos({
        page: paginaPedidos,
        size: TAMANHO_PAGINA_ADMIN,
        status: statusPedidoFiltro,
        busca: buscaPedidoAplicada,
      }),
    { enabled: ehAdmin && aba === 'pedidos', refetchIntervalMs: 4000 }
  );

  const { data: ultimosPedidosAdmin, refetch: recarregarUltimosPedidos } = useServerQuery(
    'admin:pedidos:ultimos',
    () => adminApi.listarPedidos({ page: 0, size: 6 }),
    { enabled: ehAdmin && aba === 'dashboard', refetchIntervalMs: 4000 }
  );

  const { data: resumoPedidos, refetch: recarregarResumo } = useServerQuery(
    'admin:pedidos:resumo',
    () => adminApi.resumoPedidos(),
    { enabled: ehAdmin, refetchIntervalMs: 4000 }
  );

  const recarregarPedidos = async () => {
    await Promise.all([recarregarPaginaPedidos(), recarregarUltimosPedidos(), recarregarResumo()]);
  };

  const statusTransacaoFiltro = filtroStatusTransacao === 'TODOS' ? undefined : filtroStatusTransacao;
  const { data: paginaTransacoesAdmin, refetch: recarregarTransacoes } = useServerQuery(
    `admin:transacoes:${statusTransacaoFiltro ?? ''}:${paginaTransacoes}`,
    () =>
      adminApi.listarTransacoes({
        page: paginaTransacoes,
        size: TAMANHO_PAGINA_ADMIN,
        status: statusTransacaoFiltro,
      }),
    { enabled: ehAdmin && aba === 'pagamentos', refetchIntervalMs: 4000 }
  );

  // Polling curto: o estado do circuito muda sozinho (OPEN -> HALF_OPEN -> CLOSED)
  const { data: mockStatus, refetch: recarregarMock } = useServerQuery(
    'admin:gateway-mock',
    () => adminApi.consultarGatewayMock(),
    { enabled: ehAdmin, refetchIntervalMs: 3000 }
  );

  const { data: veiculosFrota } = useServerQuery(
    'admin:veiculos',
    () => adminApi.listarVeiculos().catch(() => []),
    { enabled: ehAdmin, refetchIntervalMs: 4000 }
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
  const listaPedidos = paginaPedidosAdmin?.content ?? [];
  const ultimosPedidos = ultimosPedidosAdmin?.content ?? [];
  const listaTransacoes = paginaTransacoesAdmin?.content ?? [];

  const paginacaoPedidos: Paginacao = {
    pagina: paginaPedidos,
    totalPaginas: paginaPedidosAdmin?.page.totalPages ?? 0,
    totalElementos: paginaPedidosAdmin?.page.totalElements ?? 0,
    irPara: setPaginaPedidos,
  };
  const paginacaoTransacoes: Paginacao = {
    pagina: paginaTransacoes,
    totalPaginas: paginaTransacoesAdmin?.page.totalPages ?? 0,
    totalElementos: paginaTransacoesAdmin?.page.totalElements ?? 0,
    irPara: setPaginaTransacoes,
  };
  const modoGateway = mockStatus?.modo ?? null;
  const circuitoGateway = mockStatus?.circuito ?? null;
  const veiculos = veiculosFrota ?? [];

  // Métricas do Dashboard de Vendas: totais vêm do resumo calculado no banco (todos os pedidos)
  const metricas = useMemo(() => {
    const porStatus: Record<StatusPedido, number> = {
      PENDENTE: resumoPedidos?.porStatus.PENDENTE ?? 0,
      PAGO: resumoPedidos?.porStatus.PAGO ?? 0,
      ENVIADO: resumoPedidos?.porStatus.ENVIADO ?? 0,
      ENTREGUE: resumoPedidos?.porStatus.ENTREGUE ?? 0,
      CANCELADO: resumoPedidos?.porStatus.CANCELADO ?? 0,
    };
    const itensEstoqueBaixo = produtos.filter((p) => (estoqueMap[p.id] ?? 0) <= 5);

    return {
      receitaAprovada: Number(resumoPedidos?.receitaAprovada ?? 0),
      ticketMedio: Number(resumoPedidos?.ticketMedio ?? 0),
      totalPedidos: resumoPedidos?.totalPedidos ?? 0,
      qtdAprovados: resumoPedidos?.qtdAprovados ?? 0,
      porStatus,
      itensEstoqueBaixo,
    };
  }, [resumoPedidos, produtos, estoqueMap]);

  const produtosFiltrados = useMemo(() => {
    const termo = buscaItemAdmin.trim().toLowerCase();
    return produtos.filter((p) => {
      if (filtroCatAdmin && p.categoriaId !== filtroCatAdmin) return false;
      if (!termo) return true;
      return p.nome.toLowerCase().includes(termo) || p.sku.toLowerCase().includes(termo);
    });
  }, [produtos, buscaItemAdmin, filtroCatAdmin]);

  // Status e busca já são aplicados no backend: a página recebida é o resultado filtrado
  const pedidosFiltrados = listaPedidos;
  const transacoesFiltradas = listaTransacoes;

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

  const abrirNovoProduto = () => {
    limparFormProduto();
    setMostrarFormProduto(true);
    mudarAba('itens');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const fecharFormProduto = () => {
    limparFormProduto();
    setMostrarFormProduto(false);
  };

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
    setMostrarFormProduto(true);
    mudarAba('itens');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      fecharFormProduto();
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
        fecharFormProduto();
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

  const despacharPedido = async (pedidoId: string) => {
    try {
      await adminApi.registrarEnvio(
        pedidoId,
        rastreioPorPedido[pedidoId]?.trim() || 'BR123456789'
      );
      await recarregarPedidos();
      mostrarAviso('ok', `Pedido #${pedidoId.slice(0, 8)} despachado!`);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao despachar pedido');
    }
  };

  const confirmarEntregaPedido = async (pedidoId: string) => {
    try {
      await adminApi.registrarEntrega(pedidoId);
      await recarregarPedidos();
      mostrarAviso('ok', `Entrega do pedido #${pedidoId.slice(0, 8)} confirmada!`);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao confirmar entrega');
    }
  };

  const configurarModoGateway = async (modo: ModoGateway) => {
    try {
      await adminApi.configurarGatewayMock(modo);
      await recarregarMock();
      mostrarAviso(modo === 'APROVAR' ? 'ok' : 'erro', `Gateway simulado no modo ${modo}.`);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao alterar gateway mock');
    }
  };

  const importarCsv = async (arquivo: File) => {
    setImportandoCsv(true);
    setResultadoImportacao(null);
    try {
      const resultado = await adminApi.importarProdutos(arquivo);
      setResultadoImportacao(resultado);
      await recarregarCatalogo();
      mostrarAviso(
        resultado.erros.length === 0 ? 'ok' : 'erro',
        `${resultado.criados} de ${resultado.total} produtos importados` +
          (resultado.erros.length > 0 ? ` (${resultado.erros.length} com erro)` : '.')
      );
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao importar CSV');
    } finally {
      setImportandoCsv(false);
    }
  };

  return {
    usuario,
    ehAdmin,
    encerrarSessao,
    aba,
    mudarAba,
    produtos,
    categorias,
    estoqueMap,
    categoriasMap,
    listaPedidos,
    ultimosPedidos,
    paginacaoPedidos,
    listaTransacoes,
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
  };
}
