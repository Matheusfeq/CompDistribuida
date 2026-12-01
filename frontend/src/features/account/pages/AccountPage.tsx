import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Input, Select } from '../../../shared/ui/primitives';
import { ConfirmarEmail } from '../components/ConfirmarEmail';
import { EsqueciSenha } from '../components/EsqueciSenha';
import { PrivacidadeCard } from '../components/PrivacidadeCard';
import { RedefinirSenha } from '../components/RedefinirSenha';
import { useAccount } from '../hooks/useAccount';

type TelaExtra = 'confirmar' | 'redefinir' | 'esqueci' | null;

// Links dos e-mails abrem /confirmar-email?token=… e /redefinir-senha?token=…
function telaDoLink(): TelaExtra {
  if (window.location.pathname.startsWith('/confirmar-email')) return 'confirmar';
  if (window.location.pathname.startsWith('/redefinir-senha')) return 'redefinir';
  return null;
}

type AccountPageProps = {
  modoInicial?: 'login' | 'cadastro';
  onAutenticado: (destino: 'catalogo' | 'carrinho' | 'admin') => void;
  onSessaoEncerrada: () => void;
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
    encerrarSessao,
    modoCadastro,
    setModoCadastro,
    nomeAuth,
    setNomeAuth,
    emailAuth,
    setEmailAuth,
    senhaAuth,
    setSenhaAuth,
    submetendoAuth,
    autenticarDireto,
    submeterAutenticacao,
    cadastroFornecedor,
    setCadastroFornecedor,
    confirmacaoPendente,
    reenviarConfirmacao,
    nomePerfil,
    setNomePerfil,
    emailPerfil,
    setEmailPerfil,
    novaSenhaPerfil,
    setNovaSenhaPerfil,
    senhaAtualPerfil,
    setSenhaAtualPerfil,
    salvandoPerfil,
    salvarPerfil,
    listaEnderecos,
    editandoEnderecoId,
    formEnd,
    setFormEnd,
    buscandoCep,
    salvandoEnd,
    buscarDadosCep,
    aoAlterarCep,
    iniciarEdicaoEndereco,
    cancelarEdicaoEndereco,
    salvarEndereco,
    excluirEndereco,
  } = useAccount({ modoInicial, onAutenticado });

  const [telaExtra, setTelaExtra] = useState<TelaExtra>(telaDoLink);
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '');

  // O token já está no estado: sai da barra de endereço e do histórico assim que a tela abre
  useEffect(() => {
    if (telaDoLink()) window.history.replaceState(null, '', '/conta');
  }, []);

  const irParaLogin = () => {
    // tira o token da barra de endereço e do histórico
    window.history.replaceState(null, '', '/conta');
    setTelaExtra(null);
    setModoCadastro(false);
  };

  if (telaExtra === 'confirmar') {
    return <ConfirmarEmail token={token} onIrParaLogin={irParaLogin} />;
  }
  if (telaExtra === 'redefinir') {
    return <RedefinirSenha token={token} onIrParaLogin={irParaLogin} />;
  }

  if (!autenticado || !usuario) {
    if (telaExtra === 'esqueci') {
      return <EsqueciSenha emailInicial={emailAuth} onVoltar={() => setTelaExtra(null)} />;
    }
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
            {modoCadastro && (
              <Select
                label="Tipo de conta"
                value={cadastroFornecedor ? 'FORNECEDOR' : 'CLIENTE'}
                onChange={(e) => setCadastroFornecedor(e.target.value === 'FORNECEDOR')}
              >
                <option value="CLIENTE">Cliente</option>
                <option value="FORNECEDOR">Fornecedor</option>
              </Select>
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
            {modoCadastro ? (
              <p className="text-[11px] text-ink-muted">
                Guardamos seu nome, e-mail e senha (apenas como hash) para o acesso à conta. Depois do
                cadastro, confirme o e-mail pelo link que enviaremos.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setTelaExtra('esqueci')}
                className="text-xs font-medium text-brand-navy hover:underline cursor-pointer"
              >
                Esqueci minha senha
              </button>
            )}
            {confirmacaoPendente && !modoCadastro && (
              <div className="rounded-md bg-brand-amber-soft border border-brand-amber/40 p-3 space-y-2">
                <p className="text-xs text-brand-navy">
                  Sua conta aguarda a confirmação do e-mail. Não recebeu o link?
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  disabled={!emailAuth}
                  onClick={() => void reenviarConfirmacao()}
                >
                  Reenviar e-mail de confirmação
                </Button>
              </div>
            )}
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
              <Input
                label="Senha atual"
                type="password"
                placeholder="Obrigatória para alterar e-mail ou senha"
                required={emailPerfil.trim().toLowerCase() !== usuario.email || novaSenhaPerfil.trim() !== ''}
                value={senhaAtualPerfil}
                onChange={(e) => setSenhaAtualPerfil(e.target.value)}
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

          <PrivacidadeCard
            onContaExcluida={() => {
              encerrarSessao();
              onSessaoEncerrada();
            }}
          />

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
