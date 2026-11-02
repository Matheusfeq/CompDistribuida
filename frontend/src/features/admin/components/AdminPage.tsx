import React, { useMemo, useState } from 'react';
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
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import {
  Badge,
  Button,
  Card,
  Input,
  ProductImage,
  Select,
  statusPedidoInfo,
} from '../../../shared/ui/primitives';
import { adminApi } from '../api/adminApi';

export const AdminPage: React.FC = () => {
  const { usuario } = useSession();
  const { mostrarAviso } = useToast();
  const ehAdmin = usuario?.papel === 'ADMIN';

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
  const [rastreioPorPedido, setRastreioPorPedido] = useState<Record<string, string>>({});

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
    { enabled: ehAdmin, refetchIntervalMs: 3000 }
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

  if (!ehAdmin) {
    return (
      <Card className="max-w-md mx-auto py-10 text-center text-sm text-ink-secondary">
        Acesso restrito a administradores.
      </Card>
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
    try {
      const precos: ItemPreco[] = [{ tipo: TIPO_VAREJO, preco: Number(precoVarejoForm) }];
      let qtAtacado: number | null = null;
      if (temAtacadoForm) {
        qtAtacado = Number(qtAtacadoForm);
        precos.push({ tipo: TIPO_ATACADO, preco: Number(precoAtacadoForm) });
      }
      const payload = {
        sku: skuForm,
        nome: nomeProdForm,
        descricao: descProdForm,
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
      mostrarAviso('ok', 'Produto e catálogo de preços salvos com sucesso.');
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao salvar produto');
    }
  };

  const aprovarMock = mockStatus?.aprovar ?? true;
  const produtos = dadosCatalogo?.produtos ?? [];
  const categorias = dadosCatalogo?.categorias ?? [];
  const listaPedidos = pedidosAdmin ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-5">
        <Card className="space-y-4">
          <h3 className="text-base font-bold">
            {editandoProdutoId ? 'Editar produto e preços' : 'Novo produto no catálogo'}
          </h3>
          <form onSubmit={salvarProduto} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="SKU interno"
                required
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
              label="Título do produto"
              required
              value={nomeProdForm}
              onChange={(e) => setNomeProdForm(e.target.value)}
            />
            <Input
              label="URL da imagem (salva no banco)"
              type="url"
              placeholder="https://..."
              value={imagemUrlForm}
              onChange={(e) => setImagemUrlForm(e.target.value)}
            />
            <Input
              label="Descrição curta"
              value={descProdForm}
              onChange={(e) => setDescProdForm(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Preço unitário varejo (R$)"
                type="number"
                step="0.01"
                min="0"
                required
                value={precoVarejoForm}
                onChange={(e) => setPrecoVarejoForm(e.target.value)}
              />
              <Input
                label="Estoque disponível"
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
                Oferecer preço de atacado por quantidade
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
                    label="Preço unitário atacado (R$)"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={precoAtacadoForm}
                    onChange={(e) => setPrecoAtacadoForm(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button type="submit" variant="primary">
                {editandoProdutoId ? 'Salvar alterações' : 'Publicar produto'}
              </Button>
              {editandoProdutoId && (
                <Button type="button" variant="secondary" onClick={limparFormProduto}>
                  Cancelar
                </Button>
              )}
            </div>
          </form>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-bold">Simulador de pagamentos</h3>
          <div className="flex items-center justify-between gap-2">
            <Badge variant={aprovarMock ? 'success' : 'danger'}>
              {aprovarMock ? 'Aprovando pagamentos' : 'Recusando pagamentos'}
            </Badge>
            <Button
              variant={aprovarMock ? 'danger' : 'secondary'}
              size="sm"
              onClick={async () => {
                await adminApi.configurarGatewayMock(!aprovarMock);
                await recarregarMock();
              }}
            >
              {aprovarMock ? 'Simular recusa' : 'Voltar a aprovar'}
            </Button>
          </div>
        </Card>
      </div>

      <div className="lg:col-span-7 space-y-5">
        <Card className="space-y-3">
          <h3 className="text-base font-bold">Catálogo e estoque</h3>
          <div className="divide-y divide-border-subtle">
            {produtos.map((p) => (
              <div
                key={p.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <ProductImage
                    src={p.imagemUrl}
                    alt={p.nome}
                    className="w-11 h-11 rounded-md border border-border-subtle shrink-0"
                  />
                  <div>
                    <span className="font-semibold text-brand-black">{p.nome}</span>{' '}
                    <span className="text-ink-muted">({p.sku})</span>
                    <p className="text-ink-secondary">
                      Varejo: {formatarMoeda(obterPrecoPorTipo(p, TIPO_VAREJO) ?? 0)}
                      {p.qtAtacado != null && (
                        <span className="text-brand-navy font-semibold">
                          {' '}
                          • Atacado (≥ {p.qtAtacado}):{' '}
                          {formatarMoeda(obterPrecoPorTipo(p, TIPO_ATACADO) ?? 0)}
                        </span>
                      )}{' '}
                      • Estoque: <strong>{estoqueMap[p.id] ?? 0}</strong>
                    </p>
                  </div>
                </div>
                <Button variant="secondary" size="sm" onClick={() => iniciarEdicaoProduto(p)}>
                  Editar
                </Button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-base font-bold">Vendas e expedição</h3>
          <div className="space-y-2.5">
            {listaPedidos.map((p) => {
              const st = statusPedidoInfo(p.status);
              return (
                <div
                  key={p.id}
                  className="p-3 rounded-md border border-border-subtle space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      Venda #{p.id.slice(0, 8)} • {formatarMoeda(p.valor)}
                    </span>
                    <Badge variant={st.variant}>{st.label}</Badge>
                  </div>

                  {p.status === 'PAGO' && (
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Código de rastreio"
                        value={rastreioPorPedido[p.id] || ''}
                        onChange={(e) =>
                          setRastreioPorPedido({
                            ...rastreioPorPedido,
                            [p.id]: e.target.value,
                          })
                        }
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          await adminApi.registrarEnvio(
                            p.id,
                            rastreioPorPedido[p.id] || 'BR123456789'
                          );
                          await recarregarPedidos();
                        }}
                      >
                        Despachar
                      </Button>
                    </div>
                  )}

                  {p.status === 'ENVIADO' && (
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={async () => {
                        await adminApi.registrarEntrega(p.id);
                        await recarregarPedidos();
                      }}
                    >
                      Confirmar entrega
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default AdminPage;
