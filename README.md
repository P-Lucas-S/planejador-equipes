# Planejador de Equipes

Planejamento de capacidade para equipes compartilhadas entre vários gestores: quem trabalha em qual projeto, quantas horas por mês, sem estourar ninguém.

> **Demo:** [planejador-equipes.onrender.com](https://planejador-equipes.onrender.com) · dados fictícios, um clique por perfil (gestor, chefia, diretoria, admin). No plano gratuito, o primeiro acesso pode levar ~1 minuto para acordar o servidor.
>
> **Status:** P0 e P1 concluídas (base, marcos de entrega e capacidade por pessoa).

![Grid de alocação](docs/prints/02-grid.png)

## O problema

Uma mesma pessoa trabalha em vários projetos, e cada projeto tem um gestor diferente. Cada gestor vê só o próprio pedaço. O resultado conhecido é gente com 260h planejadas num mês de 220h, e ninguém percebe até a entrega atrasar.

## O que o sistema garante

- **Capacidade por pessoa, garantida por transação.** Cada colaborador tem a sua capacidade mensal (220h em tempo integral, 120h em meio período, etc.). Toda escrita de alocação trava a linha do colaborador (`SELECT … FOR UPDATE`), lê a capacidade na mesma linha travada, reconta o mês somando *todos* os gestores e bloqueia se passar. Os testes de concorrência disparam requisições simultâneas e provam que o limite não fura.
- **Grid de alocação** por mês, com uma barra de saldo que separa "suas horas" das "horas de outros gestores".
- **Remanejamento entre gestores.** Um gestor pede horas de alguém que já está lotado, os outros gestores cedem parcelas, e a transferência sai de um projeto e entra no outro sem mudar o total da pessoa no mês.
- **Fechamento de mês.** Mês fechado vira somente leitura para todos, inclusive o admin.
- **Priorização explicável.** Os projetos são ordenados pelo prazo do próximo marco e pelas horas pendentes, e cada linha diz em texto por que está naquela posição.
- **Dashboards por papel.** A mesma tela se adapta ao papel, e o backend recorta o payload. A diretoria vê só agregados, nunca nomes.
- **Planejado ≠ realizado.** Nenhum caminho do sistema converte horas planejadas em horas trabalhadas.

## Stack

| Camada | Tecnologia |
|---|---|
| Backend | Node 22, Express, TypeScript, Prisma 6 (`engineType = "client"` + `@prisma/adapter-mariadb`) |
| Banco | MySQL / MariaDB |
| Frontend | React 19, Vite, Tailwind 4, tema claro/escuro |
| Testes | scripts de integração `backend/test-*.mjs` contra a API em execução, validados em MariaDB 10.11 e MySQL 8 com TLS |
| Deploy | Render (API + frontend num serviço) + TiDB Cloud Starter (MySQL serverless), via [`render.yaml`](render.yaml) |

## Rodando localmente

```bash
# 1. Banco: crie um banco vazio "planejador" no MySQL/MariaDB
# 2. Configure o backend
cp .env.example backend/.env           # ajuste DATABASE_URL e JWT_SECRET
cd backend && npm install
npm run migrate                        # aplica as migrations (prisma/migrations)
npm run dev                            # API em :3001; o boot recria os dados fictícios
# 3. Frontend (outro terminal)
cd frontend && npm install && npm run dev   # http://localhost:5173
```

**Logins de demonstração:** `admin@sistema.dev` / `admin123`, `gestor1@sistema.dev` / `gestor123`, `chefe@sistema.dev` / `chefe123`, `diretor@sistema.dev` / `diretor123`. Todos os dados são fictícios.

**Testes:** com a API rodando, execute `cd backend && node test-concorrencia.mjs` (ou qualquer `test-*.mjs`). Para um cenário mais rico nos dashboards, rode `node seed-dashboards.mjs`. O `test-exclusao-cascata.mjs` importa TypeScript direto, então roda com `node --import tsx/esm test-exclusao-cascata.mjs`.

## Telas

| | |
|---|---|
| ![Login da demo](docs/prints/01-login.png) | ![Prioridades](docs/prints/03-prioridades.png) |
| ![Capacidade](docs/prints/04-capacidade.png) | ![Visão da diretoria](docs/prints/05-diretoria.png) |

## Deploy da demo

O `render.yaml` descreve um serviço web gratuito no Render que compila o frontend e o serve pelo próprio Express. Na subida, `npm run migrate` aplica as migrations. Com `DEMO_MODE=true`, o seed recria os dados fictícios e desloca o calendário para o mês corrente.

O migrador (`backend/scripts/migrar.ts`) usa o mesmo driver e a mesma configuração de TLS do servidor (`backend/src/dbConfig.ts`), cria o banco se ele não existir e registra as migrations em `_prisma_migrations` no formato do Prisma. Para um MySQL gerenciado, defina `DATABASE_URL` e o TLS: `DATABASE_SSL=true` para certificado público (TiDB Cloud) ou `DATABASE_SSL_CA` para CA própria (Aiven).

A trava de capacidade não depende de recurso específico de um banco: a linha do colaborador é travada com `SELECT … FOR UPDATE` e a transação roda em `READ COMMITTED`, então a soma lida depois da trava sempre inclui o que a transação concorrente acabou de gravar. Funciona do mesmo jeito em MySQL, MariaDB e TiDB.

## Origem

O Planejador de Equipes foi derivado de um sistema que desenvolvi para uma organização real. Nesta versão genérica ficou de fora toda a camada específica daquele domínio, inclusive a financeira. Nenhum dado real foi trazido.
