# DistriCommerce: decisões e pendências

Projeto da disciplina de Sistemas Distribuídos. O PDF do professor é apenas um exemplo: nada nele é requisito. O escopo é o que decidirmos aqui.

Marcação usada: **[decidido]** = confirmado; **[proposto]** = sugestão, ainda sem confirmação explícita.

---

# PARTE A: FASE 1 (Semanas 1-2)

Escopo da entrega:
- Definir requisitos → [requisitos.md](requisitos.md)
- Configurar Docker/K8s
- Criar serviços básicos (Produtos, Usuários)

## A.1 Decidido

- **[decidido]** Escopo geral do projeto: Usuários, Catálogo (Produtos), Pedidos, Estoque, Pagamentos. Logística e Recomendações fora (Recomendações assumida fora, sem confirmação).
- **[decidido]** PostgreSQL com **um schema por serviço**. MongoDB removido.
- **[decidido]** Redis apenas como cache de leitura, nunca fonte da verdade.
- **[decidido]** Sem foreign keys entre schemas.
- **[decidido]** Produto: atributos variáveis em `JSONB` (sem banco documental).
- **[decidido]** Preço do produto é lido pelo serviço de Pedidos via REST síncrono com circuit breaker (`GET /produtos/{id}`, que devolve `preco` e `ativo`).
- **[decidido]** `USUARIO_PEDIDO` não será criada (relação 1:N, vínculo em `pedidos.pedidos.user_id`).
- **[decidido]** Java 21 + Spring Boot 3.5, um projeto Maven por serviço.
- **[decidido]** Código simples, no estilo do exemplo do professor (`replica_primaria`): pacotes `controller` / `model` / `repositories` / `services`, Lombok, controller → service → repository.
- **[decidido]** Uma instância PostgreSQL com schemas separados; **um usuário de banco por serviço**, dono só do próprio schema (`usuarios_svc` → `usuarios`, `produtos_svc` → `catalogo`).
- **[decidido]** JWT assimétrico (RS256): Usuários assina com a chave privada; Produtos valida só com a pública, sem chamar Usuários. Escrita em Produtos exige `ADMIN`.
- **[decidido]** Flyway em cada serviço.
- **[decidido]** Docker Compose com PostgreSQL e os dois serviços (Kafka ainda não entra).
- **[decidido]** Kubernetes local com **minikube**: Deployment + Service por serviço, Secret, PostgreSQL em StatefulSet com volume persistente, probes de liveness/readiness.

## A.2 Decisões de implementação tomadas na Fase 1 (revisar se discordar)

- Monorepo (`services/usuarios`, `services/produtos`, `infra/`, `docs/`). Reorganizado depois em `backend/` e `frontend/` (ver Parte D).
- Fase 1 exposta por um **Ingress** no minikube (`/auth`, `/usuarios` → Usuários; `/produtos`, `/categorias` → Produtos). O API Gateway substitui isso na Fase 2.
- 2 réplicas de cada serviço; sem autoscaling (HPA) na Fase 1.
- Autenticação: BCrypt para senha; token de acesso com validade de 120 min; **sem refresh token** (simplificação: o cliente faz login de novo).
- Primeiro ADMIN criado na subida via `ADMIN_EMAIL`/`ADMIN_SENHA`.
- Erros: formato padrão do Spring Boot (`status`, `error`, `message`, `path`).
- Paginação: padrão do Spring Data (`page`, `size`, `sort`), máximo 100 por página.
- Sem versionamento na URL (`/produtos`, não `/api/v1/produtos`).
- Produto removido = `ativo = false` (some da listagem, continua acessível por id para pedidos antigos).
- Timestamps como `TIMESTAMPTZ`. Colunas `CHAR(n)` viraram `VARCHAR(n)` (o Hibernate valida `CHAR` como tipo diferente).
- Nomes de colunas em português (`criado_em`). **[proposto]** manter esse padrão na Fase 2 (trocar `created_at` → `criado_em`).
- **[proposto]** Metas numéricas: p95 < 300 ms e ≥ 100 req/s na listagem de produtos (ver requisitos.md).

### Schemas da Fase 1 (como implementados)

```sql
-- usuarios (backend/services/usuarios/src/main/resources/db/migration)
CREATE TABLE usuarios (
  id         UUID PRIMARY KEY,
  email      VARCHAR(255) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  nome       VARCHAR(150) NOT NULL,
  papel      VARCHAR(10)  NOT NULL DEFAULT 'CLIENTE',  -- CLIENTE, ADMIN
  criado_em  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE TABLE enderecos (
  id UUID PRIMARY KEY, usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  cep VARCHAR(8) NOT NULL, logradouro VARCHAR(200) NOT NULL, numero VARCHAR(20) NOT NULL,
  complemento VARCHAR(100), bairro VARCHAR(100) NOT NULL, cidade VARCHAR(100) NOT NULL, uf VARCHAR(2) NOT NULL
);

-- catalogo (backend/services/produtos/src/main/resources/db/migration)
CREATE TABLE categorias (
  id UUID PRIMARY KEY, nome VARCHAR(100) NOT NULL, pai_id UUID REFERENCES categorias(id)
);
CREATE TABLE produtos (
  id UUID PRIMARY KEY, sku VARCHAR(50) NOT NULL UNIQUE, nome VARCHAR(200) NOT NULL, descricao TEXT,
  preco NUMERIC(10,2) NOT NULL CHECK (preco >= 0), categoria_id UUID REFERENCES categorias(id),
  atributos JSONB, ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(), atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## A.3 Entregáveis da Fase 1 (checklist)

- [x] Documento de requisitos (funcionais e não-funcionais)
- [x] Repositório configurado
- [x] Dockerfile por serviço + docker-compose
- [ ] Manifests K8s rodando no minikube (manifests prontos e validados; falta rodar no minikube)
- [x] Serviço de Usuários: cadastro, login, endereços
- [x] Serviço de Produtos: CRUD de produtos e categorias, listagem e busca
- [x] Migrações versionadas
- [x] Health checks

---

# PARTE B: FASE 2 EM DIANTE (já pensado)

Tudo abaixo vale como base, mas só entra em construção depois da Fase 1.

## B.1 Decisões fechadas

### Dados e mensageria
- **[decidido]** Kafka para eventos entre serviços. Formato **JSON** (sem Avro e sem Schema Registry).
- **[decidido]** Saga **coreografada**. A orquestrada ficou como alternativa considerada.

### Estados do pedido
```
PENDENTE -> PAGO -> ENVIADO -> ENTREGUE
PENDENTE -> CANCELADO
```
- **[decidido]** Não há cancelamento após `PAGO`.
- **[decidido]** `PAGO` só ocorre quando o Estoque confirma (`EstoqueConfirmado`), não quando o pagamento é aprovado.

### Saga
```
1. Frete calculado e gravado no pedido; valor cobrado = itens + frete
2. PedidoCriado        -> pedido PENDENTE
3. Estoque reserva     -> EstoqueReservado | EstoqueIndisponivel (momento = PRE_PAGAMENTO)
4. Pagamentos cobra    -> PagamentoAprovado | PagamentoFalhou
5. PagamentoAprovado   -> Estoque confirma (ou re-reserva) -> EstoqueConfirmado | EstoqueIndisponivel (POS_PAGAMENTO)
6. EstoqueConfirmado   -> Pedidos marca PAGO
7. Qualquer falha (PagamentoFalhou, EstoqueIndisponivel, timeout) -> Pedidos CANCELADO + PedidoCancelado
8. PedidoCancelado     -> Estoque libera a reserva; Pagamentos reembolsa se a transação estiver APROVADO
9. Admin registra envio/entrega -> PedidoEnviado / PedidoEntregue
```
- **[decidido]** `PedidoCancelado` é o único gatilho de compensação.
- **[decidido]** Reserva no início do checkout, não no carrinho.
- **[proposto, assumido]** TTL da reserva: 15 min.

### Estoque
```sql
UPDATE estoque.itens
   SET disponivel = disponivel - :qtd
 WHERE produto_id = :id AND disponivel >= :qtd;
-- 0 linhas afetadas = sem estoque
```
`CHECK (disponivel >= 0)` como última barreira contra overselling.

### Expiração de reserva x timeout do pedido

| | Expirar reserva | Timeout do pedido |
|---|---|---|
| Quem executa | Estoque | Pedidos |
| Protege | O saldo de estoque | O pedido, para não ficar `PENDENTE` para sempre |
| Ao vencer | Reserva `EXPIRADO`, item volta ao saldo | Pedido `CANCELADO` (`PEDIDO_EXPIRADO`) |
| Prazo | 15 min | Maior que o TTL (valor a definir) |

- **[decidido]** A expiração não cancela o pedido (opção A).
- O timeout do pedido precisa ser maior que o TTL da reserva.

### Re-reserva (pagamento tardio)
```
reserva RESERVADO e dentro do prazo -> CONFIRMADO
reserva EXPIRADO                    -> decremento atômico de novo
    sucesso (todos os itens)        -> CONFIRMADO
    falha em qualquer item          -> rollback, publica EstoqueIndisponivel (POS_PAGAMENTO)
reserva LIBERADO                    -> não mexe no estoque (pedido já foi cancelado)
```
- **[decidido]** Re-reserva só em `EXPIRADO`, nunca em `LIBERADO`.

Disputa entre o job de expiração e a confirmação, resolvida por `UPDATE` condicional:
```sql
UPDATE estoque.reservas SET status = 'CONFIRMADO' WHERE id = :id AND status = 'RESERVADO';
UPDATE estoque.reservas SET status = 'EXPIRADO'   WHERE status = 'RESERVADO' AND expires_at < now();
```

### Outbox e idempotência (dois problemas distintos)
- **Outbox (lado que envia):** não perde o evento. Entidade e linha do outbox na mesma transação; publisher (Debezium/CDC ou polling) envia ao Kafka.
- **`eventos_processados` (lado que recebe):** não aplica o evento duas vezes. O outbox pode causar duplicata; esta tabela a descarta.
- Todo serviço que publica tem outbox; todo que consome tem `eventos_processados`.

### Pagamentos (gateway mock)
- **[decidido]** Gateway fake com falha configurável.
- **[decidido]** Reembolso simplificado: `PedidoCancelado` com transação `APROVADO` -> `REEMBOLSADO` -> `PagamentoReembolsado`. Informativo na tela (banner em "Meus pedidos", por polling).
- Estados de `pagamentos.transacoes`: `PENDENTE`, `APROVADO`, `RECUSADO`, `REEMBOLSADO`.
- Fora: retry/DLQ de estorno, consulta ao gateway por idempotency key, `REEMBOLSO_PENDENTE`.
- **[decidido]** `pagamentos.cancelamentos_recebidos`: Pagamentos anota `PedidoCancelado` e consulta antes de cobrar. Se a cobrança foi aprovada e o pedido já consta como cancelado, reembolsa direto. Não é cópia de pedidos nem tem FK.

### Frete
- **[decidido]** Cálculo local no serviço de Pedidos, valor fixo por primeiro dígito do CEP (10 linhas), gravado no pedido antes do `PedidoCriado`.
- Endereço de entrega como snapshot no pedido; não vai em evento.

### Operações administrativas
```
POST /admin/pedidos/{id}/envio    body: { "codigoRastreio": "..." }
POST /admin/pedidos/{id}/entrega
```
- **[decidido]** Endpoint administrativo (em vez de job simulado).
- `/envio` só aceita `PAGO`; `/entrega` só aceita `ENVIADO`; fora disso, 409. Chamada repetida devolve 200 sem republicar.
- Proteção por `papel` no JWT, validado também no serviço de Pedidos.
- `PedidoEnviado` e `PedidoEntregue` não têm consumer hoje; podem ser cortados.

## B.2 Catálogo de eventos Kafka

| Tópico | Produtor | Eventos |
|---|---|---|
| `pedidos-events` | Pedidos | `PedidoCriado`, `PedidoCancelado`, `PedidoEnviado`, `PedidoEntregue` |
| `estoque-events` | Estoque | `EstoqueReservado`, `EstoqueIndisponivel`, `EstoqueConfirmado` |
| `pagamentos-events` | Pagamentos | `PagamentoAprovado`, `PagamentoFalhou`, `PagamentoReembolsado` |

Chave de partição: `pedido_id`. Partições: 3 por tópico (**[proposto]**). Réplicas: 1 em dev.

Envelope comum:
```json
{
  "event_id": "uuid",
  "tipo": "PedidoCriado",
  "versao": 1,
  "ocorrido_em": "2026-10-01T12:00:00Z",
  "pedido_id": "uuid",
  "payload": { }
}
```

| Evento | Payload | Consumido por |
|---|---|---|
| `PedidoCriado` | `user_id`, `valor_total`, `frete_valor`, `itens[{produto_id, quantidade, preco_unitario}]` | Estoque |
| `EstoqueReservado` | `valor_total`, `reserva_expira_em` | Pagamentos |
| `EstoqueIndisponivel` | `momento` (`PRE_PAGAMENTO`/`POS_PAGAMENTO`), `itens[{produto_id, solicitado, disponivel}]` | Pedidos |
| `PagamentoAprovado` | `transacao_id`, `valor` | Estoque |
| `PagamentoFalhou` | `transacao_id`, `motivo` | Pedidos |
| `EstoqueConfirmado` | (vazio) | Pedidos |
| `PedidoCancelado` | `motivo` (`ESTOQUE_INDISPONIVEL`/`PAGAMENTO_FALHOU`/`PEDIDO_EXPIRADO`), `cancelado_em` | Estoque, Pagamentos |
| `PagamentoReembolsado` | `transacao_id`, `valor`, `reembolsado_em` | Pedidos |
| `PedidoEnviado` | `codigo_rastreio`, `enviado_em` | (nenhum) |
| `PedidoEntregue` | `entregue_em` | (nenhum) |

## B.3 Schemas da Fase 2

```sql
-- Pedidos
CREATE SCHEMA pedidos;
CREATE TABLE pedidos.pedidos (
  id                  UUID PRIMARY KEY,
  user_id             UUID NOT NULL,          -- sem FK (outro schema)
  status              VARCHAR(20) NOT NULL,   -- PENDENTE, PAGO, ENVIADO, ENTREGUE, CANCELADO
  valor               NUMERIC(10,2) NOT NULL, -- itens + frete, na criação
  frete_valor         NUMERIC(10,2) NOT NULL DEFAULT 0,
  prazo_entrega_dias  INT,
  endereco_entrega    JSONB NOT NULL,         -- snapshot
  codigo_rastreio     VARCHAR(30),
  motivo_cancelamento VARCHAR(50),            -- ESTOQUE_INDISPONIVEL, PAGAMENTO_FALHOU, PEDIDO_EXPIRADO
  reembolsado_em      TIMESTAMP,
  enviado_em          TIMESTAMP,
  entregue_em         TIMESTAMP,
  created_at          TIMESTAMP NOT NULL DEFAULT now(),
  updated_at          TIMESTAMP NOT NULL DEFAULT now()
);
CREATE TABLE pedidos.pedido_itens (
  id             UUID PRIMARY KEY,
  pedido_id      UUID NOT NULL REFERENCES pedidos.pedidos(id),
  produto_id     UUID NOT NULL,               -- sem FK (outro schema)
  nome_produto   VARCHAR(200) NOT NULL,       -- snapshot
  quantidade     INT NOT NULL CHECK (quantidade > 0),
  preco_unitario NUMERIC(10,2) NOT NULL       -- snapshot
);
CREATE TABLE pedidos.frete_regiao (
  digito     CHAR(1) PRIMARY KEY CHECK (digito ~ '^[0-9]$'),
  valor      NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  prazo_dias INT NOT NULL CHECK (prazo_dias > 0)
);

-- Estoque
CREATE SCHEMA estoque;
CREATE TABLE estoque.itens (
  produto_id UUID PRIMARY KEY,
  disponivel INT NOT NULL CHECK (disponivel >= 0)
);
CREATE TABLE estoque.reservas (
  id         UUID PRIMARY KEY,
  pedido_id  UUID NOT NULL,
  produto_id UUID NOT NULL,
  quantidade INT NOT NULL,
  status     VARCHAR(20) NOT NULL,            -- RESERVADO, CONFIRMADO, LIBERADO, EXPIRADO
  expires_at TIMESTAMP NOT NULL
);

-- Pagamentos
CREATE SCHEMA pagamentos;
CREATE TABLE pagamentos.transacoes (
  id         UUID PRIMARY KEY,
  pedido_id  UUID NOT NULL,
  valor      NUMERIC(10,2) NOT NULL,
  gateway_id VARCHAR(100),
  status     VARCHAR(20) NOT NULL,            -- PENDENTE, APROVADO, RECUSADO, REEMBOLSADO
  tentativas INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  updated_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE TABLE pagamentos.cancelamentos_recebidos (
  pedido_id    UUID PRIMARY KEY,
  cancelado_em TIMESTAMP NOT NULL DEFAULT now()
);

-- Repetidas em cada serviço que publica / consome
CREATE TABLE <schema>.outbox (
  id           UUID PRIMARY KEY,
  aggregate_id UUID NOT NULL,
  tipo         VARCHAR(50) NOT NULL,
  payload      JSONB NOT NULL,
  criado_em    TIMESTAMP NOT NULL DEFAULT now(),
  publicado_em TIMESTAMP
);
CREATE TABLE <schema>.eventos_processados (
  event_id      UUID PRIMARY KEY,
  processado_em TIMESTAMP NOT NULL DEFAULT now()
);
```

Seed de exemplo do frete (valores inventados):
```sql
INSERT INTO pedidos.frete_regiao (digito, valor, prazo_dias) VALUES
  ('0', 25.00, 3), ('1', 25.00, 3), ('2', 30.00, 4), ('3', 30.00, 4),
  ('4', 35.00, 5), ('5', 35.00, 5), ('6', 40.00, 6), ('7', 40.00, 6),
  ('8', 45.00, 7), ('9', 45.00, 7);
```

## B.4 Ainda em aberto (Fase 2 em diante)

- Valor do timeout do pedido `PENDENTE` e comportamento do job.
- Quem cria a linha em `estoque.itens` quando um produto é cadastrado (evento `ProdutoCriado` ou cadastro direto no Estoque).
- ER completo consolidado, com outbox e `eventos_processados` nos serviços certos.
- Índices (ex.: `reservas(status, expires_at)`, `transacoes(pedido_id)`, `pedidos(status, created_at)`) e retenção do outbox.
- Padronizar nomes de colunas (`created_at` vs `criado_em` aparecem misturados). Ver proposta na A.2.
- API Gateway e roteamento.
- Circuit breaker, retry e timeouts por chamada (os exemplos de código anteriores eram pseudocódigo, não a API real do Resilience4j).
- Idempotência na cobrança: chave (sugestão: `pedido_id`) e onde é verificada.
- Replicação e backup do PostgreSQL.
- Kafka no docker-compose/K8s, CI/CD, Prometheus/Grafana, logs, testes de carga, frontend.

## B.5 Testes sugeridos (Fase 2 em diante)

- Consumer idempotente (mesmo evento entregue duas vezes).
- Pagamento falha -> `PedidoCancelado` -> reserva liberada.
- Pagamento aprovado após a reserva expirar, com estoque -> re-reserva e `PAGO`.
- Pagamento aprovado após a reserva expirar, sem estoque -> cancelado e reembolsado.
- Pagamento aprovado com reserva `LIBERADO` -> estoque intocado, reembolso.
- `PedidoCancelado` chega antes da cobrança -> não cobra.
- Timeout do pedido `PENDENTE` -> `CANCELADO`; pagamento aprovado depois -> reembolsado.
- Disputa entre o job de expiração e a confirmação.
- Publisher do outbox interrompido no meio e retomado.
- `/admin/**` com usuário `CLIENTE` -> 403; transições inválidas -> 409.

## B.6 Observações para o ADR

- PostgreSQL com `JSONB` para atributos, sem banco documental separado.
- Kafka como único broker; JSON em vez de Avro (evita Schema Registry).
- **Alternativa considerada: saga orquestrada** (Pedidos como coordenador). Concentra as corridas num ponto e elimina `cancelamentos_recebidos`, mas faz de Pedidos o ponto crítico e reabre saga, eventos e tópicos. Não adotada.
- **Alternativa descartada: consulta REST de Pagamentos a Pedidos antes de cobrar.** Quebra a regra de comunicação só por Kafka e deixa janela de corrida.
- **Alternativa descartada: schema compartilhado de reservas e cancelamentos.** Desfaz o isolamento por schema.
- Com gateway mock, o teste de carga valida o fluxo da saga, não a reconciliação com um gateway real.


---

# PARTE C: ATUALIZAÇÃO SEMANAS 3 E 4 (implementado)

- **[decidido]** **Catálogo de Preços por Modalidade (`1 = VAREJO`, `2 = ATACADO`) e `qt_atacado`**: implementado dentro de `backend/services/produtos` (schema `catalogo`, ver [ADR 0001](adr/0001-precificacao-varejo-atacado-em-produtos.md)). A coluna antiga `produtos.preco` foi substituída pela tabela `catalogo_precos(produto_id, tipo, preco)` e pela coluna `produtos.qt_atacado` (`>= 2` quando possui atacado, ou `NULL` quando opera apenas no varejo).
- **[decidido]** **Regra de cálculo do Atacado**: quando `quantidade >= qt_atacado` para um mesmo produto no pedido, o serviço de `Pedidos` aplica o preço de `ATACADO` (`tipo = 2`) a todas as unidades daquele item e grava `tipo_preco` + `preco_unitario` no snapshot de `pedidos.pedido_itens`.
- **[decidido]** **API Gateway (`backend/services/api-gateway`, porta `8080`)**: Spring Cloud Gateway WebMVC com CORS global centralizado, validação de assinatura/expiração do JWT RS256 na borda e repasse do header `Authorization` aos microsserviços.
- **[decidido]** **Saga coreografada via Apache Kafka (KRaft + JSON)**: implementada entre `pedidos` (`:8083`), `estoque` (`:8084`) e `pagamentos` (`:8085`), conforme [ADR 0002](adr/0002-saga-coreografada-com-kafka-json.md).
- **[decidido]** **Outbox transacional, `eventos_processados` e Resilience4j**: ficam reservados para a próxima entrega (tolerância a falhas).
- **[decidido]** **Front Básico (`frontend/`, porta `3000`)**: React + Vite + TypeScript + Tailwind CSS v4 + `clsx` + Google Fonts (`Inter`), estruturado por features (`src/app`, `src/features/{catalog,checkout,orders,account,admin}`, `src/shared/{api,model,state,ui}`), com tokens de design e primitivos centralizados em `frontend/src/index.css` e `frontend/src/shared/ui/primitives.tsx`, fronteiras de importação fiscalizadas por ESLint (`frontend/eslint.config.js`), code-splitting por rota (`React.lazy`) e orçamento de bundle Brotli validado no build (`frontend/scripts/check-bundle-budget.mjs`).

---

# PARTE D: ORGANIZAÇÃO DO REPOSITÓRIO

- **[decidido]** **Repositório separado em `backend/` e `frontend/`**: os microsserviços passaram de `services/` para `backend/services/`, e o que só serve ao backend foi junto (`infra/` → `backend/infra/`, `scripts/` → `backend/scripts/`). O `requests.http` (testes manuais pelo REST Client) foi removido. O `frontend/` não mudou. Ficam na raiz o `docker-compose.yml`, que sobe as duas partes, e a documentação (`docs/`, `GLOSSARY.md`, `README.md`).
- **[decidido]** **Regras de arquitetura em `.agents/rules/arquitetura.md`**: descrevem o padrão já praticado no backend (controller → service → repository por serviço, um schema e um usuário de banco por serviço, Saga via Kafka) e no frontend (features isoladas, `src/shared` independente, cliente HTTP único). Mudança de padrão entra primeiro nesse arquivo.
- **[decidido]** **Contrato OpenAPI em `shared/openapi.yaml`**: define rotas, corpos e erros da API do Gateway. O frontend gera os tipos a partir dele (`npm run contrato`) e deixa de escrevê-los à mão; o backend Java segue o contrato sem gerar código. Ver [ADR 0003](adr/0003-contrato-openapi-compartilhado.md).
- **[decidido]** **Chaves do JWT em `.env.example` (versionado) e `.env.local` (fora do git)**: o par RSA de desenvolvimento vem pronto no `.env.example`, em `JWT_CHAVE_PRIVADA` e `JWT_CHAVE_PUBLICA`; cada pessoa copia para o `.env.local` uma vez, e o compose sobe com `--env-file .env.local`. O `docker-compose.yml` monta cada uma como arquivo em `/keys/` (`configs` com `content`), e o `k8s-deploy.sh` cria os Secrets a partir delas. Sai o `gerar-chaves.sh` e a pasta `backend/infra/keys/`. Trade-off aceito: a chave privada fica no git, então qualquer pessoa com o repositório consegue emitir token válido para um ambiente que use esse par; serve só para desenvolvimento e apresentação.

---

# PARTE E: SEMANAS 5 E 6 (Resiliência, Pagamento assíncrono, Logística IoT)

Escopo do slide do professor: **Circuit Breaker e Resiliência**, **Sistema de pagamento assíncrono** e **Logística com IoT (MQTT)**. Entram também dois ajustes no catálogo pedidos pela equipe.

## E.1 Catálogo de produtos
- **[decidido]** **SKU imutável**: definido na criação e nunca mais alterado. `PUT /produtos/{id}` com SKU diferente do atual responde 400; a coluna é mapeada com `updatable = false`; na tela de edição o campo fica bloqueado.
- **[decidido]** **Carga de produtos por CSV**: `POST /produtos/importacao` (ADMIN, `multipart/form-data`, campo `arquivo`). Botão "Importar CSV" na aba de produtos do admin, com link para baixar o modelo.
  - Cabeçalho: `sku;nome;descricao;categoria;preco_varejo;preco_atacado;qt_atacado;imagem_url` (separador `;`, decimal com vírgula ou ponto, UTF-8).
  - `categoria` é o **nome** de uma categoria existente (opcional). Atacado segue as mesmas regras do cadastro manual.
  - Cada linha é independente: as válidas são criadas e as inválidas voltam no relatório `{ total, criados, erros[{ linha, sku, mensagem }] }`. SKU já existente é erro da linha (a importação não atualiza produto).
  - Limite: 1.000 linhas por arquivo.

## E.2 Circuit Breaker e Resiliência
- **[decidido]** **Resilience4j em `Pedidos → Produtos`** (`ProdutoClient`): timeout de conexão 1s e de leitura 2s no `RestClient`; `Retry` com 3 tentativas e backoff exponencial (300ms, 600ms); `CircuitBreaker` abre com 50% de falha em 10 chamadas (mínimo 5) e fica 15s aberto. Erro 4xx de Produtos (produto inexistente) não conta como falha nem é repetido. Fallback: **503 "Catálogo indisponível"**, sem esperar timeout.
- **[decidido]** **Kafka sem perda silenciosa**: os listeners deixam de engolir exceções. `DefaultErrorHandler` tenta 3 vezes (intervalo 1s) e depois publica em `<tópico>-dlt` (padrão do Spring Kafka 3). Mensagem que nem é JSON válido vai direto ao DLT.
- **[decidido]** **Idempotência no consumidor**: tabela `eventos_processados(event_id)` em cada serviço que consome (Pedidos, Estoque, Pagamentos, Logística), gravada na mesma transação do processamento.
- **[decidido]** Estado dos circuitos visível em `/actuator/health` e `/actuator/circuitbreakers`.
- **[decidido]** **Outbox transacional fica para a Semana 7.** Nesta entrega o produtor continua publicando direto no Kafka.

## E.3 Pagamento assíncrono
- **[decidido]** **Novo serviço `gateway-pagamento` (porta 8087)**: simula o gateway externo. Sem banco e sem JWT; só Pagamentos o chama (não passa pelo API Gateway).
  - `POST /cobrancas` com header `Idempotency-Key` (= `pedido_id`) e corpo `{ valor }` → `{ id, status: APROVADO | RECUSADO }`. A mesma chave devolve sempre o mesmo resultado.
  - Modo configurável (`GET/PUT /config`): `APROVAR`, `RECUSAR`, `FALHAR` (responde 503) e `LENTO` (demora 5s, estoura o timeout).
- **[decidido]** **Fluxo em Pagamentos**:
  1. `EstoqueReservado` só cria a transação `PENDENTE` (nada de cobrança dentro do listener).
  2. Um worker (`@Scheduled`, a cada 2s) pega transações `PENDENTE` vencidas com `FOR UPDATE SKIP LOCKED` (as 2 réplicas não pegam a mesma).
  3. Chama o gateway com `CircuitBreaker` (`gateway-pagamento`) e timeout de leitura de 3s.
  4. Aprovado → `APROVADO` + `PagamentoAprovado` (ou `REEMBOLSADO` se o cancelamento chegou nesse meio-tempo). Recusado → `RECUSADO` + `PagamentoFalhou`.
  5. Falha técnica (timeout, 5xx) → continua `PENDENTE`, `tentativas + 1`, próxima tentativa com backoff (5s, 10s, 20s, 40s). Na 5ª falha → `RECUSADO` com motivo `GATEWAY_INDISPONIVEL` + `PagamentoFalhou`.
  6. Circuito aberto → não chama o gateway e **não gasta tentativa**; reagenda para 15s depois.
  7. `PedidoCancelado` com transação `PENDENTE` → `RECUSADO` com motivo `PEDIDO_CANCELADO`, sem evento.
- **[decidido]** Nova coluna `pagamentos.transacoes.motivo` e `proxima_tentativa_em`. `tentativas` passa a começar em 0.
- **[decidido]** A tela do admin troca o liga/desliga por um seletor de modo e mostra o estado do circuito (`CLOSED`, `OPEN`, `HALF_OPEN`).

## E.4 Logística com IoT (MQTT)
- **[decidido]** **Broker MQTT**: Eclipse Mosquitto 2 (porta 1883, anônimo, só para desenvolvimento).
- **[decidido]** **Novo serviço `logistica` (porta 8086, schema `logistica`)**, cliente MQTT com Eclipse Paho. Kafka continua sendo o meio entre serviços; MQTT é só a borda com os dispositivos (ver [ADR 0004](adr/0004-mqtt-para-dispositivos-iot.md)).
- **[decidido]** **Simulador IoT** em Python (`backend/iot-simulador/`, `paho-mqtt`), roda como container. Simula 3 caminhões (`caminhao-01..03`) saindo da Unifor até um ponto aleatório em Fortaleza.
- **[decidido]** **Tópicos MQTT** (`{v}` = id do veículo):

| Tópico | Sentido | QoS | Conteúdo |
|---|---|---|---|
| `districommerce/veiculos/{v}/despacho` | Logística → veículo | 1 | `{ pedido_id }`: ordem para iniciar a entrega |
| `districommerce/veiculos/{v}/telemetria` | veículo → Logística | 0 | `{ pedido_id, lat, lon, temperatura, ts }` a cada 2s |
| `districommerce/veiculos/{v}/eventos` | veículo → Logística | 1 | `{ pedido_id, tipo: ENTREGUE, ts }` |
| `districommerce/veiculos/{v}/status` | veículo → Logística | 1, retained | `ONLINE`; `OFFLINE` pelo Last Will |

- **[decidido]** **Fluxo**: `PedidoEnviado` (Kafka) → Logística cria a entrega `EM_TRANSITO`, escolhe um veículo (rodízio) e publica o despacho → o veículo publica telemetria → ao chegar publica `ENTREGUE` → Logística marca `ENTREGUE` (update condicional, QoS 1 pode duplicar) e publica `EntregaConcluida` em `logistica-events` → Pedidos marca o pedido `ENTREGUE` e publica `PedidoEntregue`.
- **[decidido]** O botão "Marcar entregue" do admin continua existindo como plano B.
- **[decidido]** As 2 réplicas de Logística assinam com **shared subscription** (`$share/logistica/...`), para cada mensagem ser tratada uma vez só.
- **[decidido]** `PedidoEnviado` passa a levar `usuario_id`, para Logística conferir se quem consulta o rastreio é o dono do pedido.
- **[decidido]** Rotas novas no API Gateway: `GET /logistica/entregas/{pedidoId}` (dono ou ADMIN) e `GET /logistica/admin/veiculos` (ADMIN). Tela de rastreio em "Meus pedidos" com o trajeto e a última leitura, por polling.

## E.5 Catálogo de eventos (acréscimos à B.2)

| Tópico | Produtor | Eventos |
|---|---|---|
| `logistica-events` | Logística | `EntregaConcluida` |

| Evento | Payload | Consumido por |
|---|---|---|
| `PedidoEnviado` | `usuario_id`, `codigo_rastreio`, `enviado_em` | Logística |
| `EntregaConcluida` | `veiculo_id`, `entregue_em` | Pedidos |
