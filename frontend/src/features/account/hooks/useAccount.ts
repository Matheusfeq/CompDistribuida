import React, { useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api/httpClient';
import { sharedQueries } from '../../../shared/api/sharedQueries';
import { useServerQuery } from '../../../shared/api/useQuery';
import { Endereco } from '../../../shared/model/account';
import { useCart } from '../../../shared/state/cart';
import { useSession } from '../../../shared/state/session';
import { useToast } from '../../../shared/state/toast';
import { accountApi } from '../api/accountApi';

type UseAccountOptions = {
  modoInicial: 'login' | 'cadastro';
  onAutenticado: (destino: 'catalogo' | 'carrinho' | 'admin') => void;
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

export function useAccount({ modoInicial, onAutenticado }: UseAccountOptions) {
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
  const [cadastroFornecedor, setCadastroFornecedor] = useState(false);
  const [confirmacaoPendente, setConfirmacaoPendente] = useState(false);

  // Estado de edição do perfil
  const [nomePerfil, setNomePerfil] = useState('');
  const [emailPerfil, setEmailPerfil] = useState('');
  const [novaSenhaPerfil, setNovaSenhaPerfil] = useState('');
  const [senhaAtualPerfil, setSenhaAtualPerfil] = useState('');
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
      setSenhaAtualPerfil('');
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
    setConfirmacaoPendente(false);
    try {
      if (modoCadastro) {
        // Conta nova só entra depois de confirmar o e-mail: volta para o login em vez de autenticar
        const cadastrar = cadastroFornecedor ? accountApi.cadastrarFornecedor : accountApi.cadastrar;
        await cadastrar(nomeAuth, emailAuth, senhaAuth);
        setModoCadastro(false);
        setSenhaAuth('');
        setConfirmacaoPendente(true);
        mostrarAviso('ok', `Enviamos um link de confirmação para ${emailAuth}. Abra o e-mail para ativar a conta.`);
        return;
      }
      const res = await accountApi.login(emailAuth, senhaAuth);
      const perfil = await iniciarSessao(res.token);
      if (perfil?.papel === 'ADMIN') {
        onAutenticado('admin');
      } else {
        onAutenticado(totalUnidades > 0 ? 'carrinho' : 'catalogo');
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 403) {
        setConfirmacaoPendente(true);
      }
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível autenticar');
    } finally {
      setSubmetendoAuth(false);
    }
  };

  const reenviarConfirmacao = async () => {
    try {
      await accountApi.reenviarConfirmacao(emailAuth);
      mostrarAviso('ok', `Se a conta ${emailAuth} estiver pendente, um novo link foi enviado.`);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível reenviar o e-mail');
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
        senhaAtual: senhaAtualPerfil || null,
      });
      const trocouEmail = atualizado.email !== usuario?.email;
      atualizarUsuario(atualizado);
      setNovaSenhaPerfil('');
      setSenhaAtualPerfil('');
      mostrarAviso(
        'ok',
        trocouEmail
          ? `Dados atualizados. Confirme o novo e-mail pelo link enviado para ${atualizado.email} antes do próximo login.`
          : 'Dados da sua conta atualizados com sucesso.'
      );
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

  return {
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
    listaEnderecos: enderecos ?? [],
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
  };
}
