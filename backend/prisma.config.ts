import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Sem datasource aqui: `prisma generate` (no postinstall) não precisa do banco,
// e as migrations rodam pelo scripts/migrar.ts com a configuração do servidor.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
});
