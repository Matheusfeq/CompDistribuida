#!/bin/sh
# Sobe o backend inteiro no minikube. Pré-requisito: minikube rodando.
set -e
cd "$(dirname "$0")/.."
NS=districommerce

# Chaves do JWT: vêm do .env.local da raiz (cp .env.example .env.local, uma vez).
set -a
. ../.env.local
set +a

# Imagens: o minikube não enxerga o Docker local, então cada imagem é carregada nele.
echo ">> Build das imagens e carga no minikube"
for svc in usuarios produtos pedidos estoque pagamentos logistica gateway-pagamento api-gateway; do
  docker build -t districommerce/$svc:0.1 services/$svc
  minikube image load districommerce/$svc:0.1
done
docker build -t districommerce/iot-simulador:0.1 iot-simulador
minikube image load districommerce/iot-simulador:0.1

# Ingress: entrada HTTP do cluster.
echo ">> Ingress"
minikube addons enable ingress

# Namespace, chaves como Secrets e o init.sh do banco como ConfigMap (cria um schema por serviço).
echo ">> Namespace, chaves JWT e script de init do banco"
kubectl apply -f infra/k8s/00-namespace.yaml
kubectl -n $NS create secret generic jwt-privada --from-literal=jwt-private.pem="$JWT_CHAVE_PRIVADA" --dry-run=client -o yaml | kubectl apply -f -
kubectl -n $NS create secret generic jwt-publica --from-literal=jwt-public.pem="$JWT_CHAVE_PUBLICA" --dry-run=client -o yaml | kubectl apply -f -
kubectl -n $NS create configmap postgres-init --from-file=infra/postgres/init.sh --dry-run=client -o yaml | kubectl apply -f -

# Manifests: Postgres, Kafka, Mosquitto (MQTT), os serviços, o simulador IoT e o Ingress.
echo ">> Manifests"
kubectl apply -f infra/k8s/

# Espera tudo ficar pronto, na ordem de dependência, e lista os pods.
kubectl -n $NS rollout status statefulset/postgres --timeout=180s
kubectl -n $NS rollout status deployment/kafka --timeout=180s
kubectl -n $NS rollout status deployment/mosquitto --timeout=120s
for svc in usuarios produtos pedidos estoque pagamentos logistica gateway-pagamento api-gateway iot-simulador; do
  kubectl -n $NS rollout status deployment/$svc --timeout=300s
done
kubectl -n $NS get pods
