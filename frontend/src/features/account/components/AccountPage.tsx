import React, { useEffect, useState } from 'react';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import { Endereco } from '../../../shared/model/account';
import { useCart } from '../../../shared/state/cart';
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import { Badge, Button, Card, Input } from '../../../shared/ui/primitives';
import { accountApi } from '../api/accountApi';

type AccountPageProps = {
  modoInicial?: 'login' | 'cadastro';
  onAutenticado: (destino: 'catalogo' | 'carrinho' | 'admin') => void;
  onSessaoEncerrada: () => void;
};

const ENDERECO_VAZIO = {
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
};

export const AccountPage: React.FC<AccountPageProps> = ({
  modoInicial = 'login',
  onAutenticado,
  onSessaoEncerrada,
}) => {
  const {
    usuario,
    autenticado,
    enderecoAtivo,
    definirEnderecoAtivo,
    atualizarUsuario,
    iniciarSessao,
    encerrarSessao,
  } = useSession();
  const { totalUnidades } = useCart();
  const { mostrarAviso } = useToast();

  // Estado de login/cadastro
  const [modoCadastro, setModoCadastro] = useState(modoInicial === 'cadastro');
  const [nomeAuth, setNomeAuth] = useState('');
  const [emailAuth, setEmailAuth] = useState('');
  const [senhaAuth, setSenhaAuth] = useState('');
  const [submetendoAuth, setSubmetendoAuth] = useState(false);

  // Estado de edição do perfil
  const [nomePerfil, setNomePerfil] = useState('');
  const [emailPerfil, setEmailPerfil] = useState('');
  const [novaSenhaPerfil, setNovaSenhaPerfil] = useState('');
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);

  // Estado de criação/edição de endereço + busca de CEP
  const [editandoEnderecoId, setEditandoEnderecoId] = useState<string | null>(null);
  const [formEnd, setFormEnd] = useState(ENDERECO_VAZIO);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [ultimoCepConsultado, setUltimoCepConsultado] = useState('');
  const [salvandoEnd, setSalvandoEnd] = useState(false);

  useEffect(() => {
    setModoCadastro(modoInicial === 'cadastro');
  }, [modoInicial]);

  useEffect(() => {
    if (usuario) {
      setNomePerfil(usuario.nome);
      setEmailPerfil(usuario.email);
      setNovaSenhaPerfil('');
    }
  }, [usuario]);

  const { data: enderecos, refetch: recarregarEnderecos } = useServerQuery(
    'account:enderecos',
    () => sharedQueries.listarEnderecosUsuario(),
    { enabled: autenticado }
  );

  const autenticarDireto = async (email: string, senha: string) => {
    setSubmetendoAuth(true);
    try {
      const res = await accountApi.login(email, senha);
      const perfil = await iniciarSessao(res.token);
      if (perfil?.papel === 'ADMIN') {
        onAutenticado('admin');
      } else {
        onAutenticado(totalUnidades > 0 ? 'carrinho' : 'catalogo');
      }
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
      const perfil = await iniciarSessao(res.token);
      if (perfil?.papel === 'ADMIN') {
        onAutenticado('admin');
      } else {
        onAutenticado(totalUnidades > 0 ? 'carrinho' : 'catalogo');
      }
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível autenticar');
    } finally {
      setSubmetendoAuth(false);
    }
  };

  const salvarPerfil = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvandoPerfil(true);
    try {
      const atualizado = await accountApi.atualizarPerfil({
        nome: nomePerfil.trim(),
        email: emailPerfil.trim(),
        novaSenha: novaSenhaPerfil.trim() ? novaSenhaPerfil.trim() : null,
      });
      atualizarUsuario(atualizado);
      setNovaSenhaPerfil('');
      mostrarAviso('ok', 'Dados da sua conta atualizados com sucesso.');
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao atualizar perfil');
    } finally {
      setSalvandoPerfil(false);
    }
  };

  const buscarDadosCep = async (cepBruto: string, silencioso = false) => {
    const cepLimpo = cepBruto.replace(/\D/g, '');
    if (cepLimpo.length !== 8) {
      if (!silencioso) {
        mostrarAviso('erro', 'Digite os 8 números do CEP para buscar automaticamente.');
      }
      return;
    }

    setBuscandoCep(true);
    setUltimoCepConsultado(cepLimpo);
    try {
      const resultado = await accountApi.consultarCep(cepLimpo);
      if (!resultado) {
        mostrarAviso('erro', 'CEP não localizado. Preencha os campos manualmente.');
        return;
      }
      setFormEnd((atual) => ({
        ...atual,
        cep: resultado.cep,
        logradouro: resultado.logradouro || atual.logradouro,
        bairro: resultado.bairro || atual.bairro,
        cidade: resultado.cidade || atual.cidade,
        uf: resultado.uf || atual.uf,
      }));
      if (!silencioso) {
        mostrarAviso('ok', `Endereço preenchido para ${resultado.cidade}/${resultado.uf}.`);
      }
    } finally {
      setBuscandoCep(false);
    }
  };

  const aoAlterarCep = (valor: string) => {
    const cepLimpo = valor.replace(/\D/g, '').slice(0, 8);
    setFormEnd((atual) => ({ ...atual, cep: cepLimpo }));
    if (cepLimpo.length === 8 && cepLimpo !== ultimoCepConsultado) {
      void buscarDadosCep(cepLimpo, true);
    }
  };

  const iniciarEdicaoEndereco = (end: Endereco) => {
    setEditandoEnderecoId(end.id);
    setUltimoCepConsultado(end.cep);
    setFormEnd({
      cep: end.cep,
      logradouro: end.logradouro,
      numero: end.numero,
      complemento: end.complemento || '',
      bairro: end.bairro,
      cidade: end.cidade,
      uf: end.uf,
    });
  };

  const cancelarEdicaoEndereco = () => {
    setEditandoEnderecoId(null);
    setUltimoCepConsultado('');
    setFormEnd(ENDERECO_VAZIO);
  };

  const salvarEndereco = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvandoEnd(true);
    try {
      const payload = {
        cep: formEnd.cep.replace(/\D/g, ''),
        logradouro: formEnd.logradouro.trim(),
        numero: formEnd.numero.trim(),
        complemento: formEnd.complemento.trim() || null,
        bairro: formEnd.bairro.trim(),
        cidade: formEnd.cidade.trim(),
        uf: formEnd.uf.trim().toUpperCase(),
      };

      if (editandoEnderecoId) {
        const atualizado = await accountApi.atualizarEndereco(editandoEnderecoId, payload);
        if (enderecoAtivo?.id === atualizado.id) {
          definirEnderecoAtivo(atualizado);
        }
        mostrarAviso('ok', 'Endereço atualizado com sucesso.');
      } else {
        const criado = await accountApi.criarEndereco(payload);
        definirEnderecoAtivo(criado);
        mostrarAviso('ok', 'Novo endereço adicionado à sua conta.');
      }

      cancelarEdicaoEndereco();
      await recarregarEnderecos();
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
      if (editandoEnderecoId === id) {
        cancelarEdicaoEndereco();
      }
      await recarregarEnderecos();
      mostrarAviso('ok', 'Endereço removido.');
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Erro ao remover endereço');
    }
  };

  if (!autenticado || !usuario) {
    return (
      <div className="max-w-4xl mx-auto">
        <Card className="max-w-md mx-auto space-y-5 p-7">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-brand-navy text-brand-amber flex items-center justify-center shrink-0">
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-bold text-brand-black">
                {modoCadastro ? 'Criar nova conta' : 'Acesse sua conta'}
              </h2>
              <p className="text-xs text-ink-muted">
                Gerencie seus dados pessoais, endereços e acompanhe pedidos
              </p>
            </div>
          </div>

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
              minLength={8}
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
    <div className="max-w-5xl mx-auto space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4 bg-brand-navy text-white border-brand-navy">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-brand-amber text-brand-black font-bold text-lg flex items-center justify-center shrink-0">
            {usuario.nome.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white">{usuario.nome}</h2>
              <Badge variant="amber">{usuario.papel}</Badge>
            </div>
            <p className="text-xs text-white/75">{usuario.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              encerrarSessao();
              onSessaoEncerrada();
            }}
          >
            Encerrar sessão
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-6">
          <Card className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-brand-black">Dados da conta</h3>
              <p className="text-xs text-ink-muted">
                Altere seu nome, e-mail de acesso ou redefina sua senha.
              </p>
            </div>

            <form onSubmit={salvarPerfil} className="space-y-3.5">
              <Input
                label="Nome completo"
                required
                value={nomePerfil}
                onChange={(e) => setNomePerfil(e.target.value)}
              />
              <Input
                label="E-mail"
                type="email"
                required
                value={emailPerfil}
                onChange={(e) => setEmailPerfil(e.target.value)}
              />
              <Input
                label="Nova senha (opcional)"
                type="password"
                minLength={8}
                placeholder="Deixe em branco para manter a atual"
                value={novaSenhaPerfil}
                onChange={(e) => setNovaSenhaPerfil(e.target.value)}
              />
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={salvandoPerfil}
              >
                {salvandoPerfil ? 'Salvando alterações…' : 'Salvar dados da conta'}
              </Button>
            </form>
          </Card>

          <Card className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-brand-black">Meus endereços</h3>
                <p className="text-xs text-ink-muted">
                  Selecione o endereço principal para cálculo de frete e entrega.
                </p>
              </div>
              <Badge variant="neutral">{listaEnderecos.length}</Badge>
            </div>

            {listaEnderecos.length === 0 ? (
              <p className="text-xs text-ink-muted py-3">
                Nenhum endereço cadastrado ainda. Use o formulário ao lado para adicionar.
              </p>
            ) : (
              <div className="space-y-2.5">
                {listaEnderecos.map((e) => {
                  const ativo = enderecoAtivo?.id === e.id;
                  const sendoEditado = editandoEnderecoId === e.id;
                  return (
                    <div
                      key={e.id}
                      className={`p-3.5 rounded-md border transition-colors text-xs space-y-2 ${
                        sendoEditado
                          ? 'border-brand-amber bg-brand-amber-soft/50'
                          : ativo
                            ? 'border-brand-navy/40 bg-bg-muted/40'
                            : 'border-border-subtle'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-brand-black">
                            {e.logradouro}, {e.numero}
                            {e.complemento ? ` (${e.complemento})` : ''}
                          </p>
                          <p className="text-ink-muted">
                            {e.bairro} — {e.cidade}/{e.uf} • CEP {e.cep}
                          </p>
                        </div>
                        {ativo && <Badge variant="amber">Principal</Badge>}
                      </div>

                      <div className="flex items-center gap-3 pt-1 border-t border-border-subtle">
                        {!ativo && (
                          <button
                            type="button"
                            onClick={() => definirEnderecoAtivo(e)}
                            className="text-brand-navy font-semibold hover:underline cursor-pointer"
                          >
                            Definir como principal
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => iniciarEdicaoEndereco(e)}
                          className="text-brand-navy font-medium hover:underline cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void excluirEndereco(e.id)}
                          className="text-ink-muted hover:text-danger-text cursor-pointer ml-auto"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-brand-black">
                  {editandoEnderecoId ? 'Editar endereço cadastrado' : 'Adicionar novo endereço'}
                </h3>
                <p className="text-xs text-ink-muted">
                  Informe o CEP (8 dígitos) para preencher rua, bairro, cidade e estado automaticamente.
                </p>
              </div>
              {editandoEnderecoId && (
                <Button variant="secondary" size="sm" onClick={cancelarEdicaoEndereco}>
                  Novo endereço
                </Button>
              )}
            </div>

            <form onSubmit={salvarEndereco} className="grid grid-cols-1 sm:grid-cols-6 gap-3.5">
              <div className="sm:col-span-3">
                <Input
                  label="CEP (8 números)"
                  required
                  placeholder="Ex.: 60811905"
                  pattern="\d{8}"
                  maxLength={8}
                  value={formEnd.cep}
                  onChange={(e) => aoAlterarCep(e.target.value)}
                />
              </div>

              <div className="sm:col-span-3 flex items-end">
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={buscandoCep || formEnd.cep.replace(/\D/g, '').length !== 8}
                  onClick={() => void buscarDadosCep(formEnd.cep, false)}
                >
                  {buscandoCep ? 'Consultando CEP…' : 'Buscar endereço pelo CEP'}
                </Button>
              </div>

              <div className="sm:col-span-4">
                <Input
                  label="Rua / Logradouro"
                  required
                  placeholder="Preenchido pelo CEP ou digite aqui"
                  value={formEnd.logradouro}
                  onChange={(e) => setFormEnd({ ...formEnd, logradouro: e.target.value })}
                />
              </div>

              <div className="sm:col-span-2">
                <Input
                  label="Número"
                  required
                  placeholder="Ex.: 1321"
                  value={formEnd.numero}
                  onChange={(e) => setFormEnd({ ...formEnd, numero: e.target.value })}
                />
              </div>

              <div className="sm:col-span-3">
                <Input
                  label="Bairro"
                  required
                  value={formEnd.bairro}
                  onChange={(e) => setFormEnd({ ...formEnd, bairro: e.target.value })}
                />
              </div>

              <div className="sm:col-span-3">
                <Input
                  label="Complemento (opcional)"
                  placeholder="Apto, bloco, referência…"
                  value={formEnd.complemento}
                  onChange={(e) => setFormEnd({ ...formEnd, complemento: e.target.value })}
                />
              </div>

              <div className="sm:col-span-4">
                <Input
                  label="Cidade"
                  required
                  value={formEnd.cidade}
                  onChange={(e) => setFormEnd({ ...formEnd, cidade: e.target.value })}
                />
              </div>

              <div className="sm:col-span-2">
                <Input
                  label="Estado (UF)"
                  required
                  maxLength={2}
                  placeholder="CE"
                  value={formEnd.uf}
                  onChange={(e) => setFormEnd({ ...formEnd, uf: e.target.value.toUpperCase() })}
                />
              </div>

              <div className="sm:col-span-6 flex items-center gap-2 pt-2">
                <Button type="submit" variant="primary" className="flex-1" disabled={salvandoEnd}>
                  {salvandoEnd
                    ? 'Salvando…'
                    : editandoEnderecoId
                      ? 'Salvar alterações do endereço'
                      : 'Adicionar endereço à conta'}
                </Button>
                {editandoEnderecoId && (
                  <Button type="button" variant="secondary" onClick={cancelarEdicaoEndereco}>
                    Cancelar
                  </Button>
                )}
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AccountPage;
