import React from 'react';
import { Leitura } from '../../../shared/model/logistics';
import { Badge } from '../../../shared/ui/primitives';
import { useRastreio } from '../hooks/useRastreio';

const LARGURA = 320;
const ALTURA = 170;
const MARGEM = 14;

/** Desenha o trajeto (lat/lon) dentro de um retângulo, mantendo a proporção. */
function MiniMapa({ trajeto }: { trajeto: Leitura[] }) {
  if (trajeto.length === 0) return null;
  const lats = trajeto.map((l) => l.latitude);
  const lons = trajeto.map((l) => l.longitude);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLon, maxLon] = [Math.min(...lons), Math.max(...lons)];
  const escala = Math.min(
    (LARGURA - 2 * MARGEM) / Math.max(maxLon - minLon, 1e-4),
    (ALTURA - 2 * MARGEM) / Math.max(maxLat - minLat, 1e-4)
  );
  const x = (lon: number) => MARGEM + (lon - minLon) * escala;
  const y = (lat: number) => ALTURA - MARGEM - (lat - minLat) * escala; // norte para cima

  const pontos = trajeto.map((l) => `${x(l.longitude)},${y(l.latitude)}`).join(' ');
  const inicio = trajeto[0];
  const atual = trajeto[trajeto.length - 1];

  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      className="w-full max-w-sm rounded-md border border-border-subtle bg-bg-muted"
      role="img"
      aria-label="Trajeto do veículo"
    >
      <polyline
        points={pontos}
        fill="none"
        stroke="var(--color-brand-navy)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(inicio.longitude)} cy={y(inicio.latitude)} r="5" fill="var(--color-ink-muted)" />
      <circle
        cx={x(atual.longitude)}
        cy={y(atual.latitude)}
        r="7"
        fill="var(--color-brand-amber)"
        stroke="var(--color-brand-black)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export const RastreioEntrega: React.FC<{ pedidoId: string }> = ({ pedidoId }) => {
  const { rastreio, aguardandoVeiculo, carregando } = useRastreio(pedidoId);

  if (carregando) {
    return <p className="text-xs text-ink-muted">Consultando a posição do veículo…</p>;
  }
  if (aguardandoVeiculo || !rastreio) {
    return (
      <p className="text-xs text-ink-muted">
        Aguardando um veículo assumir a entrega. A posição aparece em instantes.
      </p>
    );
  }

  const { entrega, trajeto } = rastreio;
  const entregue = entrega.status === 'ENTREGUE';
  const temPosicao = entrega.ultimaLatitude != null && entrega.ultimaLongitude != null;

  return (
    <div className="flex flex-col sm:flex-row gap-4 text-xs">
      <MiniMapa trajeto={trajeto} />
      <div className="space-y-1.5 text-ink-secondary">
        <div className="flex items-center gap-2">
          <Badge variant={entregue ? 'success' : 'navy'}>
            {entregue ? 'Entregue' : 'Em rota'}
          </Badge>
          <span className="font-mono">{entrega.veiculoId}</span>
        </div>
        {temPosicao && (
          <p>
            Última posição: {entrega.ultimaLatitude?.toFixed(5)}, {entrega.ultimaLongitude?.toFixed(5)}{' '}
            <a
              className="text-brand-navy underline underline-offset-2"
              href={`https://www.openstreetmap.org/?mlat=${entrega.ultimaLatitude}&mlon=${entrega.ultimaLongitude}#map=15/${entrega.ultimaLatitude}/${entrega.ultimaLongitude}`}
              target="_blank"
              rel="noreferrer"
            >
              ver no mapa
            </a>
          </p>
        )}
        {entrega.ultimaTemperatura != null && (
          <p>Temperatura do baú: {entrega.ultimaTemperatura.toFixed(1)} °C</p>
        )}
        {entrega.ultimaLeituraEm && (
          <p className="text-ink-muted">
            Atualizado às {new Date(entrega.ultimaLeituraEm).toLocaleTimeString('pt-BR')} •{' '}
            {trajeto.length} leituras
          </p>
        )}
        {entregue && entrega.entregueEm && (
          <p className="font-semibold text-brand-black">
            Entregue às {new Date(entrega.entregueEm).toLocaleTimeString('pt-BR')}
          </p>
        )}
      </div>
    </div>
  );
};
