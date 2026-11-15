# Regra de arquitetura: frontend e backend

Vale para todo código escrito neste repositório, por pessoa ou por agente. Descreve o padrão que já está em uso. Antes de fugir dele, registre a decisão em `docs/decisoes.md` (ou em um ADR em `docs/adr/`) e só depois mude esta regra e o código.

## 1. Divisão do repositório

```
backend/     tudo que roda no servidor: microsserviços, infraestrutura e scripts
  services/<servico>/   um projeto Maven independente por microsserviço
  infra/                postgres/init.sh, k8s/ (minikube)
  scripts/              k8s-deploy.sh
frontend/    SPA React; único cliente da API
shared/      openapi.yaml: contrato HTTP entre backend e frontend (ADR 0003)
docker-compose.yml      sobe backend e frontend juntos (fica na raiz por isso)
.env.example            modelo das variáveis, com as chaves RSA do JWT de desenvolvimento (versionado)
.env.local              cópia local do .env.example, fora do git; é o que o compose e o k8s-deploy.sh leem
docs/, GLOSSARY.md      requisitos, decisões, ADRs e glossário
```

- Backend e frontend não compartilham código: o que os une é o **contrato** em `shared/openapi.yaml`, a API HTTP/JSON do Gateway (`:8080`).
- **O contrato muda primeiro.** Rota nova, campo novo ou status novo entra no `openapi.yaml`; depois o serviço Java passa a seguir; depois o frontend regenera os tipos (`npm run contrato`).
- Arquivo novo vai para a parte que o executa. Infra ou script usado só pelo backend fica em `backend/`.
- As chaves do JWT ficam no `.env.local` da raiz (`JWT_CHAVE_PRIVADA`, `JWT_CHAVE_PUBLICA`), copiado do `.env.example`. Variável nova entra nos dois. O compose, subido com `--env-file .env.local`, as monta como arquivo em `/keys/` via `configs`, e o `k8s-deploy.sh` as transforma em Secrets. Os serviços só recebem o caminho (`JWT_PUBLIC_KEY`, `JWT_PRIVATE_KEY`), sem valor padrão. Nenhum script gera chave. São chaves de desenvolvimento: um ambiente real usa outro par, fora do git.

## 2. Backend

### 2.1 Serviços

| Serviço | Porta | Schema / papel |
|---|---|---|
| `api-gateway` | 8080 | borda: rotas, CORS, validação do JWT |
| `usuarios` | 8081 | `usuarios`; único que assina JWT |
| `produtos` | 8082 | `catalogo` (produtos, categorias, preços Varejo/Atacado) |
| `pedidos` | 8083 | `pedidos`; frete e início da Saga |
| `estoque` | 8084 | `estoque`; reservas com TTL |
| `pagamentos` | 8085 | `pagamentos`; cobrança assíncrona (worker) |
| `logistica` | 8086 | `logistica`; ponte Kafka ↔ MQTT com os veículos |
| `gateway-pagamento` | 8087 | sem banco; gateway externo simulado, só Pagamentos chama |

Fora de `services/`: `backend/iot-simulador/` (Python, caminhões simulados) e o broker MQTT Mosquitto (`backend/infra/mosquitto/`).

- Java 21, Spring Boot 3.5, Lombok. Um `pom.xml` por serviço, com `<finalName>app</finalName>`.
- Pacote base `com.br.unifor.districommerce.<servico>`.
- Cada serviço tem `Dockerfile` multi-stage (Maven → JRE alpine), `.dockerignore` e um manifest em `backend/infra/k8s/<servico>.yaml`. Serviço novo entra também no `docker-compose.yml`, no `k8s-deploy.sh`, no `init.sh` (se tiver banco) e nas rotas do `api-gateway`.

### 2.2 Camadas dentro de um serviço

```
<servico>/src/main/java/.../<servico>/
  <Servico>Application.java
  config/        SecurityConfig, beans (RestClient, tópicos Kafka), dados iniciais
  controller/    @RestController: só HTTP
  services/      @Service: regra de negócio, transação, Kafka
  repositories/  interfaces Spring Data JPA
  model/         entidades JPA e records de request/response
src/main/resources/
  application.yml
  db/migration/  V<n>__<descricao>.sql (Flyway)
```

- O fluxo é sempre **controller → service → repository**. O controller não chama o repository e não contém regra.
- **Controller**: mapeia rota, valida a entrada com `@Valid`, extrai o usuário do JWT (`@AuthenticationPrincipal Jwt`, `jwt.getSubject()`, claim `papel`) e delega ao service.
- **Service**: concentra regra, `@Transactional`, `@KafkaListener`, `@Scheduled` e publicação de eventos. Erros saem como `ResponseStatusException` com o status HTTP certo (400, 403, 404, 409). Não há `@ControllerAdvice`: o formato de erro é o padrão do Spring (`status`, `error`, `message`, `path`).
- **Repository**: `JpaRepository` com métodos derivados (`findByUsuarioIdOrderByCriadoEmDesc`). Atualização condicional ou atômica usa `@Modifying @Query` e devolve `int` (linhas afetadas), como `atualizarStatusCondicional`.
- **Model**: entidade JPA com `@Getter @Setter @NoArgsConstructor` do Lombok; request/response como `record` com Bean Validation (`NovoPedidoRequest`, `EnvioRequest`). Sem camada separada de DTO/mapper. O JSON que entra e sai precisa bater com o schema correspondente em `shared/openapi.yaml` (campos, tipos, anuláveis e status HTTP); mudar um sem o outro quebra o frontend.
- Nomes de domínio em português, seguindo o [GLOSSARY.md](../../GLOSSARY.md): classes `PedidoService`, métodos `listarDoUsuario`, `registrarEnvio`.

### 2.3 Dados

- Uma instância PostgreSQL, **um schema e um usuário de banco por serviço** (`init.sh`). Um serviço nunca lê nem escreve o schema de outro, e não há foreign key entre schemas.
- Schema muda só por migration Flyway nova. Migration já aplicada não se edita. `ddl-auto: validate`.
- Colunas em `snake_case`, em português.

### 2.4 Comunicação entre serviços

- Leitura síncrona só quando a decisão já existe (Pedidos lê o preço em Produtos por `RestClient`).
- **Toda chamada HTTP entre serviços tem timeout** no `RestClient` e passa por **Circuit Breaker** (Resilience4j), numa classe `*Client` própria em `services/` (as anotações funcionam por proxy). Exemplos: `ProdutoClient`, `GatewayPagamentoClient`.
- Todo o resto é **Saga coreografada via Kafka**, com JSON e sem Schema Registry (ADR 0002). Um tópico por serviço produtor (`pedidos-events`, `estoque-events`, `pagamentos-events`, `logistica-events`), chave = `pedido_id`.
- **Listener Kafka não captura exceção**: o `DefaultErrorHandler` do `KafkaConfig` repete 3 vezes e manda ao `<tópico>-dlt`. Todo listener começa registrando o `event_id` em `eventos_processados` e ignora o evento repetido.
- **MQTT só na borda com dispositivos IoT** (ADR 0004). Entre serviços, sempre Kafka.
- Todo evento usa o envelope `{ event_id, tipo, versao, ocorrido_em, pedido_id, payload }`. O catálogo de eventos está em `docs/decisoes.md` (B.2). Evento novo entra lá primeiro.
- Compensação só por `PedidoCancelado`.

### 2.5 Segurança

- JWT RS256: só `usuarios` tem a chave privada. Os demais validam com a pública (`oauth2-resource-server`), sem chamar `usuarios`.
- O gateway valida o token na borda e libera as rotas públicas. Cada serviço repete a autorização no próprio `SecurityConfig` (ex.: `/admin/**` exige `ROLE_ADMIN`).
- Todo serviço expõe `/actuator/health` com probes de liveness/readiness.

## 3. Frontend

### 3.1 Stack

React 19, Vite, TypeScript (strict), Tailwind CSS v4 e `clsx`. Servido por Nginx na imagem Docker (porta 3000 no compose). URL da API em `VITE_API_URL` (padrão `http://localhost:8080`, o gateway).

### 3.2 Estrutura

```
frontend/src/
  main.tsx
  index.css            tokens de design (@theme do Tailwind)
  app/                 shell: App.tsx (providers, navegação por estado, lazy das páginas), AppHeader.tsx
  features/<feature>/  catalog, checkout, orders, account, admin
    api/               <feature>Api.ts: chamadas HTTP da feature (opcional)
    pages/             <Feature>Page.tsx (com export default): página de entrada da rota (React.lazy)
    components/        componentes visuais internos da feature (opcional)
    hooks/             use<Feature>.ts: estado local, queries e ações da feature (opcional)
    model/             tipos usados só pela feature (opcional)
  shared/
    api/               httpClient.ts, useQuery.ts (useServerQuery), sharedQueries.ts
    model/             contrato.ts (gerado do shared/openapi.yaml) e apelidos dos tipos dele + funções de domínio
    state/             contextos globais: session, cart, toast
    ui/                primitives.tsx: designTokens e componentes base
```

### 3.3 Fronteiras de importação (fiscalizadas pelo ESLint)

- Uma feature **não importa outra feature**. O que duas features precisam vai para `src/shared`.
- Uma feature **não importa de `src/app`**. Navegação e eventos chegam por props (callbacks `onIrPara...`).
- `src/shared` **não importa** de `features/` nem de `app/`.
- **`fetch` só dentro de `shared/api/httpClient.ts`**. Todo acesso HTTP passa por `httpRequest`, que centraliza a base URL, o `Authorization: Bearer`, o JSON, o `ApiError` e o retry de GET.
- Feature nova precisa entrar na lista `FEATURES` de `eslint.config.js`, senão a fronteira dela não é verificada.

### 3.4 Tipos da API

- Todo tipo que vem da API ou vai para ela sai de `src/shared/model/contrato.ts`, gerado por `npm run contrato`. Nunca edite esse arquivo nem escreva à mão uma `interface` com o formato de um dado da API.
- Para usar um tipo, crie um apelido em `src/shared/model/` (ou no `model/` da feature, se só ela usa): `export type Pedido = components['schemas']['Pedido'];`.
- Antes de entregar, `npm run contrato:conferir` precisa passar.

### 3.5 Dados e estado

- Dado do servidor: `useServerQuery(chave, fetcher, { enabled, refetchIntervalMs })`, com chave `'<feature>:<assunto>'`. Leitura usada por mais de uma feature fica em `sharedQueries`.
- Estado global de cliente só para o que é de fato global (sessão/token, carrinho, toast), em `shared/state`. O restante é estado local do componente ou hook da feature (`features/<feature>/hooks/`).
- Token em `localStorage` via `tokenStorage`.

### 3.6 UI

- Cores, fontes e superfícies saem dos tokens de `index.css` e de `designTokens`/primitivos de `shared/ui/primitives.tsx`. Não escreva hex solto nem duplique um botão ou card que já existe ali.

### 3.7 Build e orçamento

- `npm run build` = `lint` + `typecheck` + `vite build` + `check:budget`. Build quebrado em qualquer etapa não entra.
- Cada página em `features/<feature>/pages/<Feature>Page.tsx` é um chunk lazy (`React.lazy` em `App.tsx`) com orçamento Brotli em `package.json` (`bundlesize`). Página nova ganha a própria linha no orçamento.
- Nomes de arquivo e de pasta da feature em inglês (`OrdersPage.tsx`, `useOrders.ts`, `ordersApi.ts`); funções, variáveis e textos de domínio em português (`listarMeusPedidos`, `onIrParaCatalogo`).
