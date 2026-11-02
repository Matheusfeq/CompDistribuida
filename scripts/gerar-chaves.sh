#!/bin/sh
# Gera o par de chaves RSA do JWT em infra/keys (rodar uma vez, no Git Bash).
# A privada fica só com o serviço de Usuários; a pública vai para os demais serviços.
set -e
mkdir -p "$(dirname "$0")/../infra/keys"
cd "$(dirname "$0")/../infra/keys"
rm -rf jwt-private.pem jwt-public.pem
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jwt-private.pem
openssl pkey -in jwt-private.pem -pubout -out jwt-public.pem
echo "Chaves geradas em infra/keys/"
