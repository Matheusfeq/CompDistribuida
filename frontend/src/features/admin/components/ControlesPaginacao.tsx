import React from 'react';
import { Button } from '../../../shared/ui/primitives';
import { Paginacao } from '../model/adminTypes';

type ControlesPaginacaoProps = {
  paginacao: Paginacao;
  rotuloItens: string;
};

/** Navegação "Anterior / Próxima" das listas paginadas do painel admin. */
export const ControlesPaginacao: React.FC<ControlesPaginacaoProps> = ({ paginacao, rotuloItens }) => {
  const { pagina, totalPaginas, totalElementos, irPara } = paginacao;
  if (totalPaginas <= 1) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle text-xs">
      <span className="text-ink-muted">
        Página {pagina + 1} de {totalPaginas} • {totalElementos} {rotuloItens}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={pagina === 0} onClick={() => irPara(pagina - 1)}>
          ← Anterior
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={pagina + 1 >= totalPaginas}
          onClick={() => irPara(pagina + 1)}
        >
          Próxima →
        </Button>
      </div>
    </div>
  );
};
