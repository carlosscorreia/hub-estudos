# Hub de Estudos

Plataforma web para organização de estudos por **cursos**, **matérias** e **assuntos**, com acompanhamento automático de progresso, catálogo de cursos pré-definidos e da comunidade, exportação de relatório em texto e painel administrativo.

## Estrutura do Projeto

```text
hub-estudos/
├── .gitignore
├── README.md
├── supabase/
│   ├── schema.sql
│   └── seed.sql
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── seed.js
│   ├── server.js
│   ├── config/
│   │   └── supabase.js
│   ├── controllers/
│   │   └── adminController.js
│   ├── middleware/
│   │   └── auth.js
│   └── routes/
│       └── adminRoutes.js
├── frontend/
│   ├── favicon.svg
│   ├── index.html
│   ├── dashboard.html
│   ├── catalogo.html
│   ├── curso.html
│   ├── admin/
│   │   └── index.html
│   ├── css/
│   │   ├── style.css
│   │   ├── auth.css
│   │   ├── dashboard.css
│   │   ├── catalogo.css
│   │   ├── curso.css
│   │   └── admin.css
│   └── js/
│       ├── config.js
│       ├── utils.js
│       ├── api.js
│       ├── auth.js
│       ├── header.js
│       ├── dashboard.js
│       ├── catalogo.js
│       ├── curso.js
│       └── admin.js
└── tests/
    ├── utils.test.js
    └── backend.test.js
```

## Tecnologias

- **Frontend:** HTML semântico, CSS modularizado e JavaScript puro (ES modules) integrado ao **Supabase** (`@supabase/supabase-js`)
- **Banco de Dados e Autenticação:** Supabase (PostgreSQL, Supabase Auth e Row-Level Security — RLS)
- **Backend Administrativo:** Node.js (`>=22`) e Express 5 para ações privilegiadas com `SUPABASE_SERVICE_ROLE_KEY` (remoção de conta no Auth e seed de administrador)

## Como Executar Localmente

### Pré-requisitos

- Node.js 22 ou superior
- Projeto configurado no [Supabase](https://supabase.com)

### 1. Configurar o Supabase

1. No **SQL Editor** do seu projeto Supabase, execute primeiro [supabase/schema.sql](supabase/schema.sql) para criar as tabelas, índices, triggers de criação de perfil/status e políticas RLS.
2. Em seguida, execute [supabase/seed.sql](supabase/seed.sql) (opcional caso use `npm run seed` no backend, que também popula os 4 cursos iniciais).

### 2. Configurar o Frontend

Edite [frontend/js/config.js](frontend/js/config.js) com as chaves públicas do seu projeto Supabase:

- `SUPABASE_URL`: URL do projeto Supabase
- `SUPABASE_ANON_KEY`: chave pública `anon` (nunca coloque `service_role` no frontend)
- `ADMIN_API_URL`: URL do backend administrativo (padrão local: `http://localhost:3000`)

Sirva a pasta `frontend/` com um servidor estático local (por exemplo, Live Server na porta `5500` ou `npx serve frontend`).

### 3. Configurar o Backend Administrativo (opcional para exclusão de alunos e seed)

```bash
cd backend
npm install
cp .env.example .env
```

Preencha as variáveis em `backend/.env`:

| Variável | Obrigatória | Descrição |
|---|---|---|
| `SUPABASE_URL` | Sim | URL do projeto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Sim | Chave privada `service_role` (somente backend) |
| `PORT` | Não | Porta da API (padrão: `3000`) |
| `CORS_ORIGINS` | Não | Origens permitidas separadas por vírgula |
| `ADMIN_SEED_EMAIL` | Não | E-mail do administrador inicial criado pelo seed |
| `ADMIN_SEED_PASSWORD` | Para seed | Senha inicial do administrador no seed (mín. 6 caracteres) |

Para criar o administrador inicial e popular os cursos pré-definidos:

```bash
npm run seed
```

Para iniciar o servidor administrativo:

```bash
npm start
```

Verificação de saúde disponível em `GET /health` e remoção segura de aluno em `DELETE /api/admin/alunos/:id` (exige Bearer token de administrador).

## Verificação e Testes

Na raiz do projeto:

```bash
node --test tests/*.test.js
```
