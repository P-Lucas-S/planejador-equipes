// Configuração da conexão MySQL/MariaDB a partir das variáveis de ambiente.
//
//   DATABASE_URL     mysql://usuario:senha@host:porta/banco[?ssl-mode=REQUIRED]
//   DATABASE_SSL_CA  (opcional) certificado da CA do provedor, em PEM.
//                    Aceita o conteúdo do arquivo (-----BEGIN CERTIFICATE-----…)
//                    ou o caminho até ele. Com CA, a conexão usa TLS e valida o
//                    certificado do servidor (é o caso de bancos gerenciados,
//                    como o Aiven, que exigem SSL).
//   DATABASE_SSL     (opcional) "true" = TLS validando contra as CAs públicas
//                    do sistema, para provedores com certificado público
//                    (ex.: TiDB Cloud). Também ligado por ?sslaccept=strict
//                    na URL (formato que o TiDB Cloud mostra para o Prisma).
//
// Sem nenhum dos dois a conexão segue sem TLS, que é o caso do banco local.
// Usado pelo servidor, pelo migrador e pelos scripts de teste.
import fs from 'fs';

export interface ConfigBanco {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit: number;
  ssl?: { ca?: string; rejectUnauthorized: boolean };
}

export function lerCa(valor = process.env.DATABASE_SSL_CA): string | undefined {
  const v = valor?.trim();
  if (!v) return undefined;
  // Variáveis de ambiente às vezes chegam com "\n" literal no lugar da quebra.
  if (v.includes('-----BEGIN')) return v.replace(/\\n/g, '\n');
  return fs.readFileSync(v, 'utf8');
}

export function configDoBanco(url = process.env.DATABASE_URL): ConfigBanco {
  if (!url) throw new Error('DATABASE_URL não definida.');
  const u = new URL(url);
  if (u.protocol !== 'mysql:' && u.protocol !== 'mariadb:') {
    throw new Error(`DATABASE_URL deve começar com mysql:// (recebido ${u.protocol}//)`);
  }
  const ca = lerCa();
  const tlsPublico = process.env.DATABASE_SSL === 'true' || u.searchParams.get('sslaccept') === 'strict';
  return {
    host:     u.hostname,
    port:     Number(u.port || 3306),
    user:     decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, '')),
    connectionLimit: Number(process.env.DATABASE_POOL ?? 5),
    ...(ca ? { ssl: { ca, rejectUnauthorized: true } }
           : tlsPublico ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}
