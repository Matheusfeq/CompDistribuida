# DistriCommerce

E-commerce distribuído da disciplina de Sistemas Distribuídos (Varejo & Atacado).
- **Fase 1 (Semanas 1 e 2)**: serviços de **Usuários** e **Produtos** em Java 21 + Spring Boot, PostgreSQL, Docker e Kubernetes (minikube).
- **Fase 2 (Semanas 3 e 4)**: evolução do **Catálogo de Preços** (`1 = VAREJO`, `2 = ATACADO` + `qt_atacado`), **API Gateway** (`:8080`), serviços da Saga coreografada via **Apache Kafka** (**Pedidos**, **Estoque**, **Pagamentos**) e **Frontend** básico em React + Vite + Tailwind (`:3000`).

Documentação:
- Glossário do domínio: [GLOSSARY.md](GLOSSARY.md)
- ADRs: [docs/adr/](docs/adr/)
- Contrato da API (OpenAPI): [shared/openapi.yaml](shared/openapi.yaml)
- Requisitos: [docs/requisitos.md](docs/requisitos.md)
- Decisões e histórico: [docs/decisoes.md](docs/decisoes.md)
- Roteiro e slides da apresentação (Semanas 3 e 4): [docs/apresentacao-semanas-3-e-4.md](docs/apresentacao-semanas-3-e-4.md) e [docs/apresentacao-semanas-3-e-4.html](docs/apresentacao-semanas-3-e-4.html)
- Regras de arquitetura do frontend e do backend: [.agents/rules/arquitetura.md](.agents/rules/arquitetura.md)

## Estrutura

O repositório é dividido em duas partes, `backend/` (microsserviços e infraestrutura) e `frontend/` (SPA), ligadas pelo contrato da API em `shared/`. O `docker-compose.yml` fica na raiz porque sobe as duas juntas.

```
backend/
  services/
    api-gateway/  Spring Cloud Gateway + CORS + validação JWT RS256   porta 8080
    usuarios/     cadastro, login (JWT) e endereços                   porta 8081
    produtos/     catálogo de produtos, categorias e preços (1/2)     porta 8082
    pedidos/      checkout, cálculo Varejo/Atacado, frete e Saga      porta 8083
    estoque/      saldo por produto e reservas com TTL                porta 8084
    pagamentos/   processamento de cobrança/reembolso (gateway mock)  porta 8085
  infra/
    postgres/init.sh   cria um usuário e um schema isolado por serviço
    k8s/               manifests do minikube
  scripts/        k8s-deploy.sh
frontend/         SPA React + Vite + Tailwind + clsx                  porta 3000
shared/           openapi.yaml: contrato da API entre backend e frontend (ver shared/README.md)
docker-compose.yml
.env.example      modelo das variáveis, já com as chaves RSA do JWT de desenvolvimento
docs/             requisitos, decisões, ADRs e apresentação
```

## Rodando com Docker Compose

Pré-requisito: Docker Desktop. Na raiz do projeto:

```bash
cp .env.example .env.local                         # só na primeira vez
docker compose --env-file .env.local up -d --build
```

O `.env.local` fica fora do git. Ele já vem com as chaves do JWT de desenvolvimento copiadas do `.env.example`, e o compose as monta como arquivo em `/keys/` de cada serviço; não há nada para gerar. Sem o `--env-file .env.local`, o compose para com a mensagem de que as chaves estão faltando.

Para subir no minikube: `./backend/scripts/k8s-deploy.sh` (lê as chaves do mesmo `.env.local`).

Se estiver atualizando a partir do volume da Fase 1, recrie o volume do banco para que o `init.sh` crie os novos schemas (`pedidos`, `estoque`, `pagamentos`) e aplique a migration `V3` do catálogo:

```bash
docker compose --env-file .env.local down -v
docker compose --env-file .env.local up -d --build
```

- **Frontend**: `http://localhost:3000`
- **API Gateway**: `http://localhost:8080`
- **Kafka UI**: `http://localhost:8090`. Em *Topics*, abra `pedidos-events`, `estoque-events` ou `pagamentos-events` e veja em *Messages* cada evento da Saga com o JSON completo.
- **ADMIN inicial**: `admin@districommerce.com` / `admin12345`
- **CLIENTE inicial**: `cliente@districommerce.com` / `cliente12345` (já com endereço padrão cadastrado)

## Rotas principais (via API Gateway `:8080`)

| Método | Rota | Acesso |
|---|---|---|
| POST | `/auth/cadastro`, `/auth/login` | público |
| GET / POST / DELETE | `/usuarios/me`, `/usuarios/me/enderecos` | logado |
| GET | `/produtos`, `/produtos/{id}`, `/categorias` | público |
| POST / PUT / DELETE | `/produtos`, `/produtos/{id}`, `/categorias` | ADMIN |
| GET | `/estoque`, `/estoque/{produtoId}` | público |
| PUT | `/estoque/{produtoId}` | ADMIN |
| GET | `/pedidos/frete?cep=60115000` | público |
| POST / GET | `/pedidos`, `/pedidos/{id}` | logado |
| GET / POST | `/admin/pedidos`, `/admin/pedidos/{id}/envio`, `/admin/pedidos/{id}/entrega` | ADMIN |
| GET / POST | `/pagamentos/admin/mock` | ADMIN |
