// Teste da capacidade mensal POR PESSOA (P1b).
// O teto deixou de ser 220h fixo: cada colaborador tem capacidadeHorasMes,
// e o lock compara com ela. Cobre: validação no cadastro, bloqueio no limite
// da pessoa (não no 220), resposta 409 com a capacidade, concorrência com
// capacidade menor, mudança de capacidade refletida no grid/candidatos.
// Rode com a API em http://localhost:3001: node test-capacidade.mjs

import { randomBytes } from 'crypto';
const uid = () => randomBytes(5).toString('hex');
const API = 'http://localhost:3001/api';
const ANO = 2027, MES = 10;

let pass = 0, fail = 0;
function check(label, ok, extra) {
  if (ok) { pass++; console.log(`✅ ${label}`); }
  else { fail++; console.log(`❌ ${label} — ${JSON.stringify(extra)}`); }
}

async function login(email, password) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return (await r.json()).token;
}
async function api(method, path, token, body) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await r.json(); } catch {}
  return { status: r.status, data };
}

async function novoProjeto(token, categoriaId) {
  const p = await api('POST', '/projetos', token, { codigo: `CAP${uid()}`.toUpperCase(), nome: 'Capacidade', marcos: ['2027-12-31'], categoriaId });
  const m = await api('POST', `/projetos/${p.data.id}/macros`, token, { nome: 'M' });
  return { projetoId: p.data.id, macroEntregaId: m.data.id, microEntregaId: m.data.microEntregas[0].id };
}

async function main() {
  const token = await login('gestor1@sistema.dev', 'gestor123');
  const { data: cats }  = await api('GET', '/categorias?ativo=true', token);
  const { data: profs } = await api('GET', '/profissoes?ativo=true', token);
  const categoriaId = cats[0].id, profissaoId = profs[0].id;

  console.log('── Cadastro: validação da capacidade ────────────────');
  {
    const r0 = await api('POST', '/colaboradores', token, { nome: `Cap Zero ${uid()}`, email: `cap0-${uid()}@t.dev`, profissaoId, capacidadeHorasMes: 0, confirmarSimilar: true });
    check('capacidade 0 → 400', r0.status === 400, r0);
    const r1 = await api('POST', '/colaboradores', token, { nome: `Cap Frac ${uid()}`, email: `capf-${uid()}@t.dev`, profissaoId, capacidadeHorasMes: 10.5, confirmarSimilar: true });
    check('capacidade fracionária → 400', r1.status === 400, r1);
    const r2 = await api('POST', '/colaboradores', token, { nome: `Cap Padrao ${uid()}`, email: `capp-${uid()}@t.dev`, profissaoId, confirmarSimilar: true });
    check('sem capacidade → 201 com padrão 220', r2.status === 201 && r2.data?.colaborador?.capacidadeHorasMes === 220, r2.data);
  }

  console.log('\n── Bloqueio no limite DA PESSOA (100h), não em 220h ──');
  const c = await api('POST', '/colaboradores', token, { nome: `Cap Cem ${uid()}`, email: `cap100-${uid()}@t.dev`, profissaoId, capacidadeHorasMes: 100, confirmarSimilar: true });
  check('colaborador com 100h criado', c.status === 201 && c.data.colaborador.capacidadeHorasMes === 100, c.data);
  const colaboradorId = c.data.colaborador.id;
  const destA = await novoProjeto(token, categoriaId);
  {
    const r = await api('POST', '/alocacoes', token, { colaboradorId, ...destA, ano: ANO, mes: MES, horasPlanejadas: 80 });
    check('80h de 100h → 201', r.status === 201, r.data);
    check('horasRestantes = 20 e capacidade = 100', r.data?.horasRestantes === '20' && r.data?.capacidade === '100', r.data);
  }
  const destB = await novoProjeto(token, categoriaId);
  {
    const r = await api('POST', '/alocacoes', token, { colaboradorId, ...destB, ano: ANO, mes: MES, horasPlanejadas: 30 });
    check('+30h (110h > 100h) → 409 bloqueado', r.status === 409 && r.data?.bloqueado === true, r.data);
    check('409 informa capacidade 100 e 20h disponíveis', r.data?.capacidade === '100' && r.data?.horasDisponiveis === '20', r.data);
  }

  console.log('\n── Concorrência com capacidade menor (20h livres, 2×15h) ──');
  {
    const destC = await novoProjeto(token, categoriaId);
    const [ra, rb] = await Promise.all([
      api('POST', '/alocacoes', token, { colaboradorId, ...destB, ano: ANO, mes: MES, horasPlanejadas: 15 }),
      api('POST', '/alocacoes', token, { colaboradorId, ...destC, ano: ANO, mes: MES, horasPlanejadas: 15 }),
    ]);
    const passou = [ra, rb].filter(r => r.status === 201).length;
    const bloq   = [ra, rb].filter(r => r.status === 409).length;
    check('exatamente uma passa e uma bloqueia', passou === 1 && bloq === 1, { a: ra.status, b: rb.status });
    const { data: lista } = await api('GET', `/alocacoes?colaboradorId=${colaboradorId}&ano=${ANO}&mes=${MES}`, token);
    const total = lista.reduce((s, a) => s + parseFloat(a.horasPlanejadas), 0);
    check('total no banco = 95h (≤ 100h)', total === 95, total);
  }

  console.log('\n── Grid e edição refletem a capacidade ────────────');
  {
    const { data: grid } = await api('GET', `/alocacoes/grid?ano=${ANO}&mes=${MES}`, token);
    const linha = grid.linhas.find(l => l.colaborador.id === colaboradorId);
    check('grid: saldo.capacidade = 100', linha?.saldo?.capacidade === '100', linha?.saldo);
    check('grid: disponível = 5', linha?.saldo?.disponivel === '5', linha?.saldo);

    const up = await api('PUT', `/colaboradores/${colaboradorId}`, token, { capacidadeHorasMes: 120 });
    check('PUT capacidade 120 → 200', up.status === 200 && up.data?.capacidadeHorasMes === 120, up.data);
    const inval = await api('PUT', `/colaboradores/${colaboradorId}`, token, { capacidadeHorasMes: 1000 });
    check('PUT capacidade 1000 → 400', inval.status === 400, inval);

    const r = await api('POST', '/alocacoes', token, { colaboradorId, ...destA, ano: ANO, mes: MES, horasPlanejadas: 100 });
    check('com 120h: 80→100h em A (total 115h) → 201', r.status === 201 && r.data?.horasRestantes === '5', r.data);
  }

  console.log(`\nResultado: ${pass} passou(aram), ${fail} falhou(aram).`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
