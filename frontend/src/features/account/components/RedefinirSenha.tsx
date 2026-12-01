import React, { useState } from 'react';
import { Button, Card, Input } from '../../../shared/ui/primitives';
import { useToast } from '../../../shared/state/toast';
import { accountApi } from '../api/accountApi';

type RedefinirSenhaProps = {
  token: string;
  onIrParaLogin: () => void;
};

export const RedefinirSenha: React.FC<RedefinirSenhaProps> = ({ token, onIrParaLogin }) => {
  const { mostrarAviso } = useToast();
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (novaSenha !== confirmacao) {
      mostrarAviso('erro', 'As senhas digitadas não são iguais.');
      return;
    }
    setEnviando(true);
    try {
      await accountApi.redefinirSenha(token, novaSenha);
      mostrarAviso('ok', 'Senha redefinida. Entre com a nova senha.');
      onIrParaLogin();
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível redefinir a senha');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <Card className="max-w-md mx-auto space-y-5 p-7">
        <div>
          <h2 className="text-xl font-bold text-brand-black">Criar nova senha</h2>
          <p className="text-xs text-ink-muted">O link vale por tempo limitado e uma única vez.</p>
        </div>
        <form onSubmit={enviar} className="space-y-4">
          <Input
            label="Nova senha"
            type="password"
            required
            minLength={8}
            maxLength={72}
            value={novaSenha}
            onChange={(e) => setNovaSenha(e.target.value)}
          />
          <Input
            label="Repita a nova senha"
            type="password"
            required
            minLength={8}
            maxLength={72}
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
          />
          <div className="space-y-2 pt-1">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={enviando || !token}
            >
              {enviando ? 'Aguarde…' : 'Salvar nova senha'}
            </Button>
            <Button type="button" variant="secondary" className="w-full" onClick={onIrParaLogin}>
              Voltar para o login
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
