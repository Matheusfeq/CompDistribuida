// Carga do teste de tolerância a falhas (k6). Roda via backend/scripts/rodar-tolerancia-falhas.sh.
//
// 20 usuários navegando e comprando de forma constante enquanto o script de fora injeta uma falha.
// Os momentos da falha chegam como epoch (segundos) por variável de ambiente, e cada requisição
// leva duas tags: "fase" (antes, falha, recuperacao, final) e "janela" (blocos desde o início).
// Assim o resumo mostra o erro e a latência em cada fase e a linha do tempo da queda e da volta.
// A janela tem 5 s (JANELA_S).
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://api-gateway:8080';
const CENARIO = __ENV.CENARIO || 'sem-nome';
const T0 = Number(__ENV.T0); // início do cenário (epoch, s)
const T_FALHA = Number(__ENV.T_FALHA); // falha injetada
const T_RESTAURA = Number(__ENV.T_RESTAURA); // componente restaurado
const DURACAO_S = Number(__ENV.DURACAO_S || 110);
const JANELA_S = 5; // resolução da linha do tempo
const PREPARO_S = Number(__ENV.PREPARO_S || 15); // folga entre o k6 subir e o T0
const T_FIM = T0 + DURACAO_S;
const FINAL_S = 30; // os últimos 30 s precisam estar sem erro

const FASES = ['antes', 'falha', 'recuperacao', 'final'];
const JANELAS = [];
for (let j = 0; j < DURACAO_S; j += JANELA_S) JANELAS.push(j);

// Momento (s desde T0) de cada requisição que falhou: min = primeira falha, max = última
const momentoFalha = new Trend('momento_falha_s');
const pedidosAceitos = new Counter('pedidos_aceitos');

// Submétricas só aparecem no resumo se tiverem threshold; "max>=0"/"rate>=0" sempre passam
const resumoPorTag = {};
for (const f of FASES) {
  resumoPorTag[`http_req_duration{fase:${f}}`] = ['max>=0'];
  resumoPorTag[`http_req_failed{fase:${f}}`] = ['rate>=0'];
  resumoPorTag[`http_reqs{fase:${f}}`] = ['count>=0'];
  resumoPorTag[`http_req_failed{fase:${f},endpoint:POST /pedidos}`] = ['rate>=0'];
}
for (const j of JANELAS) {
  resumoPorTag[`http_req_duration{janela:${j}}`] = ['max>=0'];
  resumoPorTag[`http_req_failed{janela:${j}}`] = ['rate>=0'];
}

export const options = {
  scenarios: {
    // A duração inclui a folga de preparo; as iterações só geram carga entre T0 e T_FIM (ver default)
    clientes: { executor: 'constant-vus', vus: 20, duration: `${DURACAO_S + PREPARO_S}s` },
  },
  thresholds: { ...resumoPorTag, momento_falha_s: ['max>=0'] },
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'max', 'count'],
};

function faseAtual(agora) {
  if (agora >= T_FIM - FINAL_S) return 'final';
  if (agora >= T_RESTAURA) return 'recuperacao';
  if (agora >= T_FALHA) return 'falha';
  return 'antes';
}

function req(endpoint, metodo, url, corpo, token) {
  const agora = Date.now() / 1000;
  const janela = Math.max(0, Math.floor((agora - T0) / JANELA_S) * JANELA_S);
  const params = {
    headers: { 'Content-Type': 'application/json' },
    tags: { endpoint, name: endpoint, fase: faseAtual(agora), janela: String(janela) },
    // durante a falha uma requisição pode ficar presa; não deixar o usuário virtual parado por muito tempo
    timeout: '15s',
  };
  if (token) params.headers.Authorization = `Bearer ${token}`;
  const r = http.request(metodo, url, corpo ? JSON.stringify(corpo) : null, params);
  const ok = r.status >= 200 && r.status < 300;
  check(r, { [`${endpoint} 2xx`]: () => ok });
  if (!ok) momentoFalha.add(agora - T0);
  return r;
}

export function setup() {
  const login = (email, senha) =>
    http.post(`${BASE}/auth/login`, JSON.stringify({ email, senha }), {
      headers: { 'Content-Type': 'application/json' },
    }).json('token');
  const tokenAdmin = login('admin@districommerce.com', 'admin12345');
  const tokenCliente = login('cliente@districommerce.com', 'cliente12345');
  const produtos = http.get(`${BASE}/produtos?page=0&size=50`).json('content').map((p) => p.id);
  const admin = { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` } };
  for (const id of produtos) {
    http.put(`${BASE}/estoque/${id}`, JSON.stringify({ disponivel: 1000000 }), admin);
  }
  http.post(`${BASE}/pagamentos/admin/mock`, JSON.stringify({ modo: 'APROVAR' }), admin);
  return { tokenCliente, produtos, cenario: CENARIO, t0: T0, tFalha: T_FALHA, tRestaura: T_RESTAURA, tFim: T_FIM };
}

const ENDERECO = {
  cep: '60115000', logradouro: 'Av. Santos Dumont', numero: '100', complemento: null,
  bairro: 'Aldeota', cidade: 'Fortaleza', uf: 'CE',
};

export default function (data) {
  // Carga só dentro da janela combinada com o script que injeta a falha, para os horários baterem
  const agora = Date.now() / 1000;
  if (agora < T0) {
    sleep(Math.min(T0 - agora, 1));
    return;
  }
  if (agora >= T_FIM) {
    sleep(1);
    return;
  }

  const produtoId = data.produtos[Math.floor(Math.random() * data.produtos.length)];
  req('GET /produtos', 'GET', `${BASE}/produtos?page=0&size=12&sort=nome,asc`);
  req('GET /produtos/{id}', 'GET', `${BASE}/produtos/${produtoId}`);
  req('GET /estoque/{id}', 'GET', `${BASE}/estoque/${produtoId}`);
  req('GET /pedidos/frete', 'GET', `${BASE}/pedidos/frete?cep=60115000`);
  req('GET /usuarios/me', 'GET', `${BASE}/usuarios/me`, null, data.tokenCliente);

  // 30% das iterações fecham compra: é o fluxo que atravessa a Saga
  if (Math.random() < 0.3) {
    const r = req('POST /pedidos', 'POST', `${BASE}/pedidos`, {
      enderecoEntrega: ENDERECO,
      itens: [{ produtoId, quantidade: 1 + Math.floor(Math.random() * 3) }],
    }, data.tokenCliente);
    if (r.status === 201) pedidosAceitos.add(1);
  }
  sleep(1 + Math.random());
}

export function handleSummary(data) {
  const { tokenCliente, ...setupSemSegredos } = data.setup_data || {};
  return {
    stdout: `cenário ${CENARIO}: ${data.metrics.http_reqs?.values.count ?? 0} requisições, ` +
      `${data.metrics.pedidos_aceitos?.values.count ?? 0} pedidos aceitos\n`,
    [`/brutos/resumo-k6-falhas-${CENARIO}.json`]: JSON.stringify({ ...data, setup_data: setupSemSegredos }, null, 2),
  };
}
