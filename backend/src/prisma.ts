import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { configDoBanco } from './dbConfig.js';

// engineType = "client": sem binário Rust; a conexão vai pelo driver adapter.
// configDoBanco() lê DATABASE_URL e, se houver, a CA para TLS (DATABASE_SSL_CA).
const adapter = new PrismaMariaDb(configDoBanco());
const prisma = new PrismaClient({ adapter });

export default prisma;
