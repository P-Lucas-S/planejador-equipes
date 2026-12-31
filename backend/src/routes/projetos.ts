import express from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../prisma.js';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth.js';
import { precheckExclusao, executarExclusaoCascata, ExclusaoBloqueadaError } from '../lib/exclusaoProjeto.js';

const router = express.Router();
const generateId = () => Math.random().toString(36).substring(2, 15);

// ── Helpers ────────────────────────────────────────────────────────────────

// Compara datas à meia-noite UTC para não sofrer efeito de fuso
// Exportada pra ser reusada por outras rotas que também precisam do "próximo
// marco" (ex.: priorizacao.ts) — não reimplementar a mesma semântica.
export function computeProxima(marcos: { id: string; nome?: string; data: Date }[]) {
  if (marcos.length === 0) return null;

  const hoje = new Date();
  hoje.setUTCHours(0, 0, 0, 0); // meia-noite UTC de hoje

  const upcoming = marcos
    .filter(m => m.data.getTime() >= hoje.getTime())
    .sort((a, b) => a.data.getTime() - b.data.getTime());

  if (upcoming.length > 0) {
    return { nome: upcoming[0].nome ?? null, data: upcoming[0].data.toISOString(), vencida: false };
  }

  // Todos vencidos — retorna o mais recente como referência
  const sorted = [...marcos].sort((a, b) => b.data.getTime() - a.data.getTime());
  return { nome: sorted[0].nome ?? null, data: sorted[0].data.toISOString(), vencida: true };
}

function serializeProjeto(p: any) {
  const marcos = (p.marcos ?? []).map((m: any) => ({
    id: m.id,
    nome: m.nome,
    data: m.data instanceof Date ? m.data.toISOString() : m.data,
  }));

  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    gestorId: p.gestorId,
    criadoPorId: p.criadoPorId,
    status: p.status,
    exclusaoSolicitadaPorId: p.exclusaoSolicitadaPorId,
    motivoExclusao: p.motivoExclusao,
    statusAnteriorExclusao: p.statusAnteriorExclusao,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    gestor: p.gestor,
    criadoPor: p.criadoPor,
    categoria: p.categoria ? { id: p.categoria.id, nome: p.categoria.nome, ativo: p.categoria.ativo } : null,
    marcos,
    proximoMarco: computeProxima(
      (p.marcos ?? []).map((m: any) => ({ id: m.id, nome: m.nome, data: m.data }))
    ),
    vigenciaInicio: p.vigenciaInicio instanceof Date ? p.vigenciaInicio.toISOString() : (p.vigenciaInicio ?? null),
    vigenciaFim: p.vigenciaFim instanceof Date ? p.vigenciaFim.toISOString() : (p.vigenciaFim ?? null),
  };
}

function sortProjetos(projetos: ReturnType<typeof serializeProjeto>[]) {
  return projetos.sort((a, b) => {
    const aV = a.proximoMarco?.vencida ?? true;
    const bV = b.proximoMarco?.vencida ?? true;
    // Upcoming primeiro; dentro de cada grupo, por data crescente
    if (!aV && bV) return -1;
    if (aV && !bV) return 1;
    const da = a.proximoMarco?.data;
    const db = b.proximoMarco?.data;
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return new Date(da).getTime() - new Date(db).getTime();
  });
}

type MarcoInput = { nome: string; data: Date };

// Marcos são opcionais. Cada item pode ser "AAAA-MM-DD" ou { nome, data }.
function parseMarcos(raw: unknown): { error: string } | { marcos: MarcoInput[] } {
  if (raw === undefined || raw === null) return { marcos: [] };
  if (!Array.isArray(raw)) return { error: 'marcos deve ser uma lista' };
  const marcos: MarcoInput[] = [];
  for (const item of raw) {
    const dataRaw = typeof item === 'string' ? item : item?.data;
    const nomeRaw = typeof item === 'string' ? '' : String(item?.nome ?? '');
    const data = new Date(dataRaw);
    if (!dataRaw || isNaN(data.getTime())) return { error: 'Data de marco inválida' };
    marcos.push({ nome: nomeRaw.trim().slice(0, 255) || 'Entrega', data });
  }
  return { marcos };
}

function parseISODate(v: unknown): Date | null | 'invalid' {
  if (v === undefined || v === null || v === '') return null;
  const d = new Date(v as string);
  return isNaN(d.getTime()) ? 'invalid' : d;
}

type PeriodoData = { vigenciaInicio: Date | null; vigenciaFim: Date | null };

// Período do projeto (opcional). Sem campos financeiros neste produto.
function parsePeriodo(body: any): { error: string } | { data: PeriodoData } {
  const vi = parseISODate(body.vigenciaInicio);
  if (vi === 'invalid') return { error: 'vigenciaInicio inválida' };
  const vf = parseISODate(body.vigenciaFim);
  if (vf === 'invalid') return { error: 'vigenciaFim inválida' };
  if (vi !== null && vf !== null && vf < vi) {
    return { error: 'vigenciaFim deve ser >= vigenciaInicio' };
  }
  return { data: { vigenciaInicio: vi, vigenciaFim: vf } };
}

// ── GET /:id — detalhe de um projeto ──────────────────────────────────────
router.get('/:id', authenticate, requireRole('admin', 'gestor', 'chefe', 'coordenacao'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const role   = req.user!.role;

    const projeto = await prisma.projeto.findUnique({
      where: { id },
      include: {
        gestor: { select: { id: true, name: true } },
        criadoPor: { select: { id: true, name: true } },
        categoria: { select: { id: true, nome: true, ativo: true } },
        marcos: { orderBy: { data: 'asc' } },
      },
    });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });
    if (role === 'gestor' && projeto.gestorId !== userId) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    res.json(serializeProjeto(projeto));
  } catch (error) {
    console.error('Get projeto error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── GET / ─────────────────────────────────────────────────────────────────
router.get('/', authenticate, requireRole('admin', 'gestor', 'chefe', 'coordenacao'), async (req: AuthRequest, res) => {
  try {
    const { status, gestorId: gestorIdParam } = req.query as { status?: string; gestorId?: string };
    const userId = req.user!.id;
    const role   = req.user!.role;

    let gestorIdFiltro: string | undefined;
    if (role !== 'gestor' && gestorIdParam) {
      const gestorAlvo = await prisma.user.findUnique({ where: { id: gestorIdParam }, select: { role: true } });
      if (!gestorAlvo || gestorAlvo.role !== 'gestor') {
        return res.status(400).json({ error: 'gestorId inválido ou não pertence a um usuário com papel gestor' });
      }
      gestorIdFiltro = gestorIdParam;
    }

    const where: any = {};
    if (role === 'gestor') where.gestorId = userId;
    else if (gestorIdFiltro) where.gestorId = gestorIdFiltro;
    if (status === 'arquivado')    where.status = 'arquivado';
    else if (status === 'todos') { /* sem filtro */ }
    else                           where.status = 'ativo';

    const rows = await prisma.projeto.findMany({
      where,
      include: {
        gestor: { select: { id: true, name: true } },
        criadoPor: { select: { id: true, name: true } },
        categoria: { select: { id: true, nome: true, ativo: true } },
        marcos: { orderBy: { data: 'asc' } },
      },
    });

    res.json(sortProjetos(rows.map(serializeProjeto)));
  } catch (error) {
    console.error('List projetos error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── POST / ────────────────────────────────────────────────────────────────
// Posse vs. autoria (Spec_Papeis_Posse_Exclusao):
//   criadoPorId = sempre quem está criando (req.user.id).
//   gestorId    = quem opera/vê no grid:
//     - gestor: sempre o próprio (ignora qualquer gestorId do corpo — não delega).
//     - admin/chefe: pode delegar via body.gestorId (precisa ser um usuário com
//       role 'gestor'); se omitido, mantém pra si (gestorId = req.user.id).
router.post('/', authenticate, requireRole('admin', 'gestor', 'chefe'), async (req: AuthRequest, res) => {
  try {
    const { codigo, nome, marcos: marcosRaw, categoriaId, gestorId: gestorIdBody } = req.body;
    const userId = req.user!.id;
    const role   = req.user!.role;
    const criadoPorId = userId;

    if (!codigo?.trim()) return res.status(400).json({ error: 'codigo é obrigatório' });
    if (!nome?.trim())   return res.status(400).json({ error: 'nome é obrigatório' });

    const perResult = parsePeriodo(req.body);
    if ('error' in perResult) return res.status(400).json({ error: perResult.error });
    const fin = perResult.data;

    const marcosResult = parseMarcos(marcosRaw);
    if ('error' in marcosResult) return res.status(400).json({ error: marcosResult.error });
    const marcos = marcosResult.marcos;

    if (!categoriaId) return res.status(400).json({ error: 'Cliente é obrigatório' });
    const categoria = await prisma.categoriaProjeto.findUnique({ where: { id: categoriaId } });
    if (!categoria)        return res.status(400).json({ error: 'Cliente não encontrado' });
    if (!categoria.ativo)  return res.status(400).json({ error: 'Cliente inativo' });

    // Resolve o gestorId conforme o papel de quem cria.
    let gestorId: string;
    if (role === 'gestor') {
      gestorId = userId;
    } else if (gestorIdBody) {
      const gestorAlvo = await prisma.user.findUnique({ where: { id: gestorIdBody } });
      if (!gestorAlvo || gestorAlvo.role !== 'gestor') {
        return res.status(400).json({ error: 'gestorId informado deve ser de um usuário com papel "gestor".' });
      }
      gestorId = gestorIdBody;
    } else {
      gestorId = userId;
    }

    const codigoNorm = codigo.trim().toUpperCase();
    const conflict = await prisma.projeto.findUnique({ where: { codigo: codigoNorm } });
    if (conflict) {
      return res.status(409).json({ error: `Código "${codigoNorm}" já está em uso. Escolha um código diferente.` });
    }

    const projetoId = generateId();

    const macroGeralId = generateId();

    const projeto = await prisma.$transaction(async (tx) => {
      await tx.projeto.create({
        data: {
          id: projetoId, codigo: codigoNorm, nome: nome.trim(), gestorId, criadoPorId, categoriaId, status: 'ativo',
          vigenciaInicio: fin.vigenciaInicio, vigenciaFim: fin.vigenciaFim,
        },
      });
      if (marcos.length > 0) {
        await tx.marco.createMany({
          data: marcos.map(m => ({ id: generateId(), projetoId, nome: m.nome, data: m.data })),
        });
      }
      // Macro "Geral" automática — mesmo padrão do POST /macros (macro + micro na mesma tx)
      await tx.macroEntrega.create({
        data: { id: macroGeralId, projetoId, nome: 'Geral', descricao: null, status: 'ativa' },
      });
      await tx.microEntrega.create({
        data: { id: generateId(), macroEntregaId: macroGeralId, nome: 'Geral', status: 'pendente' },
      });
      return tx.projeto.findUniqueOrThrow({
        where: { id: projetoId },
        include: {
          gestor: { select: { id: true, name: true } },
          criadoPor: { select: { id: true, name: true } },
          categoria: { select: { id: true, nome: true, ativo: true } },
          marcos: { orderBy: { data: 'asc' } },
        },
      });
    });

    res.status(201).json(serializeProjeto(projeto));
  } catch (error) {
    console.error('Create projeto error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── PUT /:id ───────────────────────────────────────────────────────────────
// Sincronização de marcos: substitui o conjunto completo se `marcos` for fornecido.
// Sem `marcos` no body → marcos não mudam.
router.put('/:id', authenticate, requireRole('admin', 'gestor', 'chefe'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { nome, marcos: marcosRaw, categoriaId } = req.body;
    const userId = req.user!.id;
    const role   = req.user!.role;

    const projeto = await prisma.projeto.findUnique({ where: { id } });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });

    if (role === 'gestor' && projeto.gestorId !== userId) {
      return res.status(403).json({ error: 'Você só pode editar os seus próprios projetos' });
    }

    // Se marcos foram enviados, substituem o conjunto atual
    let marcos: MarcoInput[] | null = null;
    if (marcosRaw !== undefined) {
      const marcosResult = parseMarcos(marcosRaw);
      if ('error' in marcosResult) return res.status(400).json({ error: marcosResult.error });
      marcos = marcosResult.marcos;
    }

    // Se categoriaId foi enviado, não pode ficar sem cliente
    if (categoriaId !== undefined) {
      if (!categoriaId) return res.status(400).json({ error: 'Cliente é obrigatório' });
      const categoria = await prisma.categoriaProjeto.findUnique({ where: { id: categoriaId } });
      if (!categoria)        return res.status(400).json({ error: 'Cliente não encontrado' });
      if (!categoria.ativo)  return res.status(400).json({ error: 'Cliente inativo' });
    }

    // Período: só processa se ao menos um dos campos veio no body
    const hasPeriodo = ['vigenciaInicio', 'vigenciaFim'].some(k => k in req.body);
    let finData: PeriodoData | null = null;
    if (hasPeriodo) {
      const perResult = parsePeriodo(req.body);
      if ('error' in perResult) return res.status(400).json({ error: perResult.error });
      finData = perResult.data;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.projeto.update({
        where: { id },
        data: {
          ...(nome?.trim() ? { nome: nome.trim() } : {}),
          ...(categoriaId !== undefined ? { categoriaId } : {}),
          ...(finData ? {
            vigenciaInicio: finData.vigenciaInicio, vigenciaFim: finData.vigenciaFim,
          } : {}),
        },
      });

      if (marcos) {
        await tx.marco.deleteMany({ where: { projetoId: id } });
        if (marcos.length > 0) {
          await tx.marco.createMany({
            data: marcos.map(m => ({ id: generateId(), projetoId: id, nome: m.nome, data: m.data })),
          });
        }
      }

      return tx.projeto.findUniqueOrThrow({
        where: { id },
        include: {
          gestor: { select: { id: true, name: true } },
          criadoPor: { select: { id: true, name: true } },
          categoria: { select: { id: true, nome: true, ativo: true } },
          marcos: { orderBy: { data: 'asc' } },
        },
      });
    });

    res.json(serializeProjeto(updated));
  } catch (error) {
    console.error('Update projeto error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── PATCH /:id/status ─────────────────────────────────────────────────────
router.patch('/:id/status', authenticate, requireRole('admin', 'gestor', 'chefe'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const userId = req.user!.id;
    const role   = req.user!.role;

    if (!['ativo', 'arquivado'].includes(status)) {
      return res.status(400).json({ error: 'status deve ser: ativo | arquivado' });
    }

    const projeto = await prisma.projeto.findUnique({ where: { id } });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });

    if (role === 'gestor' && projeto.gestorId !== userId) {
      return res.status(403).json({ error: 'Você só pode alterar os seus próprios projetos' });
    }

    const updated = await prisma.projeto.update({
      where: { id },
      data: { status },
      select: { id: true, codigo: true, nome: true, status: true },
    });

    res.json(updated);
  } catch (error) {
    console.error('Update projeto status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── PATCH /:id/redelegar — chefe troca o gestor operacional do projeto ─────
// Spec_Papeis_Posse_Exclusao: SÓ chefe (nunca admin) pode re-delegar. Só troca
// o gestorId + grava auditoria em `redelegacoes` — alocações, macros/micros e
// o histórico (alocacao_logs) não são tocados; nada se move, só o dono muda.
router.patch('/:id/redelegar', authenticate, requireRole('chefe'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { gestorId: gestorIdBody } = req.body;
    const userId = req.user!.id;

    const projeto = await prisma.projeto.findUnique({ where: { id } });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });

    if (projeto.status !== 'ativo') {
      return res.status(400).json({ error: 'Só é possível re-delegar projetos ativos.' });
    }

    if (!gestorIdBody) return res.status(400).json({ error: 'gestorId é obrigatório' });

    const gestorAlvo = await prisma.user.findUnique({ where: { id: gestorIdBody } });
    if (!gestorAlvo || gestorAlvo.role !== 'gestor') {
      return res.status(400).json({ error: 'gestorId informado deve ser de um usuário com papel "gestor".' });
    }

    if (gestorIdBody === projeto.gestorId) {
      return res.status(400).json({ error: 'O projeto já é desse gestor.' });
    }

    const gestorAnteriorId = projeto.gestorId;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.projeto.update({
        where: { id },
        data: { gestorId: gestorIdBody },
      });

      await tx.redelegacao.create({
        data: {
          id: generateId(),
          projetoId: id,
          gestorAnteriorId,
          gestorNovoId: gestorIdBody,
          redelegadoPorId: userId,
        },
      });

      return tx.projeto.findUniqueOrThrow({
        where: { id },
        include: {
          gestor: { select: { id: true, name: true } },
          criadoPor: { select: { id: true, name: true } },
          categoria: { select: { id: true, nome: true, ativo: true } },
          marcos: { orderBy: { data: 'asc' } },
        },
      });
    });

    res.json(serializeProjeto(updated));
  } catch (error) {
    console.error('Redelegar projeto error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── POST /:id/solicitar-exclusao — SÓ o gestor dono pede ───────────────────
// Spec_Papeis_Posse_Exclusao: projeto arquivado pode ser solicitado (sem gate
// de "ativo"); só rejeita se já está pendente_exclusao. Não toca alocação.
router.post('/:id/solicitar-exclusao', authenticate, requireRole('gestor'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { motivo } = req.body;
    const userId = req.user!.id;

    const projeto = await prisma.projeto.findUnique({ where: { id } });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });

    if (projeto.gestorId !== userId) {
      return res.status(403).json({ error: 'Só o gestor dono do projeto pode solicitar a exclusão' });
    }

    if (projeto.status === 'pendente_exclusao') {
      return res.status(409).json({ error: 'Já há um pedido de exclusão em aberto para este projeto' });
    }

    const updated = await prisma.projeto.update({
      where: { id },
      data: {
        status: 'pendente_exclusao',
        exclusaoSolicitadaPorId: userId,
        motivoExclusao: motivo ?? null,
        statusAnteriorExclusao: projeto.status, // pra recusar poder restaurar (ex.: 'arquivado')
      },
      include: {
        gestor: { select: { id: true, name: true } },
        criadoPor: { select: { id: true, name: true } },
        categoria: { select: { id: true, nome: true, ativo: true } },
        marcos: { orderBy: { data: 'asc' } },
      },
    });

    res.json(serializeProjeto(updated));
  } catch (error) {
    console.error('Solicitar exclusão error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── POST /:id/aprovar-exclusao — SÓ chefe ───────────────────────────────────
router.post('/:id/aprovar-exclusao', authenticate, requireRole('chefe'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const projeto = await prisma.projeto.findUnique({ where: { id } });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });

    if (projeto.status !== 'pendente_exclusao') {
      return res.status(409).json({ error: 'Não há pedido de exclusão para aprovar' });
    }

    const precheck = await precheckExclusao(id);
    if (!precheck.ok) {
      if (precheck.motivo === 'mes_fechado') {
        return res.status(409).json({
          error: 'Há alocação em mês fechado; reabra o mês antes de excluir',
          mesesFechados: precheck.mesesFechados,
        });
      }
      return res.status(404).json({ error: 'Projeto não encontrado' }); // corrida rara
    }

    try {
      const resultado = await executarExclusaoCascata(id, {
        solicitanteId: projeto.exclusaoSolicitadaPorId,
        aprovadorId:   userId,
        motivo:        projeto.motivoExclusao,
      });
      res.json(resultado);
    } catch (err) {
      if (err instanceof ExclusaoBloqueadaError) {
        return res.status(409).json({
          error: 'Há alocação em mês fechado; reabra o mês antes de excluir',
          mesesFechados: err.mesesFechados,
        });
      }
      throw err;
    }
  } catch (error) {
    console.error('Aprovar exclusão error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── POST /:id/recusar-exclusao — SÓ chefe ───────────────────────────────────
// Restaura o status anterior ao pedido (statusAnteriorExclusao) — ex.: um
// projeto que era 'arquivado' antes de solicitar volta pra 'arquivado', não
// pra 'ativo'. O `?? 'ativo'` é rede de segurança defensiva.
router.post('/:id/recusar-exclusao', authenticate, requireRole('chefe'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const projeto = await prisma.projeto.findUnique({ where: { id } });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });

    if (projeto.status !== 'pendente_exclusao') {
      return res.status(409).json({ error: 'Não há pedido de exclusão para recusar' });
    }

    const updated = await prisma.projeto.update({
      where: { id },
      data: {
        status: projeto.statusAnteriorExclusao ?? 'ativo',
        exclusaoSolicitadaPorId: null,
        motivoExclusao: null,
        statusAnteriorExclusao: null,
      },
      include: {
        gestor: { select: { id: true, name: true } },
        criadoPor: { select: { id: true, name: true } },
        categoria: { select: { id: true, nome: true, ativo: true } },
        marcos: { orderBy: { data: 'asc' } },
      },
    });

    res.json(serializeProjeto(updated));
  } catch (error) {
    console.error('Recusar exclusão error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── DELETE /:id/excluir-direto — SÓ chefe, sem exigir pedido prévio ────────
router.delete('/:id/excluir-direto', authenticate, requireRole('chefe'), async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { motivo: motivoBody } = req.body;
    const userId = req.user!.id;

    const projeto = await prisma.projeto.findUnique({ where: { id } });
    if (!projeto) return res.status(404).json({ error: 'Projeto não encontrado' });

    // Preserva quem pediu (se havia pedido em aberto); senão, exclusão direta sem solicitante.
    const solicitanteId = (projeto.status === 'pendente_exclusao' && projeto.exclusaoSolicitadaPorId)
      ? projeto.exclusaoSolicitadaPorId
      : null;
    // Motivo do corpo tem prioridade; senão preserva o do pedido em aberto; senão null.
    const motivo = motivoBody ?? projeto.motivoExclusao ?? null;

    const precheck = await precheckExclusao(id);
    if (!precheck.ok) {
      if (precheck.motivo === 'mes_fechado') {
        return res.status(409).json({
          error: 'Há alocação em mês fechado; reabra o mês antes de excluir',
          mesesFechados: precheck.mesesFechados,
        });
      }
      return res.status(404).json({ error: 'Projeto não encontrado' }); // corrida rara
    }

    try {
      const resultado = await executarExclusaoCascata(id, { solicitanteId, aprovadorId: userId, motivo });
      res.json(resultado);
    } catch (err) {
      if (err instanceof ExclusaoBloqueadaError) {
        return res.status(409).json({
          error: 'Há alocação em mês fechado; reabra o mês antes de excluir',
          mesesFechados: err.mesesFechados,
        });
      }
      throw err;
    }
  } catch (error) {
    console.error('Excluir direto error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
