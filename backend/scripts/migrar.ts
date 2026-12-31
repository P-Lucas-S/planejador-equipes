// Aplica as migrations de prisma/migrations no banco de DATABASE_URL.
//
// Por que não `prisma migrate deploy`: o migrador do Prisma passa por um binário
// próprio (schema engine) e por outra configuração de TLS. Este script usa o
// mesmo driver e a mesma configuração do servidor (src/dbConfig.ts), então, se
// o app conecta, a migration também conecta.
//
// Compatível com o Prisma: registra cada migration em _prisma_migrations, no
// mesmo formato (nome + checksum sha256), e recusa rodar se uma migration já
// aplicada tiver sido alterada depois.
//
// Uso: npm run migrate
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mariadb from 'mariadb';
import { configDoBanco } from '../src/dbConfig.js';

const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../prisma/migrations');

async function main() {
  const cfg = configDoBanco();
  // Cria o banco se ainda não existir (TiDB Cloud, por exemplo, só traz "test").
  {
    const { database, ...semBanco } = cfg;
    const c0 = await mariadb.createConnection(semBanco);
    try {
      // Sem permissão de CREATE (banco já provisionado pelo provedor): segue;
      // se o banco de fato não existir, a conexão abaixo falha com mensagem clara.
      await c0.query(`CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, '')}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
        .catch(err => console.warn(`(aviso) não foi possível criar o banco: ${err.message}`));
    } finally {
      await c0.end();
    }
  }
  const conn = await mariadb.createConnection({ ...cfg, multipleStatements: true });
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS _prisma_migrations (
        id                  VARCHAR(36)  NOT NULL PRIMARY KEY,
        checksum            VARCHAR(64)  NOT NULL,
        finished_at         DATETIME(3)  NULL,
        migration_name      VARCHAR(255) NOT NULL,
        logs                TEXT         NULL,
        rolled_back_at      DATETIME(3)  NULL,
        started_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        applied_steps_count INT UNSIGNED NOT NULL DEFAULT 0
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);

    const aplicadas: { migration_name: string; checksum: string; finished_at: Date | null }[] =
      await conn.query('SELECT migration_name, checksum, finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL');
    const porNome = new Map(aplicadas.map(a => [a.migration_name, a]));

    const pastas = fs.readdirSync(DIR, { withFileTypes: true })
      .filter(d => d.isDirectory() && fs.existsSync(path.join(DIR, d.name, 'migration.sql')))
      .map(d => d.name)
      .sort();

    let novas = 0;
    for (const nome of pastas) {
      const sql = fs.readFileSync(path.join(DIR, nome, 'migration.sql'), 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');
      const ja = porNome.get(nome);
      if (ja) {
        if (!ja.finished_at) throw new Error(`Migration ${nome} começou e não terminou. Corrija o banco à mão antes de seguir.`);
        if (ja.checksum !== checksum) throw new Error(`Migration ${nome} foi alterada depois de aplicada (checksum diferente).`);
        continue;
      }
      const id = crypto.randomUUID();
      await conn.query(
        'INSERT INTO _prisma_migrations (id, checksum, migration_name, started_at) VALUES (?, ?, ?, NOW(3))',
        [id, checksum, nome],
      );
      console.log(`→ aplicando ${nome}`);
      await conn.query(sql);
      await conn.query('UPDATE _prisma_migrations SET finished_at = NOW(3), applied_steps_count = 1 WHERE id = ?', [id]);
      novas++;
    }
    console.log(novas ? `✅ ${novas} migration(s) aplicada(s).` : '✅ Banco já está atualizado.');
  } finally {
    await conn.end();
  }
}

main().catch(err => {
  console.error('❌ Falha na migration:', err.message);
  process.exit(1);
});
