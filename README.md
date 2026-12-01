# DistriCommerce

E-commerce distribuído da disciplina de Sistemas Distribuídos (Varejo & Atacado).
- **Fase 1 (Semanas 1 e 2)**: serviços de **Usuários** e **Produtos** em Java 21 + Spring Boot, PostgreSQL, Docker e Kubernetes (minikube).
- **Fase 2 (Semanas 3 e 4)**: evolução do **Catálogo de Preços** (`1 = VAREJO`, `2 = ATACADO` + `qt_atacado`), **API Gateway** (`:8080`), serviços da Saga coreografada via **Apache Kafka** (**Pedidos**, **Estoque**, **Pagamentos**) e **Frontend** básico em React + Vite + Tailwind (`:3000`).
- **Fase 3 (Semanas 5 e 6)**: **Circuit Breaker e resiliência** (Resilience4j em `Pedidos → Produtos` e `Pagamentos → Gateway`, retry com DLT e idempotência nos consumidores Kafka), **pagamento assíncrono** com gateway externo simulado e **logística com IoT via MQTT** (serviço `logistica`, broker Mosquitto e caminhões simulados). No catálogo: carga de produtos por CSV e SKU imutável.

Documentação:
- Glossário do domínio: [GLOSSARY.md](GLOSSARY.md)
- Contrato da API (OpenAPI): [shared/openapi.yaml](shared/openapi.yaml)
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
    pagamentos/   cobrança assíncrona (worker + circuit breaker) e reembolso  porta 8085
    logistica/    entregas: ponte Kafka <-> MQTT com os veículos IoT  porta 8086
    gateway-pagamento/  gateway de pagamento externo simulado     porta 8087
  iot-simulador/  caminhões de entrega simulados (Python + MQTT)
  infra/
    postgres/init.sh   cria um usuário e um schema isolado por serviço
    mosquitto/         configuração do broker MQTT                porta 1883
    k8s/               manifests do minikube
  scripts/        k8s-deploy.sh
frontend/         SPA React + Vite + Tailwind + clsx                  porta 3000
shared/           openapi.yaml: contrato da API entre backend e frontend (ver shared/README.md)
docker-compose.yml
.env.example      modelo das variáveis, já com as chaves RSA do JWT de desenvolvimento
relatorios/       CSVs dos testes unitários, de carga e de estresse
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

Se estiver atualizando a partir do volume das Semanas 3 e 4 e quiser **manter os dados**, crie só o schema novo da Logística antes de subir o resto:

```bash
docker compose --env-file .env.local up -d postgres
docker compose --env-file .env.local exec -T postgres psql -U postgres -d districommerce \
  -c "CREATE ROLE logistica_svc LOGIN PASSWORD 'logistica_dev'" \
  -c "CREATE SCHEMA logistica AUTHORIZATION logistica_svc"
docker compose --env-file .env.local up -d --build
```

- **Frontend**: `http://localhost:3000`
- **API Gateway**: `http://localhost:8080`
- **Kafka UI**: `http://localhost:8090`. Em *Topics*, abra `pedidos-events`, `estoque-events`, `pagamentos-events` ou `logistica-events` e veja em *Messages* cada evento da Saga com o JSON completo. Mensagens que falharam 3 vezes ficam nos tópicos `<tópico>-dlt`.
- **Circuit breakers**: `http://localhost:8083/actuator/circuitbreakers` (Pedidos → Produtos) e `http://localhost:8085/actuator/circuitbreakers` (Pagamentos → Gateway). O estado do segundo também aparece em *Admin → Gerenciar Pagamentos*.
- **MQTT**: broker em `localhost:1883`. Para ver os caminhões ao vivo: `docker compose exec mosquitto mosquitto_sub -t 'districommerce/veiculos/#' -v`.
- **Mailpit** (e-mails de teste): `http://localhost:8025`. Os e-mails de confirmação de cadastro e de redefinição de senha chegam aqui; nada sai para a internet.
- **ADMIN inicial**: `admin@districommerce.com` / `admin12345`
- **CLIENTE inicial**: `cliente@districommerce.com` / `cliente12345` (já com endereço padrão cadastrado)

## Rotas principais (via API Gateway `:8080`)

| Método | Rota | Acesso |
|---|---|---|
| POST | `/auth/cadastro`, `/auth/cadastro/fornecedor`, `/auth/login` | público |
| POST | `/auth/confirmar-email`, `/auth/reenviar-confirmacao`, `/auth/recuperar-senha`, `/auth/redefinir-senha` | público |
| GET / PUT / DELETE | `/usuarios/me` (DELETE anonimiza a conta, pede a senha) | logado |
| GET | `/usuarios/me/dados` (exporta perfil e endereços) | logado |
| GET / POST / DELETE | `/usuarios/me/enderecos` | logado |
| GET | `/produtos`, `/produtos/{id}`, `/categorias` | público |
| POST / PUT / DELETE | `/produtos`, `/produtos/{id}`, `/categorias` | ADMIN |
| GET | `/estoque`, `/estoque/{produtoId}` | público |
| PUT | `/estoque/{produtoId}` | ADMIN |
| GET | `/pedidos/frete?cep=60115000` | público |
| POST / GET | `/pedidos`, `/pedidos/{id}` | logado |
| GET / POST | `/admin/pedidos`, `/admin/pedidos/{id}/envio`, `/admin/pedidos/{id}/entrega` | ADMIN |
| POST | `/produtos/importacao` (CSV, `multipart/form-data`) | ADMIN |
| GET / POST | `/pagamentos/admin/mock` (modo do gateway e estado do circuito) | ADMIN |
| GET | `/logistica/entregas/{pedidoId}` | dono do pedido ou ADMIN |
| GET | `/logistica/admin/veiculos` | ADMIN |

## Demonstração das Semanas 5 e 6

1. **Pagamento assíncrono**: faça um pedido. Ele aparece como *Processando compra* e vira *Pagamento aprovado* alguns segundos depois, quando o worker de Pagamentos recebe a resposta do gateway.
2. **Circuit breaker no pagamento**: em *Admin → Gerenciar Pagamentos*, escolha **Fora do ar** e faça 2 ou 3 pedidos. O circuito vai para `OPEN` e as transações ficam `PENDENTE` sem chamar o gateway. Volte para **Aprovar**: depois de 20s o circuito passa para `HALF_OPEN` e `CLOSED`, e as cobranças pendentes são aprovadas sozinhas.
3. **Circuit breaker no checkout**: `docker compose stop produtos` e tente comprar. As primeiras tentativas esperam o retry; depois o checkout responde 503 na hora. `docker compose start produtos` e, 15s depois, o checkout volta.
4. **IoT**: em *Gerenciar Pedidos*, despache um pedido pago. Em *Minhas compras*, clique em *Acompanhar entrega* e veja o caminhão andar. Em cerca de 60s ele confirma a entrega e o pedido vira *Entregue* sem clique do admin.
5. **Last Will**: `docker compose kill iot-simulador`. Em *Gerenciar Pedidos*, a frota fica `OFFLINE`. `docker compose start iot-simulador` traz de volta.
6. **DLT**: publique uma mensagem inválida em `pedidos-events` pelo Kafka UI. Ela aparece em `pedidos-events-dlt`, com o motivo nos headers.
7. **Carga por CSV**: em *Gerenciar Itens*, *Baixar modelo CSV* e depois *Importar CSV*. As linhas com erro voltam num relatório com o número da linha e o motivo.

## Perfil Fornecedor, e-mails (Mailpit) e dados pessoais

1. **Cadastro com confirmação**: em *Criar conta*, escolha *Cliente* ou *Fornecedor*. A conta só entra depois de confirmar o e-mail: abra `http://localhost:8025`, abra a mensagem e clique no link. Login antes disso responde *Confirme seu e-mail*, com a opção de reenviar o link. As contas semeadas e as que já existiam no banco continuam confirmadas.
2. **Fornecedor**: entra, vê e edita os próprios dados em *Minha conta* (o papel aparece no selo ao lado do nome). Não tem acesso às rotas de ADMIN.
3. **Esqueci minha senha**: na tela de login, informe o e-mail; o link chega no Mailpit e leva à tela de nova senha.
4. Os links valem uma única vez: confirmação por 24 h e redefinição por 30 min (`EMAIL_CONFIRMACAO_HORAS`, `EMAIL_RECUPERACAO_MINUTOS`). O banco guarda só o hash SHA-256 do token. Pedir um link novo invalida o anterior. Redefinir a senha pelo link também confirma o e-mail.
5. **Troca de e-mail ou senha** em *Minha conta* exige a senha atual. O e-mail novo precisa ser confirmado pelo link enviado a ele antes do próximo login, e os links ainda não usados do e-mail anterior deixam de valer.
6. **Privacidade (LGPD)**: em *Minha conta*, o quadro *Privacidade e seus dados* descreve os dados guardados, baixa o perfil e os endereços em JSON e exclui a conta (com a senha atual).

Limitações conhecidas (não é uma declaração de conformidade com a LGPD):
- A exclusão anonimiza nome e e-mail, invalida a senha e apaga os endereços **só no serviço de Usuários**. Pedidos, pagamentos e entregas já feitos (inclusive a cópia do endereço gravada no pedido) não são alterados.
- A exportação cobre só o que o serviço de Usuários guarda; os pedidos continuam em *Minhas compras*.
- O projeto não tem revogação de token. Depois de excluir a conta, o serviço de Usuários recusa o JWT antigo (404 em `/usuarios/me/**`), mas os demais serviços ainda o aceitam até expirar (120 min). Depois de redefinir ou trocar a senha, o JWT já emitido continua válido até expirar.
- Não há limite de envios em `/auth/reenviar-confirmacao` e `/auth/recuperar-senha`: alguém pode disparar vários e-mails para um mesmo endereço.
- O aviso de privacidade descreve o funcionamento técnico do sistema; não é uma política jurídica.
- **Kubernetes pendente**: o Mailpit e as variáveis de e-mail (`MAIL_HOST`, `MAIL_PORT`, `FRONTEND_URL`) estão só no `docker-compose.yml`. No minikube o serviço de Usuários sobe, mas os e-mails não são entregues (a falha de envio só vai para o log).
