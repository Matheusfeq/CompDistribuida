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
