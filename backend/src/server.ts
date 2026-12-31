import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
}
import { initDb } from './db.js';
import { bancoResponde } from './lib/banco.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import profileRoutes from './routes/profile.js';
import notificationRoutes from './routes/notifications.js';
import colaboradoresRoutes from './routes/colaboradores.js';
import projetosRoutes from './routes/projetos.js';
import macrosRoutes from './routes/macros.js';
import alocacoesRoutes from './routes/alocacoes.js';
import fechamentosRoutes from './routes/fechamentos.js';
import remanejamentoRoutes from './routes/remanejamento.js';
import categoriasRoutes from './routes/categorias.js';
import profissoesRoutes from './routes/profissoes.js';
import priorizacaoRoutes from './routes/priorizacao.js';
import dashboardsRoutes from './routes/dashboards.js';
import configPriorizacaoRoutes from './routes/configPriorizacao.js';

const BOOT_TIME = new Date();

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
}));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/colaboradores', colaboradoresRoutes);
app.use('/api/projetos', projetosRoutes);
app.use('/api/projetos/:projetoId/macros', macrosRoutes);
app.use('/api/alocacoes', alocacoesRoutes);
app.use('/api/fechamentos', fechamentosRoutes);
app.use('/api/remanejamento', remanejamentoRoutes);
app.use('/api/categorias', categoriasRoutes);
app.use('/api/profissoes', profissoesRoutes);
app.use('/api/priorizacao', priorizacaoRoutes);
app.use('/api/dashboards', dashboardsRoutes);
app.use('/api/config/priorizacao', configPriorizacaoRoutes);

const DEMO_MODE = process.env.DEMO_MODE === 'true';

// Sempre 200 (o Render usa esta rota como health check e não deve reiniciar o
// serviço só porque o banco está fora); o campo `banco` diz se o MySQL responde.
// Também serve de "ping" periódico para o banco gratuito não ser desligado.
app.get('/api/health', async (_req, res) => {
  const uptimeSeconds = Math.floor((Date.now() - BOOT_TIME.getTime()) / 1000);
  const banco = (await bancoResponde()) ? 'ok' : 'indisponivel';
  res.json({
    status: 'ok',
    banco,
    ambiente: process.env.NODE_ENV,
    demo: DEMO_MODE,
    bootTime: BOOT_TIME.toISOString(),
    uptimeSeconds,
    uptimeHuman: formatUptime(uptimeSeconds),
    pid: process.pid,
    port: Number(PORT),
  });
});

// Rotas /api inexistentes respondem 404 em JSON (não caem no index.html abaixo).
app.use('/api', (_req, res) => { res.status(404).json({ error: 'Rota não encontrada' }); });

// ── Frontend compilado (produção: um único serviço serve API + SPA) ─────────
// FRONTEND_DIST aponta para o build do Vite; por padrão, ../frontend/dist.
const FRONTEND_DIST = path.resolve(process.env.FRONTEND_DIST ?? path.join(process.cwd(), '../frontend/dist'));
if (fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
  app.use(express.static(FRONTEND_DIST, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(FRONTEND_DIST, 'index.html')));
}

// ── Boot ────────────────────────────────────────────────────────────────────
// O seed APAGA e recria todos os dados. Roda:
//   - sempre em desenvolvimento (banco local descartável);
//   - em produção, só com DEMO_MODE=true (a demo pública volta ao estado
//     inicial a cada reinício). Fora disso, produção nunca é semeada.
const SEMEAR = process.env.NODE_ENV !== 'production' || DEMO_MODE;

if (!process.env.VERCEL) {
  (SEMEAR ? initDb() : Promise.resolve()).then(() => {
    app.listen(Number(PORT), '0.0.0.0', () => {
      console.log(`Backend running on http://localhost:${PORT}${DEMO_MODE ? ' (modo demo)' : ''}`);
    });
  }).catch(err => {
    console.error('Falha ao iniciar:', err);
    process.exit(1);
  });
}

export default app;
