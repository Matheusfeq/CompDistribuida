import React, { useEffect, useState } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import { useCart } from '../../../shared/state/cart';
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import { Button, Card, Input } from '../../../shared/ui/primitives';
import { accountApi } from '../api/accountApi';

interface AccountPageProps {
  modoInicial?: 'login' | 'cadastro';
  onAutenticado: (destino: 'catalogo' | 'carrinho') => void;
  onSessaoEncerrada: () => void;
}

const ENDERECO_INICIAL = {
  cep: '60811905',
  logradouro: 'Av. Washington Soares',
  numero: '1321',
  complemento: '',
  bairro: 'Edson Queiroz',
  cidade: 'Fortaleza',
  uf: 'CE',
};

export const AccountPage: React.FC<AccountPageProps> = ({
  modoInicial = 'login',
  onAutenticado,
  onSessaoEncerrada,
}) => {
  const { usuario, autenticado, enderecoAtivo, definirEnderecoAtivo, iniciarSessao, encerrarSessao } =
    useSession();
  const { totalUnidades } = useCart();
  const { mostrarAviso } = useToast();

  const [modoCadastro, setModoCadastro] = useState(modoInicial === 'cadastro');
  const [nomeAuth, setNomeAuth] = useState('');
  const [emailAuth, setEmailAuth] = useState('');
  const [senhaAuth, setSenhaAuth] = useState('');
  const [submetendoAuth, setSubmetendoAuth] = useState(false);

  const [novoEnd, setNovoEnd] = useState(ENDERECO_INICIAL);
  const [salvandoEnd, setSalvandoEnd] = useState(false);

  useEffect(() => {
    setModoCadastro(modoInicial === 'cadastro');
  }, [modoInicial]);

  const { data: enderecos, refetch: recarregarEnderecos } = useServerQuery(
    'account:enderecos',
    () => sharedQueries.listarEnderecosUsuario(),
    { enabled: autenticado }
  );

  const autenticarDireto = async (email: string, senha: string) => {
    setSubmetendoAuth(true);
    try {
      const res = await accountApi.login(email, senha);
      await iniciarSessao(res.token);
      onAutenticado(totalUnidades > 0 ? 'carrinho' : 'catalogo');
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível autenticar');
    } finally {
      setSubmetendoAuth(false);
    }
  };

  const submeterAutenticacao = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmetendoAuth(true);
    try {
      if (modoCadastro) {
        await accountApi.cadastrar(nomeAuth, emailAuth, senhaAuth);
      }
      const res = await accountApi.login(emailAuth, senhaAuth);
      await iniciarSessao(res.token);
      onAutenticado(totalUnidades > 0 ? 'carrinho' : 'catalogo');
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível autenticar');
    } finally {
      setSubmetendoAuth(false);
    }
  };

  const salvarNovoEndereco = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvandoEnd(true);
    try {
      const criado = await accountApi.criarEndereco(novoEnd);
      definirEnderecoAtivo(criado);
      await recarregarEnderecos();
      mostrarAviso('ok', 'Endereço adicionado à sua conta.');
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao salvar endereço');
    } finally {
      setSalvandoEnd(false);
    }
  };

  const excluirEndereco = async (id: string) => {
    try {
      await accountApi.removerEndereco(id);
      const restantes = (enderecos ?? []).filter((x) => x.id !== id);
      if (enderecoAtivo?.id === id) {
        definirEnderecoAtivo(restantes[0] ?? null);
      }
      await recarregarEnderecos();
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao remover endereço');
    }
  };

  if (!autenticado || !usuario) {
    return (
      <div className="max-w-4xl mx-auto">
        <Card className="max-w-md mx-auto space-y-5 p-7">
          <h2 className="text-xl font-bold text-brand-black">
            {modoCadastro ? 'Criar nova conta' : 'Acesse sua conta'}
          </h2>

          <form onSubmit={submeterAutenticacao} className="space-y-4">
            {modoCadastro && (
              <Input
                label="Nome completo"
                required
                value={nomeAuth}
                onChange={(e) => setNomeAuth(e.target.value)}
              />
            )}
            <Input
              label="E-mail"
              type="email"
              required
              value={emailAuth}
              onChange={(e) => setEmailAuth(e.target.value)}
            />
            <Input
              label="Senha"
              type="password"
              required
              value={senhaAuth}
              onChange={(e) => setSenhaAuth(e.target.value)}
            />
            <div className="space-y-2 pt-1">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={submetendoAuth}
              >
                {submetendoAuth ? 'Aguarde…' : modoCadastro ? 'Criar conta' : 'Entrar'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => setModoCadastro(!modoCadastro)}
              >
                {modoCadastro ? 'Já tenho uma conta' : 'Criar conta'}
              </Button>
            </div>
          </form>

          <div className="pt-4 border-t border-border-subtle space-y-2">
            <p className="text-[11px] font-medium text-ink-muted text-center">
              Acesso rápido para demonstração
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button
                type="button"
                variant="accent"
                size="sm"
                disabled={submetendoAuth}
                onClick={() => void autenticarDireto('cliente@districommerce.com', 'cliente12345')}
              >
                Entrar como Cliente
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submetendoAuth}
                onClick={() => void autenticarDireto('admin@districommerce.com', 'admin12345')}
              >
                Entrar como Admin
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const listaEnderecos = enderecos ?? [];

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">{usuario.nome}</h3>
            <p className="text-xs text-ink-muted">{usuario.email}</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              encerrarSessao();
              onSessaoEncerrada();
            }}
          >
            Sair
          </Button>
        </div>

        <div className="pt-3 border-t border-border-subtle space-y-2.5">
          <h4 className="text-sm font-semibold">Meus endereços</h4>
          {listaEnderecos.length === 0 ? (
            <p className="text-xs text-ink-muted">Nenhum endereço cadastrado ainda.</p>
          ) : (
            listaEnderecos.map((e) => {
              const ativo = enderecoAtivo?.id === e.id;
              return (
                <div
                  key={e.id}
                  className="p-3 rounded-md border border-border-subtle flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-brand-black">
                      {e.logradouro}, {e.numero}
                      {ativo && (
                        <span className="ml-2 text-[10px] font-bold text-brand-navy bg-brand-amber-soft px-1.5 py-0.5 rounded-sm">
                          Principal
                        </span>
                      )}
                    </p>
                    <p className="text-ink-muted">
                      {e.bairro} — {e.cidade}/{e.uf} • CEP {e.cep}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!ativo && (
                      <button
                        type="button"
                        onClick={() => definirEnderecoAtivo(e)}
                        className="text-brand-navy font-medium hover:underline cursor-pointer"
                      >
                        Usar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => excluirEndereco(e.id)}
                      className="text-ink-muted hover:text-danger-text cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h3 className="text-base font-bold">Adicionar endereço</h3>
        <form onSubmit={salvarNovoEndereco} className="grid grid-cols-2 gap-3">
          <Input
            label="CEP (somente números)"
            required
            pattern="\d{8}"
            value={novoEnd.cep}
            onChange={(e) => setNovoEnd({ ...novoEnd, cep: e.target.value })}
          />
          <Input
            label="UF"
            required
            maxLength={2}
            value={novoEnd.uf}
            onChange={(e) => setNovoEnd({ ...novoEnd, uf: e.target.value.toUpperCase() })}
          />
          <div className="col-span-2">
            <Input
              label="Rua / Avenida"
              required
              value={novoEnd.logradouro}
              onChange={(e) => setNovoEnd({ ...novoEnd, logradouro: e.target.value })}
            />
          </div>
          <Input
            label="Número"
            required
            value={novoEnd.numero}
            onChange={(e) => setNovoEnd({ ...novoEnd, numero: e.target.value })}
          />
          <Input
            label="Complemento"
            value={novoEnd.complemento}
            onChange={(e) => setNovoEnd({ ...novoEnd, complemento: e.target.value })}
          />
          <Input
            label="Bairro"
            required
            value={novoEnd.bairro}
            onChange={(e) => setNovoEnd({ ...novoEnd, bairro: e.target.value })}
          />
          <Input
            label="Cidade"
            required
            value={novoEnd.cidade}
            onChange={(e) => setNovoEnd({ ...novoEnd, cidade: e.target.value })}
          />
          <div className="col-span-2 pt-1">
            <Button type="submit" variant="primary" className="w-full" disabled={salvandoEnd}>
              {salvandoEnd ? 'Salvando…' : 'Salvar endereço'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default AccountPage;
