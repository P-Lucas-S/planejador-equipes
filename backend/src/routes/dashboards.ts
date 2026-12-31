import express from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../prisma.js';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth.js';
import { calcularPriorizacao, PriorizacaoItem } from './priorizacao.js';

const router = express.Router();

// ── GET /projetos — dashboard Projetos (fase D1) ──────────────────────────
// A priorização do P1, enriquecida com tamanho de equipe e horas do mês.
// SÓ LEITURA — não toca alocação, teto, lock. Sem materialização: agrega sob
// demanda, reusando calcularPriorizacao (mesmo escopo de papel do P1).
// Shape de resposta: { itens, pausados, totalPausados }
router.get('/projetos', authenticate, requireRole('admin', 'gestor', 'chefe', 'coordenacao', 'diretor'), async (req: AuthRequest, res) => {
  try {
    const userId = req.user!.id;
    const role   = req.user!.role;
    const { ano, mes, gestorId: gestorIdParam } = req.query as { ano?: string; mes?: string; gestorId?: string };

    const anoN = parseInt(ano ?? String(new Date().getFullYear()));
    const mesN = parseInt(mes ?? String(new Date().getMonth() + 1));
    if (!anoN || anoN < 2020 || anoN > 2100) return res.status(400).json({ error: 'ano inválido' });
    if (!mesN || mesN < 1  || mesN > 12)     return res.status(400).json({ error: 'mes inválido' });

    let gestorIdFiltro: string | undefined;
    let gestorNome: string | null = null;
    if (role !== 'gestor' && gestorIdParam) {
      const gestorAlvo = await prisma.user.findUnique({ where: { id: gestorIdParam }, select: { role: true, name: true } });
      if (!gestorAlvo || gestorAlvo.role !== 'gestor') {
        return res.status(400).json({ error: 'gestorId inválido ou não pertence a um usuário com papel gestor' });
      }
      gestorIdFiltro = gestorIdParam;
      gestorNome     = gestorAlvo.name;
    }

    const { itens, itensPausados, categoriaIdPorProjeto, colabsPorProjeto, alocsDoMes,
      colabsSobrecarregadosPorProjeto, gestorInfoPorProjeto, headcountAlocado, emSobrecarga, prazoAltaDias } =
      await calcularPriorizacao({ role, userId, ano: anoN, mes: mesN, gestorIdFiltro });

    // ── Diretor: SÓ agregados, nunca nomes de projeto/gestor/colaborador ────
    // (fase A-meio da auditoria — item 7: a tela dele já esconde a tabela,
    // mas o payload vinha completo; agora o recorte é no backend também).
    const CATS_ORDEM = ['alta', 'media', 'baixa', 'sem_prazo'] as const;

    if (itens.length === 0 && itensPausados.length === 0) {
      if (role === 'diretor') {
        return res.json({
          nTotal: 0,
          porCategoria: CATS_ORDEM.map(categoria => ({ categoria, count: 0 })),
          nMarcos: 0,
          nSemApon: 0,
          totalHorasPlan: '0',
          totalHorasReal: '0',
          headcountAlocado, emSobrecarga, totalPausados: 0, gestorNome,
        });
      }
      return res.json({ itens: [], pausados: [], totalPausados: 0, headcountAlocado, emSobrecarga });
    }

    // ── Nomes das categorias (clientes) ──────────────────────────
    const categoriaIds = [...new Set(
      [...categoriaIdPorProjeto.values()].filter((id): id is string => id != null)
    )];
    const categorias = categoriaIds.length > 0
      ? await prisma.categoriaProjeto.findMany({
          where: { id: { in: categoriaIds } },
          select: { id: true, nome: true },
        })
      : [];
    const categoriaNomePorId = new Map(categorias.map(c => [c.id, c.nome]));

    // Agrega horasPlanejadas e horasRealizadas por (projetoId, colaboradorId) NO MÊS.
    const D0 = new Prisma.Decimal(0);
    const horasPorProjetoColab     = new Map<string, Map<string, Prisma.Decimal>>();
    const horasRealPorProjetoColab = new Map<string, Map<string, Prisma.Decimal>>();
    const horasRealPorProjeto      = new Map<string, Prisma.Decimal>();
    for (const a of alocsDoMes) {
      if (!horasPorProjetoColab.has(a.projetoId)) horasPorProjetoColab.set(a.projetoId, new Map());
      const porColab = horasPorProjetoColab.get(a.projetoId)!;
      porColab.set(a.colaboradorId, (porColab.get(a.colaboradorId) ?? D0).plus(a.horasPlanejadas));
      if (a.horasRealizadas != null) {
        horasRealPorProjeto.set(a.projetoId, (horasRealPorProjeto.get(a.projetoId) ?? D0).plus(a.horasRealizadas));
        if (!horasRealPorProjetoColab.has(a.projetoId)) horasRealPorProjetoColab.set(a.projetoId, new Map());
        const porColabReal = horasRealPorProjetoColab.get(a.projetoId)!;
        porColabReal.set(a.colaboradorId, (porColabReal.get(a.colaboradorId) ?? D0).plus(a.horasRealizadas));
      }
    }

    // horasPlanejadas totais por projeto no mês (soma dos colaboradores)
    const horasPlanejPorProjeto = new Map<string, Prisma.Decimal>();
    for (const [projetoId, porColab] of horasPorProjetoColab) {
      let soma = D0;
      for (const h of porColab.values()) soma = soma.plus(h);
      horasPlanejPorProjeto.set(projetoId, soma);
    }

    // ── Enriquece preservando a ordem do P1 ────────────────────────────────
    // Inclui gestorId para que o frontend possa checar ownership sem query extra.
    const enriquecer = (lista: PriorizacaoItem[]) => lista.map(item => {
      const horasReal  = horasRealPorProjeto.get(item.projetoId) ?? null;
      const gestorInfo = gestorInfoPorProjeto.get(item.projetoId);
      const categoriaId = categoriaIdPorProjeto.get(item.projetoId) ?? null;
      return {
        ...item,
        gestorId:         gestorInfo?.gestorId ?? null,
        tamanhoEquipe:    colabsPorProjeto.get(item.projetoId)?.size ?? 0,
        horasPlanejadas:  horasPlanejPorProjeto.get(item.projetoId)?.toString() ?? '0',
        horasRealizadas:  (horasReal != null && horasReal.greaterThan(0)) ? horasReal.toString() : null,
        categoriaNome:    categoriaId ? (categoriaNomePorId.get(categoriaId) ?? null) : null,
        gestorNome:       gestorInfo?.gestorNome ?? null,
        qtdColabsGargalo: colabsSobrecarregadosPorProjeto.get(item.projetoId) ?? 0,
      };
    });

    const itensEnriquecidos    = enriquecer(itens);
    const pausadosEnriquecidos = enriquecer(itensPausados);

    if (role === 'diretor') {
      const todos  = [...itensEnriquecidos, ...pausadosEnriquecidos];
      const D0dec  = new Prisma.Decimal(0);

      const porCategoria = CATS_ORDEM.map(categoria => ({
        categoria, count: todos.filter(x => x.categoria === categoria).length,
      }));

      const nMarcos = todos.filter(x =>
        x.diasAteVencimento !== null && x.diasAteVencimento >= 0 && x.diasAteVencimento <= prazoAltaDias
      ).length;
      const nSemApon = todos.filter(x => x.horasRealizadas === null).length;

      const totalHorasPlanDec = todos.reduce((s, x) => s.plus(new Prisma.Decimal(x.horasPlanejadas)), D0dec);
      const totalHorasRealDec = todos.reduce((s, x) => x.horasRealizadas != null ? s.plus(new Prisma.Decimal(x.horasRealizadas)) : s, D0dec);

      return res.json({
        nTotal: todos.length,
        porCategoria,
        nMarcos,
        nSemApon,
        totalHorasPlan: totalHorasPlanDec.toString(),
        totalHorasReal: totalHorasRealDec.toString(),
        headcountAlocado, emSobrecarga,
        totalPausados: itensPausados.length,
        gestorNome,
      });
    }

    res.json({
      itens:            itensEnriquecidos,
      pausados:         pausadosEnriquecidos,
      totalPausados:    itensPausados.length,
      headcountAlocado,
      emSobrecarga,
    });
  } catch (error) {
    console.error('Dashboard projetos error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── GET /capacidade — ocupação por colaborador (fase D3) ─────────────────────
// Planejado = totalPorColab (global, todos os gestores) — mesma base do saldo do grid.
// Realizado = realizadoPorColab (global, todos os gestores) — coerente com o planejado.
// Escopo de quem aparece: collabs com alocação nos projetos do papel/filtro vigente.
router.get('/capacidade', authenticate, requireRole('admin', 'gestor', 'chefe', 'coordenacao', 'diretor'), async (req: AuthRequest, res) => {
  try {
    const userId = req.user!.id;
    const role   = req.user!.role;
    const { ano, mes, gestorId: gestorIdParam } = req.query as { ano?: string; mes?: string; gestorId?: string };

    const anoN = parseInt(ano ?? String(new Date().getFullYear()));
    const mesN = parseInt(mes ?? String(new Date().getMonth() + 1));
    if (!anoN || anoN < 2020 || anoN > 2100) return res.status(400).json({ error: 'ano inválido' });
    if (!mesN || mesN < 1  || mesN > 12)     return res.status(400).json({ error: 'mes inválido' });

    let gestorIdFiltro: string | undefined;
    let gestorNome: string | null = null;

    if (role !== 'gestor' && gestorIdParam) {
      const gestorAlvo = await prisma.user.findUnique({
        where:  { id: gestorIdParam },
        select: { role: true, name: true },
      });
      if (!gestorAlvo || gestorAlvo.role !== 'gestor') {
        return res.status(400).json({ error: 'gestorId inválido ou não pertence a um usuário com papel gestor' });
      }
      gestorIdFiltro = gestorIdParam;
      gestorNome     = gestorAlvo.name;
    }

    const { todosColabIds, totalPorColab, realizadoPorColab, capacidadePorColab, alertaCapacidadePct,
      headcountAlocado, emSobrecarga } =
      await calcularPriorizacao({ role, userId, ano: anoN, mes: mesN, gestorIdFiltro });

    if (todosColabIds.length === 0) {
      if (role === 'diretor') {
        return res.json({
          contagensPorTier: { sobrecarregado: 0, saudavel: 0, ocioso: 0 },
          headcountAlocado: 0, emSobrecarga: 0, gestorNome,
        });
      }
      return res.json({ colaboradores: [], headcountAlocado: 0, emSobrecarga: 0, gestorNome });
    }

    // Faixas relativas à capacidade DE CADA PESSOA: sobrecarregado a partir do
    // limiar da config (padrão 95%), saudável a partir de 50%, ocioso abaixo.
    const FRACAO_SAUDAVEL = 0.5;

    const colaboradoresBd = await prisma.colaborador.findMany({
      where:  { id: { in: todosColabIds } },
      select: { id: true, nome: true, profissao: { select: { nome: true } } },
    });

    const colaboradores = colaboradoresBd.map(c => {
      const planN = totalPorColab.get(c.id)?.toNumber() ?? 0;
      const realN = realizadoPorColab.get(c.id)?.toNumber() ?? 0;
      const capN  = capacidadePorColab.get(c.id)?.toNumber() ?? 220;
      const tier: 'sobrecarregado' | 'saudavel' | 'ocioso' =
        planN >= capN * alertaCapacidadePct ? 'sobrecarregado' :
        planN >= capN * FRACAO_SAUDAVEL     ? 'saudavel'       : 'ocioso';
      return {
        id:              c.id,
        nome:            c.nome,
        profissao:       c.profissao?.nome ?? null,
        horasPlanejadas: String(planN),
        horasRealizadas: realN > 0 ? String(realN) : null,
        capacidade:      String(capN),
        tier,
      };
    }).sort((a, b) => parseFloat(b.horasPlanejadas) - parseFloat(a.horasPlanejadas));

    // ── Diretor: só as contagens por tier, nunca o array com nomes ──────────
    if (role === 'diretor') {
      const contagensPorTier = { sobrecarregado: 0, saudavel: 0, ocioso: 0 };
      for (const c of colaboradores) contagensPorTier[c.tier]++;
      return res.json({ contagensPorTier, headcountAlocado, emSobrecarga, gestorNome, alertaCapacidadePct });
    }

    res.json({ colaboradores, headcountAlocado, emSobrecarga, gestorNome, alertaCapacidadePct });
  } catch (error) {
    console.error('Dashboard capacidade error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
