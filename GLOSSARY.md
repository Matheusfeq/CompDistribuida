# DistriCommerce

Plataforma de comércio eletrônico com suporte a vendas no varejo e no atacado, cobrindo gestão de catálogo, processamento de pedidos, controle de estoque e pagamentos.

## Linguagem

### Catálogo e Precificação

**Catálogo**:
Conjunto de Produtos ativos e Categorias disponíveis para consulta e compra na loja.
_Evitar_: Vitrine, lista de preços

**Produto**:
Item comercializável identificado por um código SKU único, com regras próprias de precificação e disponibilidade.
_Evitar_: Mercadoria, artigo

**Categoria**:
Classificação hierárquica utilizada para organizar Produtos no Catálogo.
_Evitar_: Departamento, seção

**Modalidade de Preço**:
Regime comercial aplicado à venda de um Produto, dividido entre Varejo (venda padrão) e Atacado (venda em volume).
_Evitar_: Tipo de catálogo, faixa de desconto

**Tabela de Preço**:
Valor unitário vigente de um Produto para uma determinada Modalidade de Preço.
_Evitar_: Catálogo de preço, preço base

**Quantidade Mínima de Atacado**:
Quantidade mínima de unidades de um mesmo Produto em um Pedido a partir da qual todas as unidades desse item passam a ser cobradas pela Modalidade de Preço de Atacado.
_Evitar_: Gatilho de atacado, lote mínimo

### Identidade e Acesso

**Cliente**:
Pessoa cadastrada que consulta o Catálogo, mantém Endereços de Entrega e realiza Pedidos.
_Evitar_: Comprador, conta, consumidor

**Administrador**:
Usuário com permissão para gerir o Catálogo, ajustar saldos de estoque e registrar o envio e a entrega de Pedidos.
_Evitar_: Operador, lojista, gerente

### Pedidos, Estoque e Pagamentos

**Pedido**:
Solicitação formal de compra feita por um Cliente, composta por um ou mais Itens de Pedido, um Endereço de Entrega e um Frete.
_Evitar_: Compra, ordem, venda

**Item de Pedido**:
Registro de um Produto dentro de um Pedido que preserva o nome, a quantidade, a Modalidade de Preço aplicada e o preço unitário vigentes no momento da compra.
_Evitar_: Linha de compra, produto do carrinho

**Reserva de Estoque**:
Bloqueio temporário de unidades disponíveis de um Produto destinado a assegurar o atendimento de um Pedido em andamento.
_Evitar_: Alocação, retenção

**Transação de Pagamento**:
Registro de cobrança ou reembolso do valor total de um Pedido junto ao processador de pagamentos.
_Evitar_: Fatura, boleto, cobrança

**Gateway de Pagamento**:
Processador de pagamentos externo ao DistriCommerce, chamado pelo serviço de Pagamentos para aprovar ou recusar a cobrança de uma Transação de Pagamento. Neste projeto é simulado.
_Evitar_: Adquirente, maquininha

**Tentativa de Cobrança**:
Chamada ao Gateway de Pagamento para uma Transação de Pagamento pendente. Falhas técnicas geram nova tentativa com espera crescente, até o limite que recusa a transação.
_Evitar_: Retry de pagamento, reprocessamento

### Logística

**Entrega**:
Transporte de um Pedido enviado até o Endereço de Entrega, feito por um Veículo e acompanhado pelo Cliente até a confirmação de chegada.
_Evitar_: Remessa, frete (Frete é o valor cobrado)

**Veículo**:
Caminhão de entrega com dispositivo IoT que recebe Despachos e informa sua posição e situação (online ou offline).
_Evitar_: Motorista, entregador, dispositivo

**Despacho**:
Ordem enviada a um Veículo para iniciar a Entrega de um Pedido.
_Evitar_: Rota, ordem de serviço

**Leitura**:
Registro de telemetria enviado por um Veículo durante a Entrega, com posição geográfica, temperatura do baú e horário.
_Evitar_: Ping, sinal, evento de GPS
