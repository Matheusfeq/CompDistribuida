import React, { useState } from 'react';
import { Button, Card } from '../../../shared/ui/primitives';
import { useToast } from '../../../shared/state/toast';
import { accountApi } from '../api/accountApi';

type ConfirmarEmailProps = {
  token: string;
  onIrParaLogin: () => void;
};

/** Aberta pelo link do e-mail. Confirma só no clique: pré-visualizações de link não gastam o token. */
export const ConfirmarEmail: React.FC<ConfirmarEmailProps> = ({ token, onIrParaLogin }) => {
  const { mostrarAviso } = useToast();
  const [enviando, setEnviando] = useState(false);
  const [confirmado, setConfirmado] = useState(false);

  const confirmar = async () => {
    setEnviando(true);
    try {
      await accountApi.confirmarEmail(token);
      setConfirmado(true);
      mostrarAviso('ok', 'E-mail confirmado. Agora você já pode entrar.');
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível confirmar o e-mail');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <Card className="max-w-md mx-auto space-y-5 p-7">
        <div>
          <h2 className="text-xl font-bold text-brand-black">Confirmar e-mail</h2>
          <p className="text-xs text-ink-muted">
            {confirmado
              ? 'Sua conta está ativa.'
              : 'Clique abaixo para ativar sua conta. O link vale uma única vez.'}
          </p>
        </div>
        {confirmado ? (
          <Button variant="primary" size="lg" className="w-full" onClick={onIrParaLogin}>
            Ir para o login
          </Button>
        ) : (
          <div className="space-y-2">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={enviando || !token}
              onClick={() => void confirmar()}
            >
              {enviando ? 'Aguarde…' : 'Confirmar meu e-mail'}
            </Button>
            <Button variant="secondary" className="w-full" onClick={onIrParaLogin}>
              Voltar para o login
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
};
