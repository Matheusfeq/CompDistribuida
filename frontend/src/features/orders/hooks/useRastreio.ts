import { useEffect, useState } from 'react';
import { useServerQuery } from '../../../shared/api/useQuery';
import { ordersApi } from '../api/ordersApi';

/**
 * Rastreio de uma entrega feita por veículo IoT. Enquanto o caminhão está em rota,
 * consulta a cada 3s (a telemetria chega pelo MQTT a cada 2s); depois de entregue, para.
 */
export function useRastreio(pedidoId: string) {
  const [entregue, setEntregue] = useState(false);
  const { data, error, loading } = useServerQuery(
    `orders:rastreio:${pedidoId}`,
    () => ordersApi.rastrearEntrega(pedidoId),
    { refetchIntervalMs: entregue ? false : 3000 }
  );

  useEffect(() => {
    if (data?.entrega.status === 'ENTREGUE') setEntregue(true);
  }, [data]);

  return {
    rastreio: data,
    // 404 logo após o despacho: a Logística ainda não recebeu o PedidoEnviado
    aguardandoVeiculo: !data && !!error,
    carregando: loading && !data,
  };
}
