import React, { useState } from 'react';
import { Button, Card, Input } from '../../../shared/ui/primitives';
import { useToast } from '../../../shared/state/toast';
import { accountApi } from '../api/accountApi';

type EsqueciSenhaProps = {
  emailInicial: string;
  onVoltar: () => void;
};

export const EsqueciSenha: React.FC<EsqueciSenhaProps> = ({ emailInicial, onVoltar }) => {
  const { mostrarAviso } = useToast();
  const [email, setEmail] = useState(emailInicial);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    try {
      await accountApi.recuperarSenha(email.trim());
      // Mesma mensagem com ou sem conta: não revela quais e-mails estão cadastrados
      mostrarAviso('ok', `Se existir uma conta para ${email.trim()}, enviamos um link para redefinir a senha.`);
      onVoltar();
    } catch (err: unknown) {
      mostrarAviso('erro', err instanceof Error ? err.message : 'Não foi possível enviar o e-mail');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <Card className="max-w-md mx-auto space-y-5 p-7">
        <div>
          <h2 className="text-xl font-bold text-brand-black">Esqueci minha senha</h2>
          <p className="text-xs text-ink-muted">
            Informe o e-mail da conta. Enviaremos um link para criar uma nova senha.
          </p>
        </div>
        <form onSubmit={enviar} className="space-y-4">
          <Input
            label="E-mail"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="space-y-2 pt-1">
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={enviando}>
              {enviando ? 'Aguarde…' : 'Enviar link'}
            </Button>
            <Button type="button" variant="secondary" className="w-full" onClick={onVoltar}>
              Voltar para o login
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
