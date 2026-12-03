# Hub de Estudos

Plataforma web para organização de estudos por **cursos**, **matérias** e **assuntos**, com acompanhamento de progresso percentual, catálogo de cursos pré-definidos e da comunidade, exportação de relatório em texto e painel administrativo.

## Estrutura do Projeto

```text
hub-estudos/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── seed.js
│   ├── server.js
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── adminController.js
│   │   ├── alunoController.js
│   │   ├── authController.js
│   │   └── catalogoController.js
│   ├── middleware/
│   │   ├── auth.js
│   │   └── rateLimiter.js
│   ├── models/
│   │   ├── Aluno.js
│   │   └── Catalogo.js
│   ├── routes/
│   │   ├── adminRoutes.js
│   │   ├── alunoRoutes.js
│   │   ├── authRoutes.js
│   │   └── catalogoRoutes.js
│   └── supabase/
│       └── schema.sql
└── frontend/
    ├── index.html
    ├── dashboard.html
    ├── catalogo.html
    ├── curso.html
    ├── admin/
    │   └── index.html
    ├── css/
    │   ├── style.css
    │   ├── auth.css
    │   ├── dashboard.css
    │   ├── catalogo.css
    │   ├── curso.css
    │   └── admin.css
    └── js/
        ├── api.js
        ├── auth.js
        ├── header.js
        ├── dashboard.js
        ├── catalogo.js
        ├── curso.js
        └── admin.js
```

## Tecnologias

- **Frontend:** HTML5, CSS3 modularizado e JavaScript puro (`fetch` API)
- **Backend:** Node.js (`>=22`), Express 5, `@supabase/supabase-js`, JWT (`jsonwebtoken`), `bcryptjs`, `express-rate-limit`
- **Banco de Dados:** Supabase (PostgreSQL)

## Como Executar Localmente

### Pré-requisitos

- Node.js 22 ou superior
- Projeto no Supabase com as tabelas criadas via `backend/supabase/schema.sql`

### 1. Configurar o Backend

```bash
cd backend
npm install
cp .env.example .env
```

Preencha as variáveis no arquivo `backend/.env`:

| Variável | Obrigatória | Descrição |
|---|---|---|
| `SUPABASE_URL` | Sim | URL do projeto no Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Sim | Chave `service_role` do Supabase |
| `JWT_SECRET` | Sim | Segredo usado para assinar tokens JWT |
| `PORT` | Não | Porta da API (padrão: `3000`) |
| `CORS_ORIGINS` | Não | Lista separada por vírgulas de origens permitidas |
| `ADMIN_SEED_EMAIL` | Não | E-mail do administrador inicial criado pelo seed |
| `ADMIN_SEED_PASSWORD` | Para seed | Senha inicial do administrador no seed |

Para popular o catálogo inicial (4 cursos pré-definidos) e criar o administrador:

```bash
npm run seed
```

Para iniciar a API:

```bash
npm start
```

O servidor ficará disponível em `http://localhost:3000` (verificação em `GET /health`).

### 2. Executar o Frontend

Sirva a pasta `frontend/` com um servidor estático local (por exemplo, Live Server na porta `5500` ou `npx serve frontend`). Quando acessado via `localhost` ou `127.0.0.1`, `frontend/js/api.js` aponta automaticamente para `http://localhost:3000`.

## Endpoints Principais

### Autenticação (`/api/auth`)
- `POST /api/auth/register` — Cadastro de aluno (rate limit: 5 por hora)
- `POST /api/auth/login` — Login e emissão de token JWT com validade de 7 dias (rate limit: 10 a cada 15 min)

### Aluno (`/api/alunos`, requer Bearer token)
- `GET /api/alunos/me` / `PUT /api/alunos/me` — Consultar e atualizar perfil (`linkedin`, `meta_horas_semana`, `bio`)
- `POST /api/alunos/me/cursos` / `PUT /api/alunos/me/cursos/:cId` / `DELETE /api/alunos/me/cursos/:cId`
- `POST /api/alunos/me/cursos/:cId/materias` / `PUT .../materias/:mId` / `DELETE .../materias/:mId`
- `POST /api/alunos/me/cursos/:cId/materias/:mId/assuntos` / `PUT .../assuntos/:aId` / `DELETE .../assuntos/:aId`

### Catálogo (`/api/catalogo`)
- `GET /api/catalogo` — Lista cursos aprovados (aceita `?busca=` e `?categoria=`)
- `POST /api/catalogo` — Envia curso personalizado para aprovação (autenticado)
- `PUT /api/catalogo/:id/aprovar` — Aprova curso da comunidade (somente admin)

### Administração (`/api/admin`, requer perfil `admin`)
- `GET /api/admin/dashboard` — Totais de alunos, cursos, assuntos concluídos e pendentes
- `GET /api/admin/alunos` — Lista paginada (`?page=&limit=`)
- `GET /api/admin/alunos/:id` / `DELETE /api/admin/alunos/:id`
- `GET /api/admin/pendentes` — Cursos da comunidade aguardando aprovação
- `GET /api/admin/cursos` — Lista cursos de todos os alunos com progresso
- `GET /api/admin/assuntos-concluidos` — Lista assuntos concluídos

## Próximos Passos Planejados

- Isolar completamente as funções e rotas administrativas remanescentes (ex.: aprovação de catálogo) do módulo de aluno.
