"""
Simulador de veículos de entrega (IoT) do DistriCommerce.

Cada caminhão é um cliente MQTT independente que:
  - publica "ONLINE" (retained) em .../status ao conectar e deixa "OFFLINE" como Last Will
    (o broker publica sozinho se o caminhão cair sem se despedir);
  - assina .../despacho (QoS 1) e, a cada pedido recebido, sai da Unifor até um ponto
    aleatório em Fortaleza, publicando a telemetria (QoS 0) a cada INTERVALO segundos;
  - ao chegar, publica {"tipo": "ENTREGUE"} em .../eventos (QoS 1).

Variáveis de ambiente: MQTT_HOST, MQTT_PORT, VEICULOS, DURACAO_ENTREGA_S, INTERVALO_TELEMETRIA_S.
"""
import json
import os
import queue
import random
import threading
import time
from datetime import datetime, timezone

import paho.mqtt.client as mqtt

HOST = os.getenv("MQTT_HOST", "localhost")
PORTA = int(os.getenv("MQTT_PORT", "1883"))
VEICULOS = [v.strip() for v in os.getenv("VEICULOS", "caminhao-01,caminhao-02,caminhao-03").split(",") if v.strip()]
DURACAO = float(os.getenv("DURACAO_ENTREGA_S", "60"))
INTERVALO = float(os.getenv("INTERVALO_TELEMETRIA_S", "2"))

PREFIXO = "districommerce/veiculos"
BASE = (-3.7689, -38.4783)  # Unifor, ponto de partida de todas as entregas


def agora():
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def log(veiculo, texto):
    print(f"[{datetime.now():%H:%M:%S}] {veiculo}: {texto}", flush=True)


class Caminhao:
    def __init__(self, veiculo_id):
        self.id = veiculo_id
        self.pedidos = queue.Queue()  # despachos recebidos, atendidos um por vez
        # clean_session=False + client_id fixo: o broker guarda os despachos QoS 1 enquanto o caminhão está fora
        self.mqtt = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"simulador-{veiculo_id}", clean_session=False)
        self.mqtt.will_set(self.topico("status"), "OFFLINE", qos=1, retain=True)
        self.mqtt.on_connect = self.ao_conectar
        self.mqtt.on_message = self.ao_receber_despacho

    def topico(self, nome):
        return f"{PREFIXO}/{self.id}/{nome}"

    def ao_conectar(self, cliente, _userdata, _flags, codigo, _props):
        if codigo.is_failure:
            log(self.id, f"conexão recusada: {codigo}")
            return
        cliente.subscribe(self.topico("despacho"), qos=1)
        cliente.publish(self.topico("status"), "ONLINE", qos=1, retain=True)
        log(self.id, "ONLINE, aguardando despachos")

    def ao_receber_despacho(self, _cliente, _userdata, msg):
        try:
            despacho = json.loads(msg.payload)
            self.pedidos.put(despacho["pedido_id"])
            log(self.id, f"despacho recebido para o pedido {despacho['pedido_id']}")
        except (ValueError, KeyError):
            log(self.id, f"despacho inválido ignorado: {msg.payload!r}")

    def entregar(self, pedido_id):
        destino = (BASE[0] + random.uniform(-0.05, 0.05), BASE[1] + random.uniform(-0.05, 0.05))
        passos = max(1, int(DURACAO / INTERVALO))
        temperatura = random.uniform(4.0, 6.0)  # baú refrigerado
        log(self.id, f"saindo para entregar o pedido {pedido_id}")

        for i in range(passos + 1):
            fracao = i / passos
            ruido = 0 if i in (0, passos) else 0.0008  # caminho não é uma reta perfeita
            lat = BASE[0] + (destino[0] - BASE[0]) * fracao + random.uniform(-ruido, ruido)
            lon = BASE[1] + (destino[1] - BASE[1]) * fracao + random.uniform(-ruido, ruido)
            temperatura = min(9.0, max(2.0, temperatura + random.uniform(-0.3, 0.3)))
            leitura = {"pedido_id": pedido_id, "lat": round(lat, 6), "lon": round(lon, 6),
                       "temperatura": round(temperatura, 1), "ts": agora()}
            self.mqtt.publish(self.topico("telemetria"), json.dumps(leitura), qos=0)
            if i < passos:
                time.sleep(INTERVALO)

        evento = {"pedido_id": pedido_id, "tipo": "ENTREGUE", "ts": agora()}
        self.mqtt.publish(self.topico("eventos"), json.dumps(evento), qos=1).wait_for_publish(timeout=10)
        log(self.id, f"pedido {pedido_id} ENTREGUE")

    def rodar(self):
        while True:
            try:
                self.mqtt.connect(HOST, PORTA, keepalive=10)
                break
            except OSError as erro:
                log(self.id, f"broker {HOST}:{PORTA} indisponível ({erro}); tentando de novo em 3s")
                time.sleep(3)
        self.mqtt.loop_start()  # thread de rede do paho: reconecta sozinha se o broker cair
        while True:
            self.entregar(self.pedidos.get())


if __name__ == "__main__":
    print(f"Simulador IoT: {len(VEICULOS)} veículos, broker {HOST}:{PORTA}, entrega de {DURACAO:.0f}s", flush=True)
    for veiculo in VEICULOS:
        threading.Thread(target=Caminhao(veiculo).rodar, daemon=True).start()
    while True:
        time.sleep(3600)
