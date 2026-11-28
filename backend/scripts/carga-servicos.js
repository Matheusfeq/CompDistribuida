// Teste de carga do DistriCommerce (k6). Roda via backend/scripts/rodar-carga.sh.
//
// Cada usuário virtual navega como um cliente: catálogo, estoque, frete, perfil e pedidos;
// parte deles fecha compra (Saga via Kafka) e parte age como admin. Toda requisição leva a tag
// "servico", então o resumo traz tempo de resposta e taxa de erro separados por microsserviço.
//
// Perfis (variável PERFIL):
//   carga    (padrão) até 50 usuários, 1 s entre páginas: valida o RNF-4 (p95 < 300 ms na listagem)
//   estresse degraus de 250, 500, 750 e 1000 usuários, 3 a 7 s entre páginas (ritmo de uma pessoa real):
//            mostra em que degrau cada serviço começa a degradar
import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

const BASE = __ENV.BASE_URL || 'http://api-gateway:8080';
const PERFIL = __ENV.PERFIL || 'carga';
const SERVICOS = ['usuarios', 'produtos', 'pedidos', 'estoque', 'pagamentos', 'logistica'];

const PERFIS = {
  carga: {
    stages: [
      { duration: '1m', target: 10 },
      { duration: '1m', target: 50 },
      { duration: '2m', target: 50 }, // platô: 50 usuários simultâneos (RNF-4)
      { duration: '30s', target: 0 },
    ],
    pausa: () => 1,
    chanceCompra: 0.2,
    chanceLogin: 0.1,
    chanceAdmin: 0.1,
    degraus: [],
  },
  estresse: {
    stages: [
      { duration: '30s', target: 250 }, { duration: '2m', target: 250 },
      { duration: '30s', target: 500 }, { duration: '2m', target: 500 },
      { duration: '30s', target: 750 }, { duration: '2m', target: 750 },
      { duration: '30s', target: 1000 }, { duration: '2m', target: 1000 },
      { duration: '30s', target: 0 },
    ],
    pausa: () => 3 + Math.random() * 4,
    chanceCompra: 0.05,
    chanceLogin: 0.05,
    chanceAdmin: 0.02,
    degraus: [250, 500, 750, 1000],
  },
};
const perfil = PERFIS[PERFIL];
if (!perfil) throw new Error(`PERFIL desconhecido: ${PERFIL}`);

/** Degrau de carga em que a requisição aconteceu (pelo número de usuários ativos no momento). */
function degrauAtual() {
  const ativos = exec.instance.vusActive;
  return String(perfil.degraus.find((d) => ativos <= d) ?? perfil.degraus[perfil.degraus.length - 1]);
}

/** Janelas dos platôs (sem as rampas), em ms desde o início do cenário, para o relatório por degrau. */
function janelasDosPlatos() {
  const janelas = [];
  let decorrido = 0;
  for (const etapa of perfil.stages) {
    const ms = parseInt(etapa.duration, 10) * (etapa.duration.endsWith('m') ? 60000 : 1000);
    const anterior = janelas.length ? janelas[janelas.length - 1] : null;
    if (perfil.degraus.includes(etapa.target) && anterior?.degrau === etapa.target) {
      anterior.fimMs = decorrido + ms;
    } else if (perfil.degraus.includes(etapa.target)) {
      janelas.push({ degrau: etapa.target, inicioMs: decorrido + ms, fimMs: decorrido + ms });
    }
    decorrido += ms;
  }
  return janelas;
}

// Tempo do POST /pedidos até o pedido virar PAGO: atravessa Pedidos -> Estoque -> Pagamentos -> Estoque -> Pedidos
const sagaAtePago = new Trend('saga_ate_pago', true);
const sagaSemConclusao = new Counter('saga_sem_conclusao');

// O k6 só detalha no resumo as submétricas que têm threshold. "max>=0" sempre passa:
// serve só para o resumo trazer a latência e o erro de cada serviço.
const ENDPOINTS = [
  'POST /auth/login', 'GET /usuarios/me', 'GET /usuarios/me/enderecos',
  'GET /produtos', 'GET /produtos/{id}', 'GET /categorias',
  'GET /estoque', 'GET /estoque/{id}',
  'GET /pedidos/frete', 'POST /pedidos', 'GET /pedidos/{id}', 'GET /admin/pedidos',
  'GET /pagamentos/admin/transacoes', 'GET /pagamentos/admin/mock',
  'GET /logistica/admin/veiculos',
];
const porServico = {};
for (const s of SERVICOS) {
  porServico[`http_req_duration{servico:${s}}`] = ['max>=0'];
  porServico[`http_req_failed{servico:${s}}`] = ['rate>=0'];
  porServico[`http_reqs{servico:${s}}`] = ['count>=0'];
}
for (const e of ENDPOINTS) {
  porServico[`http_req_duration{endpoint:${e}}`] = ['max>=0'];
  porServico[`http_req_failed{endpoint:${e}}`] = ['rate>=0'];
}
for (const d of perfil.degraus) {
  porServico[`http_req_duration{degrau:${d}}`] = ['max>=0'];
  porServico[`http_req_failed{degrau:${d}}`] = ['rate>=0'];
  porServico[`http_reqs{degrau:${d}}`] = ['count>=0'];
  for (const s of SERVICOS) {
    porServico[`http_req_duration{servico:${s},degrau:${d}}`] = ['max>=0'];
    porServico[`http_req_failed{servico:${s},degrau:${d}}`] = ['rate>=0'];
  }
}

const metas = {
  http_req_duration: ['p(95)<2000'], // ficha de avaliação: respostas < 2 s
  http_req_failed: ['rate<0.01'],
  saga_ate_pago: ['p(95)<10000'],
};
if (PERFIL === 'carga') {
  metas['http_req_duration{endpoint:GET /produtos}'] = ['p(95)<300']; // RNF-4: listagem com 50 usuários
}

export const options = {
  scenarios: {
    clientes: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: perfil.stages,
      gracefulRampDown: '10s',
    },
  },
  thresholds: { ...porServico, ...metas },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max', 'count'],
};

function req(servico, endpoint, metodo, url, corpo, token) {
  const params = {
    headers: { 'Content-Type': 'application/json' },
    tags: { servico, endpoint, name: endpoint }, // name agrupa URLs com id num só endpoint
  };
  if (perfil.degraus.length && exec.instance.vusActive > 0) params.tags.degrau = degrauAtual();
  if (token) params.headers.Authorization = `Bearer ${token}`;
  const resposta = http.request(metodo, url, corpo ? JSON.stringify(corpo) : null, params);
  check(resposta, { [`${endpoint} 2xx`]: (r) => r.status >= 200 && r.status < 300 });
  return resposta;
}

function login(email, senha) {
  const r = req('usuarios', 'POST /auth/login', 'POST', `${BASE}/auth/login`, { email, senha });
  if (r.status !== 200) throw new Error(`login de ${email} falhou: ${r.status} ${r.body}`);
  return r.json('token');
}

export function setup() {
  const tokenAdmin = login('admin@districommerce.com', 'admin12345');
  const tokenCliente = login('cliente@districommerce.com', 'cliente12345');

  const produtos = http.get(`${BASE}/produtos?page=0&size=50`).json('content').map((p) => p.id);
  if (produtos.length === 0) throw new Error('catálogo vazio');

  // Saldo alto para a carga medir desempenho, não esgotamento de estoque
  for (const id of produtos) {
    http.put(`${BASE}/estoque/${id}`, JSON.stringify({ disponivel: 1000000 }), {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
    });
  }
  // Gateway de pagamento aprovando, para a Saga terminar em PAGO
  http.post(`${BASE}/pagamentos/admin/mock`, JSON.stringify({ modo: 'APROVAR' }), {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
  });

  // O cenário começa logo depois do setup: o relatório usa isto para recortar os platôs no Prometheus
  return { tokenAdmin, tokenCliente, produtos, perfil: PERFIL, inicioCenarioMs: Date.now(), platos: janelasDosPlatos() };
}

const ENDERECO = {
  cep: '60115000', logradouro: 'Av. Santos Dumont', numero: '100', complemento: null,
  bairro: 'Aldeota', cidade: 'Fortaleza', uf: 'CE',
};

function sortear(lista) {
  return lista[Math.floor(Math.random() * lista.length)];
}

function fecharCompra(data) {
  const itens = [];
  const qtdItens = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < qtdItens; i++) {
    // às vezes compra no atacado (quantidade alta)
    const quantidade = Math.random() < 0.3 ? 12 : 1 + Math.floor(Math.random() * 3);
    itens.push({ produtoId: sortear(data.produtos), quantidade });
  }
  const r = req('pedidos', 'POST /pedidos', 'POST', `${BASE}/pedidos`, { enderecoEntrega: ENDERECO, itens }, data.tokenCliente);
  if (r.status !== 201) return;

  // 1 em cada 4 compras acompanha a Saga até o fim (consulta a cada 500 ms, até 20 s)
  if (Math.random() < 0.25) {
    const pedidoId = r.json('id');
    const inicio = Date.now();
    while (Date.now() - inicio < 20000) {
      sleep(0.5);
      const p = req('pedidos', 'GET /pedidos/{id}', 'GET', `${BASE}/pedidos/${pedidoId}`, null, data.tokenCliente);
      const status = p.status === 200 ? p.json('status') : null;
      if (status && status !== 'PENDENTE') {
        if (status === 'PAGO') sagaAtePago.add(Date.now() - inicio);
        return;
      }
    }
    sagaSemConclusao.add(1);
  }
}

export default function (data) {
  const produtoId = sortear(data.produtos);

  // Navegação do cliente
  req('produtos', 'GET /produtos', 'GET', `${BASE}/produtos?page=0&size=12&sort=nome,asc`);
  req('produtos', 'GET /produtos/{id}', 'GET', `${BASE}/produtos/${produtoId}`);
  req('produtos', 'GET /categorias', 'GET', `${BASE}/categorias`);
  req('estoque', 'GET /estoque', 'GET', `${BASE}/estoque`);
  req('estoque', 'GET /estoque/{id}', 'GET', `${BASE}/estoque/${produtoId}`);
  req('pedidos', 'GET /pedidos/frete', 'GET', `${BASE}/pedidos/frete?cep=60115000`);
  req('usuarios', 'GET /usuarios/me', 'GET', `${BASE}/usuarios/me`, null, data.tokenCliente);
  req('usuarios', 'GET /usuarios/me/enderecos', 'GET', `${BASE}/usuarios/me/enderecos`, null, data.tokenCliente);

  // Login é caro de propósito (BCrypt)
  if (Math.random() < perfil.chanceLogin) login('cliente@districommerce.com', 'cliente12345');

  if (Math.random() < perfil.chanceCompra) fecharCompra(data);

  // Um admin olhando o painel
  if (Math.random() < perfil.chanceAdmin) {
    req('pedidos', 'GET /admin/pedidos', 'GET', `${BASE}/admin/pedidos`, null, data.tokenAdmin);
    req('pagamentos', 'GET /pagamentos/admin/transacoes', 'GET', `${BASE}/pagamentos/admin/transacoes`, null, data.tokenAdmin);
    req('pagamentos', 'GET /pagamentos/admin/mock', 'GET', `${BASE}/pagamentos/admin/mock`, null, data.tokenAdmin);
    req('logistica', 'GET /logistica/admin/veiculos', 'GET', `${BASE}/logistica/admin/veiculos`, null, data.tokenAdmin);
  }

  sleep(perfil.pausa()); // tempo de "leitura" do usuário entre páginas
}

export function handleSummary(data) {
  // Os tokens do setup não vão para o arquivo
  const { tokenAdmin, tokenCliente, ...setupSemSegredos } = data.setup_data || {};
  return {
    stdout: textSummary(data, { indent: ' ', enableColors: false }),
    [`/brutos/resumo-k6-${PERFIL}.json`]: JSON.stringify({ ...data, setup_data: setupSemSegredos }, null, 2),
  };
}
