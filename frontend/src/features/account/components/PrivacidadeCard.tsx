import React, { useState } from 'react';
import { Button, Card, Input } from '../../../shared/ui/primitives';
import { useToast } from '../../../shared/state/toast';
import { accountApi } from '../api/accountApi';

type PrivacidadeCardProps = {
  onContaExcluida: () => void;
};

/** Transparência, acesso e exclusão (anonimização) dos dados pessoais guardados pelo serviço de Usuários. */
export const PrivacidadeCard: React.FC<PrivacidadeCardProps> = ({ onContaExcluida }) => {
  const { mostrarAviso } = useToast();
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [senha, setSenha] = useState('');
  const [processando, setProcessando] = useState(false);

  const baixarDados = async () => {
    setProcessando(true);
    try {
      const dados = await accountApi.exportarDados();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' })
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'meus-dados-districommerce.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível baixar seus dados');
    } finally {
      setProcessando(false);
    }
  };

  const excluirConta = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessando(true);
    try {
      await accountApi.excluirConta(senha);
      mostrarAviso('ok', 'Conta excluída. Seus dados pessoais foram anonimizados.');
      onContaExcluida();
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível excluir a conta');
    } finally {
      setProcessando(false);
    }
  };

  return (
    <Card className="space-y-3.5">
      <div>
        <h3 className="text-base font-bold text-brand-black">Privacidade e seus dados</h3>
        <p className="text-xs text-ink-muted">Como o DistriCommerce usa os dados da sua conta.</p>
      </div>

      <ul className="text-xs text-ink-secondary space-y-1.5 list-disc pl-4">
        <li>
          Guardamos seu nome, e-mail, senha (apenas como hash, nunca o texto), tipo de conta, data de
          cadastro e os endereços de entrega que você cadastrar.
        </li>
        <li>Esses dados servem para o login, o cálculo do frete, a entrega e o acompanhamento dos pedidos.</li>
        <li>
          Seus pedidos guardam os itens, os valores e uma cópia do endereço de entrega usado na compra.
        </li>
        <li>
          Ao excluir a conta, nome e e-mail são anonimizados, a senha deixa de valer e os endereços são
          apagados. Os pedidos já feitos não são alterados.
        </li>
      </ul>

      <Button
        variant="secondary"
        className="w-full"
        disabled={processando}
        onClick={() => void baixarDados()}
      >
        Baixar meus dados (JSON)
      </Button>

      {confirmandoExclusao ? (
        <form onSubmit={excluirConta} className="space-y-2.5 pt-1">
          <Input
            label="Confirme com sua senha atual"
            type="password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button type="submit" variant="danger" className="flex-1" disabled={processando}>
              {processando ? 'Excluindo…' : 'Excluir definitivamente'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setConfirmandoExclusao(false);
                setSenha('');
              }}
            >
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="danger" className="w-full" onClick={() => setConfirmandoExclusao(true)}>
          Excluir minha conta
        </Button>
      )}
    </Card>
  );
};
