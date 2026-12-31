import prisma from '../prisma.js';

// Erros de "não consegui falar com o banco" (desligado, acordando, rede),
// diferentes de erro de consulta. Na demo, o MySQL gratuito pode estar
// desligado por inatividade: aí a API responde 503 com mensagem clara.
export function ehErroDeConexao(err: unknown): boolean {
  const e = err as { message?: string; code?: string; cause?: unknown } | undefined;
  const texto = [e?.code, e?.message, (e?.cause as { code?: string; message?: string } | undefined)?.code,
                 (e?.cause as { message?: string } | undefined)?.message].filter(Boolean).join(' ');
  return /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ECONNRESET|EHOSTUNREACH|pool timeout|connection timeout|timeout.*connect|connect.*timeout|Can't reach database|ER_GET_CONNECTION_TIMEOUT|retrieve connection/i.test(texto);
}

export const MSG_BANCO_INDISPONIVEL =
  'O banco de dados está indisponível no momento. Na demo (plano gratuito) ele pode estar acordando: tente de novo em 1 minuto.';

// SELECT 1 com tempo-limite curto, para o /api/health.
export async function bancoResponde(ms = 4000): Promise<boolean> {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
    ]);
    return true;
  } catch {
    return false;
  }
}
