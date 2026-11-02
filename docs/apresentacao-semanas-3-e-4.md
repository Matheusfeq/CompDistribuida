# Apresentação Semanas 3 e 4 — DistriCommerce (Roteiro de até 15 minutos)

> **Objetivo da entrega**: demonstrar o **API Gateway**, a evolução do **Catálogo Varejo & Atacado**, o **Frontend** em arquitetura modular por features e a **Saga Coreografada via Apache Kafka** integrando **Pedidos**, **Estoque** e **Pagamentos**.

---

## Preparação antes de começar (1 minuto antes da fala)

1. Subir todos os contêineres:
   ```bash
   docker compose up -d
   ```
2. Deixar aberto no navegador:
   - **Loja / Frontend**: http://localhost:3000
   - **Slides HTML (opcional)**: abrir `docs/apresentacao-semanas-3-e-4.html` em outra aba (`F` para tela cheia).
3. Deixar **um terminal aberto** escutando os 3 tópicos do Kafka ao vivo (mostra a chave `pedido_id` e o JSON completo na hora do clique):
   ```bash
   docker exec -it districommerce-kafka-1 /opt/kafka/bin/kafka-console-consumer.sh \
     --bootstrap-server localhost:9092 \
     --include "pedidos-events|estoque-events|pagamentos-events" \
     --property print.topic=true \
     --property print.key=true \
     --property key.separator=" | KEY="
   ```

---

## Cronograma da Apresentação (14 min + 1 min de folga)

| Bloco | Tempo | Tema |
|---|---|---|
| **1. Arquitetura Geral & API Gateway** | `00:00 – 02:00` (2 min) | 6 microsserviços, isolamento por schema no Postgres, JWT RS256 e Gateway `:8080` |
| **2. Catálogo Varejo/Atacado & Frontend** | `02:00 – 04:00` (2 min) | Tabela `catalogo_precos` (`1`/`2`), `qt_atacado` e SPA React organizada por features |
| **3. Topologia Kafka & Envelope JSON** | `04:00 – 06:30` (2m30s) | Saga coreografada, 3 tópicos, partição por `pedido_id` e formato das mensagens |
| **4. Demo ao Vivo — 4 Casos de Uso Kafka** | `06:30 – 12:30` (6 min) | Caminho feliz (atacado), recusa de pagamento + estorno de reserva, falta de estoque e expedição |
| **5. Garantias Atuais & Próxima Entrega** | `12:30 – 14:00` (1m30s) | Atomicidade SQL, compensações e o que entra nas Semanas 5–6 (Outbox, idempotência, Resilience4j) |

---

## Bloco 1 (`00:00 – 02:00`) — Arquitetura Distribuída e API Gateway

### O que falar
- Evoluímos da Fase 1 (`usuarios` e `produtos`) para **6 microsserviços independentes** em Java 21 + Spring Boot 3.5, um broker **Apache Kafka 3.9 (modo KRaft, sem ZooKeeper)**, **PostgreSQL 16** e o **Frontend React**.
- **Isolamento de dados real**: cada serviço possui seu **próprio usuário e schema** no PostgreSQL (`usuarios`, `catalogo`, `pedidos`, `estoque`, `pagamentos`), **sem foreign keys entre schemas**.
- **API Gateway (`:8080`)**: ponto único de entrada para o Frontend (`:3000`). Centraliza CORS, roteamento e **validação na borda do JWT RS256** usando apenas a chave pública RSA (`jwt-public.pem`), enquanto somente `usuarios` detém a chave privada (`jwt-private.pem`) para assinar tokens.

```mermaid
flowchart LR
    FE["Frontend React (:3000)"] --> GW["API Gateway (:8080)<br/>CORS + JWT RS256"]
    GW --> USR["Usuários (:8081)<br/>schema: usuarios"]
    GW --> PRD["Produtos (:8082)<br/>schema: catalogo"]
    GW --> PED["Pedidos (:8083)<br/>schema: pedidos"]
    GW --> EST["Estoque (:8084)<br/>schema: estoque"]
    GW --> PAG["Pagamentos (:8085)<br/>schema: pagamentos"]

    PED -- "REST síncrono<br/>GET /produtos/{id}" --> PRD

    PED <-->|"pedidos-events"| KFK[("Apache Kafka (:9092)<br/>KRaft • JSON")]
    EST <-->|"estoque-events"| KFK
    PAG <-->|"pagamentos-events"| KFK
```

---

## Bloco 2 (`02:00 – 04:00`) — Catálogo Varejo/Atacado e Frontend Modular

### O que falar
- **Regra de negócio do Catálogo ([ADR 0001](adr/0001-precificacao-varejo-atacado-em-produtos.md))**:
  - Substituímos o preço único por uma tabela dedicada `catalogo.catalogo_precos (produto_id, tipo, preco)`, onde `tipo = 1` é **VAREJO** e `tipo = 2` é **ATACADO**.
  - Na tabela `catalogo.produtos`, adicionamos `qt_atacado` (`>= 2` ou `NULL` quando o item só vende no varejo) e `imagem_url`.
  - No fechamento do pedido, `Pedidos` consulta `GET /produtos/{id}` de forma síncrona: se `quantidade >= qt_atacado`, **todas as unidades daquele item** recebem o preço de atacado (`tipo = 2`) e o pedido grava um **snapshot imutável** (`nome_produto`, `imagem_url`, `tipo_preco`, `preco_unitario` e `endereco_entrega` em JSONB).
- **Frontend (`frontend/`)**:
  - Estruturado por domínio/feature (`src/app`, `src/features/{catalog,checkout,orders,account,admin}`, `src/shared`), com **code-splitting por rota** (`React.lazy`), regras de fronteira no **ESLint** impedindo acoplamento entre features e verificação automática de **orçamento de bundle Brotli** no build Docker.

---

## Bloco 3 (`04:00 – 06:30`) — Topologia Kafka e Anatomia das Mensagens

### O que falar
- Adotamos **Saga Coreografada** ([ADR 0002](adr/0002-saga-coreografada-com-kafka-json.md)): nenhum serviço comanda os demais por chamadas RPC em cascata. Cada serviço reage aos fatos publicados no Kafka e publica o próximo fato do seu domínio.
- **Tópicos e Particionamento**:
  - 3 tópicos com 3 partições cada: `pedidos-events`, `estoque-events` e `pagamentos-events`.
  - **Chave da mensagem (`key`) = `pedido_id`**: garante que todos os eventos de um mesmo pedido caiam sempre na mesma partição e sejam processados em ordem para cada *consumer group* (`pedidos-group`, `estoque-group`, `pagamentos-group`).
- **Envelope JSON padronizado** em todos os eventos:

```json
{
  "event_id": "d8f29c4a-6b1e-4d3a-9c71-82e1f04a5b11",
  "tipo": "NomeDoEvento",
  "versao": 1,
  "ocorrido_em": "2026-11-02T02:10:00.120Z",
  "pedido_id": "9f48e210-3c91-4a7b-b812-0c5e91a4d702",
  "payload": {}
}
```

| Tópico | Produtor | Eventos Publicados | Consumidores |
|---|---|---|---|
| `pedidos-events` | `pedidos` | `PedidoCriado`, `PedidoCancelado`, `PedidoEnviado`, `PedidoEntregue` | `estoque-group`, `pagamentos-group` |
| `estoque-events` | `estoque` | `EstoqueReservado`, `EstoqueIndisponivel`, `EstoqueConfirmado` | `pagamentos-group`, `pedidos-group` |
| `pagamentos-events` | `pagamentos` | `PagamentoAprovado`, `PagamentoFalhou`, `PagamentoReembolsado` | `estoque-group`, `pedidos-group` |

---

## Bloco 4 (`06:30 – 12:30`) — Os 4 Casos de Uso com Corpo das Mensagens Kafka

---

### Caso 1 (`06:30 – 08:15`) — Compra Aprovada com Atacado (Caminho Feliz)

**Como demonstrar na tela**:
1. Em **Entrar**, clicar em **Entrar como Cliente** (`cliente@districommerce.com`, já vem com CEP `60811905` → frete R\$ 40,00 / 6 dias úteis).
2. Adicionar o **Notebook Pro 14** (`qt_atacado = 5`, Varejo R\$ 1.899,90 → Atacado R\$ 1.699,90) ao carrinho, subir a quantidade para **5 unidades** no carrinho (mostrar a economia de R\$ 1.000,00 aplicada automaticamente) e clicar em **Finalizar compra**.
3. Mostrar no terminal do Kafka as **4 mensagens encadeadas** em milissegundos e, na tela **Minhas compras**, o status mudando de `Processando compra` (`PENDENTE`) para `Pagamento aprovado` (`PAGO`).

```mermaid
sequenceDiagram
    actor C as Cliente
    participant P as Pedidos (:8083)
    participant E as Estoque (:8084)
    participant G as Pagamentos (:8085)

    C->>P: POST /pedidos (5x Notebook -> tipo_preco = 2 ATACADO)
    Note over P: Grava pedido PENDENTE
    P--)E: [pedidos-events] PedidoCriado
    Note over E: UPDATE itens SET disponivel = disponivel - 5 WHERE disponivel >= 5<br/>Cria reserva RESERVADO (TTL 15 min)
    E--)G: [estoque-events] EstoqueReservado
    Note over G: Cobra no gateway mock -> transação APROVADO
    G--)E: [pagamentos-events] PagamentoAprovado
    Note over E: Reserva RESERVADO -> CONFIRMADO
    E--)P: [estoque-events] EstoqueConfirmado
    Note over P: Pedido PENDENTE -> PAGO
```

**Corpo real das 4 mensagens no Kafka**:

1. **`pedidos-events` → `PedidoCriado`**
   ```json
   {
     "event_id": "31a9c0e4-...",
     "tipo": "PedidoCriado",
     "versao": 1,
     "ocorrido_em": "2026-11-02T02:11:04.112Z",
     "pedido_id": "9f48e210-...",
     "payload": {
       "usuario_id": "02614899-4224-4905-a049-1f6817d7ab04",
       "valor_total": 8539.50,
       "frete_valor": 40.00,
       "itens": [
         {
           "produto_id": "22222222-0000-0000-0000-000000000001",
           "quantidade": 5,
           "tipo_preco": 2,
           "preco_unitario": 1699.90
         }
       ]
     }
   }
   ```
2. **`estoque-events` → `EstoqueReservado`**
   ```json
   {
     "event_id": "58b2d1f0-...",
     "tipo": "EstoqueReservado",
     "versao": 1,
     "ocorrido_em": "2026-11-02T02:11:04.145Z",
     "pedido_id": "9f48e210-...",
     "payload": {
       "valor_total": 8539.50,
       "reserva_expira_em": "2026-11-02T02:26:04.140Z"
     }
   }
   ```
3. **`pagamentos-events` → `PagamentoAprovado`**
   ```json
   {
     "event_id": "74e0a912-...",
     "tipo": "PagamentoAprovado",
     "versao": 1,
     "ocorrido_em": "2026-11-02T02:11:04.178Z",
     "pedido_id": "9f48e210-...",
     "payload": {
       "transacao_id": "4e81b7c0-...",
       "valor": 8539.50
     }
   }
   ```
4. **`estoque-events` → `EstoqueConfirmado`**
   ```json
   {
     "event_id": "91c4f823-...",
     "tipo": "EstoqueConfirmado",
     "versao": 1,
     "ocorrido_em": "2026-11-02T02:11:04.205Z",
     "pedido_id": "9f48e210-...",
     "payload": {}
   }
   ```

---

### Caso 2 (`08:15 – 09:45`) — Pagamento Recusado e Compensação Automática do Estoque

**Como demonstrar na tela**:
1. Entrar como **Admin** → no card **Simulador de pagamentos**, clicar em **Simular recusa** (anotar o estoque atual de um produto, ex.: `45`).
2. Entrar como **Cliente**, adicionar 1 unidade ao carrinho e clicar em **Finalizar compra**.
3. Observar o pedido ir para **Cancelada (`pagamento falhou`)** e mostrar no Admin que o **estoque voltou intacto para `45`** graças à compensação via `PedidoCancelado`! (Voltar o simulador para **Voltar a aprovar**).

```mermaid
sequenceDiagram
    participant P as Pedidos (:8083)
    participant E as Estoque (:8084)
    participant G as Pagamentos (:8085)

    P--)E: [pedidos-events] PedidoCriado
    Note over E: Decrementa saldo (-1) e cria reserva RESERVADO
    E--)G: [estoque-events] EstoqueReservado
    Note over G: Mock configurado para recusar -> transação RECUSADO
    G--)P: [pagamentos-events] PagamentoFalhou
    Note over P: Pedido PENDENTE -> CANCELADO (PAGAMENTO_FALHOU)
    P--)E: [pedidos-events] PedidoCancelado
    P--)G: [pedidos-events] PedidoCancelado
    Note over E: Compensação: reserva RESERVADO -> LIBERADO<br/>Devolve +1 ao saldo disponível!
```

**Mensagens-chave da falha e compensação**:

- **`pagamentos-events` → `PagamentoFalhou`**
  ```json
  {
    "event_id": "a72d109c-...",
    "tipo": "PagamentoFalhou",
    "versao": 1,
    "ocorrido_em": "2026-11-02T02:13:20.090Z",
    "pedido_id": "c2019b44-...",
    "payload": {
      "transacao_id": "7d19a4f3-...",
      "motivo": "PAGAMENTO_RECUSADO_PELO_GATEWAY"
    }
  }
  ```
- **`pedidos-events` → `PedidoCancelado`** *(único gatilho oficial de compensação da Saga)*
  ```json
  {
    "event_id": "b83e210d-...",
    "tipo": "PedidoCancelado",
    "versao": 1,
    "ocorrido_em": "2026-11-02T02:13:20.118Z",
    "pedido_id": "c2019b44-...",
    "payload": {
      "motivo": "PAGAMENTO_FALHOU",
      "cancelado_em": "2026-11-02T02:13:20.117Z"
    }
  }
  ```

---

### Caso 3 (`09:45 – 11:15`) — Estoque Insuficiente (Pré-Pagamento, sem cobrança)

**Como demonstrar na tela**:
1. Como **Cliente**, colocar 1 produto no carrinho.
2. Como **Admin**, clicar em **Editar** nesse produto, alterar **Estoque disponível** para `0` e salvar.
3. Voltar para **Cliente** e clicar em **Finalizar compra**: `Pedidos` cria o pedido `PENDENTE` (pois `Pedidos` não conhece estoque diretamente — respeito às fronteiras de microsserviços!), mas o `Estoque` rejeita atomicamente no SQL (`WHERE disponivel >= :qtd`) e o pedido muda para **Cancelada (`estoque indisponivel`)** sem acionar cobrança.

```mermaid
sequenceDiagram
    participant P as Pedidos (:8083)
    participant E as Estoque (:8084)
    participant G as Pagamentos (:8085)

    P--)E: [pedidos-events] PedidoCriado
    Note over E: UPDATE ... WHERE disponivel >= qtd afeta 0 linhas<br/>Rollback transacional local
    E--)P: [estoque-events] EstoqueIndisponivel (PRE_PAGAMENTO)
    Note over P: Pedido PENDENTE -> CANCELADO (ESTOQUE_INDISPONIVEL)
    P--)G: [pedidos-events] PedidoCancelado
    Note over G: Registra em cancelamentos_recebidos (nenhuma cobrança feita)
```

**Mensagem de rejeição publicada pelo Estoque**:

- **`estoque-events` → `EstoqueIndisponivel`**
  ```json
  {
    "event_id": "e41f882a-...",
    "tipo": "EstoqueIndisponivel",
    "versao": 1,
    "ocorrido_em": "2026-11-02T02:15:42.301Z",
    "pedido_id": "f0912a87-...",
    "payload": {
      "momento": "PRE_PAGAMENTO",
      "itens": [
        {
          "produto_id": "22222222-0000-0000-0000-000000000002",
          "solicitado": 1,
          "disponivel": 0
        }
      ]
    }
  }
  ```

---

### Caso 4 (`11:15 – 12:30`) — Expedição, Entrega e Caso de Borda (Reembolso Pós-Pagamento)

**Como demonstrar na tela**:
1. Em **Admin → Vendas e expedição**, localizar o pedido `Pagamento aprovado` (`PAGO`) do Caso 1, preencher o código de rastreio (ex.: `BR987654321CE`) e clicar em **Despachar** → status vira `Em transporte` (`ENVIADO`) + evento `PedidoEnviado`.
2. Clicar em **Confirmar entrega** → status vira `Entregue` (`ENTREGUE`) + evento `PedidoEntregue`, refletido imediatamente em **Minhas compras** do cliente.
3. **Destaque arquitetural rápido (20 s)**: se um pagamento demorar mais que o TTL de 15 min da reserva (`EXPIRADO`) e outro cliente tiver comprado a última unidade nesse intervalo, o `Estoque` falha na re-reserva e emite `EstoqueIndisponivel` com `"momento": "POS_PAGAMENTO"` → `Pedidos` emite `PedidoCancelado` → `Pagamentos` estorna a transação `APROVADO` para `REEMBOLSADO` e emite **`PagamentoReembolsado`** (`pedidos.reembolsado_em` exibe *"Estorno realizado"* na tela do cliente).

**Mensagens de logística e estorno**:
```json
// [pedidos-events] PedidoEnviado
{
  "event_id": "19d0c411-...",
  "tipo": "PedidoEnviado",
  "versao": 1,
  "ocorrido_em": "2026-11-02T02:17:10.000Z",
  "pedido_id": "9f48e210-...",
  "payload": {
    "codigo_rastreio": "BR987654321CE",
    "enviado_em": "2026-11-02T02:17:10.000Z"
  }
}

// [pagamentos-events] PagamentoReembolsado (compensação pós-pagamento)
{
  "event_id": "66a1e309-...",
  "tipo": "PagamentoReembolsado",
  "versao": 1,
  "ocorrido_em": "2026-11-02T02:28:00.000Z",
  "pedido_id": "9f48e210-...",
  "payload": {
    "transacao_id": "4e81b7c0-...",
    "valor": 8539.50,
    "reembolsado_em": "2026-11-02T02:28:00.000Z"
  }
}
```

---

## Bloco 5 (`12:30 – 14:00`) — Garantias Atuais e Próximos Passos (Semanas 5 e 6)

### O que já está protegido hoje
- **Contra *overselling* no banco**: decremento atômico `UPDATE estoque.itens SET disponivel = disponivel - :qtd WHERE produto_id = :id AND disponivel >= :qtd` + constraint `CHECK (disponivel >= 0)`.
- **Contra corrida entre expiração de reserva e confirmação**: `UPDATE` condicional por status (`WHERE id = :id AND status = 'RESERVADO'`).
- **Contra cobrança de pedido já cancelado**: tabela local `pagamentos.cancelamentos_recebidos` consultada antes e durante a cobrança, mantendo isolamento total de schemas.
- **Ordenação de eventos por pedido**: `pedido_id` como chave de partição nos 3 tópicos Kafka.

### O que entra na próxima entrega (Tolerância a Falhas & Observabilidade)
- **Transactional Outbox** nos produtores (evitar perda de evento caso o broker caia logo após o commit no Postgres).
- **Tabela `eventos_processados (event_id)`** em todos os consumidores para idempotência estrita *at-least-once*.
- **Resilience4j** (Circuit Breaker, Timeout e Retry) na chamada síncrona `Pedidos → Produtos`.
- **Observabilidade e Testes de Carga** (Prometheus/Grafana, logs estruturados e HPA no Kubernetes).
