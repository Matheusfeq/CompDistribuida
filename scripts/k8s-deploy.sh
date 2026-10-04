#!/bin/sh
# Sobe tudo no minikube. Pré-requisitos: minikube rodando e chaves geradas (scripts/gerar-chaves.sh).
set -e
cd "$(dirname "$0")/.."
NS=districommerce

echo ">> Build das imagens e carga no minikube"
docker build -t districommerce/usuarios:0.1 services/usuarios
docker build -t districommerce/produtos:0.1 services/produtos
minikube image load districommerce/usuarios:0.1
minikube image load districommerce/produtos:0.1

echo ">> Ingress"
minikube addons enable ingress

echo ">> Namespace, chaves JWT e script de init do banco"
kubectl apply -f infra/k8s/00-namespace.yaml
kubectl -n $NS create secret generic jwt-privada --from-file=infra/keys/jwt-private.pem --dry-run=client -o yaml | kubectl apply -f -
kubectl -n $NS create secret generic jwt-publica --from-file=infra/keys/jwt-public.pem --dry-run=client -o yaml | kubectl apply -f -
kubectl -n $NS create configmap postgres-init --from-file=infra/postgres/init.sh --dry-run=client -o yaml | kubectl apply -f -

echo ">> Manifests"
kubectl apply -f infra/k8s/

kubectl -n $NS rollout status statefulset/postgres --timeout=180s
kubectl -n $NS rollout status deployment/usuarios --timeout=300s
kubectl -n $NS rollout status deployment/produtos --timeout=300s
kubectl -n $NS get pods
