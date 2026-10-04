# DistriCommerce

E-commerce distribuído da disciplina de Sistemas Distribuídos. Fase 1: serviços de **Usuários** e **Produtos** em Java 21 + Spring Boot, PostgreSQL, Docker e Kubernetes (minikube).

- Requisitos: [docs/requisitos.md](docs/requisitos.md)
- Decisões e pendências: [docs/decisoes.md](docs/decisoes.md)

## Estrutura

```
services/
  usuarios/   cadastro, login (JWT) e endereços      porta 8081
  produtos/   catálogo de produtos e categorias       porta 8082
infra/
  postgres/init.sh   cria um usuário e um schema por serviço
  k8s/               manifests do minikube
  keys/              chaves do JWT (geradas, fora do git)
scripts/
  gerar-chaves.sh    gera o par RSA do JWT
  k8s-deploy.sh      build + deploy no minikube
```

Cada serviço segue o mesmo formato: `controller` → `services` → `repositories`, com as entidades em `model`.

## Rodando com Docker Compose

Pré-requisitos: Docker Desktop e Git Bash (para o `openssl`).

```bash
./scripts/gerar-chaves.sh     # só na primeira vez
docker compose up -d --build
```

Se a porta 8081 ou 8082 já estiver em uso na sua máquina: `USUARIOS_PORT=18081 docker compose up -d`.

Um ADMIN é criado na subida: `admin@districommerce.com` / `admin12345`.

Para recriar o banco do zero: `docker compose down -v`.

## Rodando no minikube

```bash
minikube start --memory=3000
./scripts/gerar-chaves.sh     # se ainda não gerou
./scripts/k8s-deploy.sh
minikube tunnel               # em outro terminal; expõe o Ingress em http://127.0.0.1
```

Com o tunnel ativo, as rotas abaixo ficam em `http://127.0.0.1/...` (o Ingress encaminha para o serviço certo).

## API

| Método | Rota | Acesso |
|---|---|---|
| POST | `/auth/cadastro` | público |
| POST | `/auth/login` | público |
| GET | `/usuarios/me` | logado |
| GET / POST | `/usuarios/me/enderecos` | logado |
| DELETE | `/usuarios/me/enderecos/{id}` | logado |
| GET | `/produtos?busca=&categoriaId=&page=&size=&sort=` | público |
| GET | `/produtos/{id}` | público |
| POST / PUT / DELETE | `/produtos`, `/produtos/{id}` | ADMIN |
| GET | `/categorias`, `/categorias/{id}` | público |
| POST / PUT / DELETE | `/categorias`, `/categorias/{id}` | ADMIN |
| GET | `/actuator/health`, `/actuator/health/liveness`, `/actuator/health/readiness` | público |

### Exemplo

```bash
# cadastro e login
curl -X POST localhost:8081/auth/cadastro -H "Content-Type: application/json" \
  -d '{"nome":"Maria","email":"maria@teste.com","senha":"segredo123"}'
TOKEN=$(curl -s -X POST localhost:8081/auth/login -H "Content-Type: application/json" \
  -d '{"email":"maria@teste.com","senha":"segredo123"}' | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl localhost:8081/usuarios/me -H "Authorization: Bearer $TOKEN"

# catálogo
curl "localhost:8082/produtos?busca=smart&sort=preco,desc"

# criar produto (precisa do token do ADMIN)
ADMIN=$(curl -s -X POST localhost:8081/auth/login -H "Content-Type: application/json" \
  -d '{"email":"admin@districommerce.com","senha":"admin12345"}' | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl -X POST localhost:8082/produtos -H "Authorization: Bearer $ADMIN" -H "Content-Type: application/json" \
  -d '{"sku":"CAM-001","nome":"Camiseta","preco":59.90,"atributos":{"tamanho":"M","cor":"verde"}}'
```

## Como os serviços se relacionam

- Cada serviço tem seu próprio schema no PostgreSQL e um usuário de banco que só enxerga esse schema.
- Usuários assina o JWT com a **chave privada**. Produtos valida o token só com a **chave pública**, sem chamar Usuários.
- O papel (`CLIENTE`/`ADMIN`) vai dentro do token, na claim `papel`.
