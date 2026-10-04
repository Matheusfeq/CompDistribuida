# DistriCommerce: Requisitos da Fase 1 (Semanas 1-2)

Escopo da fase: serviços de **Usuários** e **Produtos**, conteinerizados com Docker e orquestrados no Kubernetes (minikube).

## 1. Requisitos funcionais

### Serviço de Usuários

| ID | Requisito | Rota |
|---|---|---|
| RF-U1 | Cadastrar cliente com nome, e-mail e senha (mín. 8 caracteres). E-mail único, sem diferenciar maiúsculas/minúsculas. | `POST /auth/cadastro` |
| RF-U2 | Login com e-mail e senha, devolvendo um token JWT. | `POST /auth/login` |
| RF-U3 | Consultar o próprio perfil. | `GET /usuarios/me` |
| RF-U4 | Cadastrar, listar e remover endereços de entrega do próprio usuário. | `/usuarios/me/enderecos` |
| RF-U5 | Criar um usuário ADMIN inicial via variável de ambiente (o cadastro público só cria CLIENTE). | `ADMIN_EMAIL` / `ADMIN_SENHA` |

### Serviço de Produtos

| ID | Requisito | Rota |
|---|---|---|
| RF-P1 | Listar produtos ativos com paginação e ordenação. | `GET /produtos?page=&size=&sort=` |
| RF-P2 | Buscar produtos por trecho do nome e filtrar por categoria. | `GET /produtos?busca=&categoriaId=` |
| RF-P3 | Consultar um produto pelo id (inclui o campo `ativo`; será usado pelo serviço de Pedidos para ler o preço). | `GET /produtos/{id}` |
| RF-P4 | Criar e atualizar produto (SKU único, preço ≥ 0, atributos livres em JSON). Só ADMIN. | `POST/PUT /produtos` |
| RF-P5 | Desativar produto (remoção lógica). Só ADMIN. | `DELETE /produtos/{id}` |
| RF-P6 | CRUD de categorias com hierarquia (categoria-mãe). Remoção bloqueada se houver subcategorias ou produtos. Escrita só ADMIN. | `/categorias` |

Leitura do catálogo é pública; o restante exige token.

## 2. Requisitos não-funcionais

| ID | Requisito | Meta | Como verificar |
|---|---|---|---|
| RNF-1 | Escalabilidade horizontal | Serviços sem estado (sessão no JWT); 2 réplicas de cada no K8s | `kubectl scale` sem perda de funcionalidade |
| RNF-2 | Disponibilidade | Remover 1 pod não interrompe o serviço | `kubectl delete pod` durante requisições |
| RNF-3 | Detecção de falhas | Probes de liveness/readiness; pod fica fora do balanceamento se o banco cair | `/actuator/health/readiness` |
| RNF-4 | Latência da listagem de produtos | p95 < 300 ms com 50 usuários simultâneos (ambiente local) | Teste de carga (Semana 7) |
| RNF-5 | Throughput | ≥ 100 req/s na listagem de produtos (ambiente local) | Teste de carga (Semana 7) |
| RNF-6 | Segurança | Senhas com BCrypt; JWT RS256 com validade de 120 min; só Usuários tem a chave privada | Revisão de código |
| RNF-7 | Isolamento de dados | Cada serviço só acessa o próprio schema (usuário de banco próprio) | `permission denied` ao acessar schema alheio |
| RNF-8 | Portabilidade | Subir tudo com `docker compose up` ou com o script do minikube | README |

RNF-4 e RNF-5 são metas definidas agora e medidas na Semana 7.

## 3. Arquitetura da Fase 1

```
                 ┌──────────── Ingress (minikube) ────────────┐
                 │ /auth, /usuarios          /produtos, /categorias
                 ▼                                   ▼
        ┌─────────────────┐                ┌─────────────────┐
        │ Usuários (x2)   │  JWT RS256     │ Produtos (x2)   │
        │ assina tokens   │ ─────────────▶ │ valida com a    │
        │ (chave privada) │  (pelo cliente)│ chave pública   │
        └────────┬────────┘                └────────┬────────┘
                 │ schema usuarios                  │ schema catalogo
                 └──────────────┐   ┌───────────────┘
                                ▼   ▼
                         PostgreSQL (1 instância)
```

Produtos não chama Usuários: valida o token localmente com a chave pública.

## 4. Fora do escopo da Fase 1

API Gateway, Kafka, Redis, Pedidos, Estoque, Pagamentos, frontend, refresh token, autoscaling (HPA), CI/CD e monitoramento.
