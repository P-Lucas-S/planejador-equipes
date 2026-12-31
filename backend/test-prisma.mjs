// Prisma Client para os scripts de teste/seed (engineType "client" exige driver adapter).
import 'dotenv/config';
import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { configDoBanco } from './src/dbConfig.ts';

export function novoPrisma(opts = {}) {
  return new PrismaClient({ ...opts, adapter: new PrismaMariaDb(configDoBanco()) });
}
export { Prisma };
