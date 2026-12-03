-- Tabela de alunos (usuários do sistema)
create table if not exists alunos (
  id uuid primary key default gen_random_uuid(),
  nome varchar(100) not null,
  email text not null unique,
  senha text not null,
  role text not null default 'aluno' check (role in ('aluno', 'admin')),
  linkedin varchar(200),
  meta_horas_semana integer check (meta_horas_semana >= 1 and meta_horas_semana <= 168),
  bio varchar(500),
  criado_em timestamptz not null default now()
);

-- Tabela de cursos de cada aluno
create table if not exists cursos (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references alunos(id) on delete cascade,
  nome varchar(200) not null,
  instituicao varchar(200),
  data_inicio text,
  previsao text,
  status text not null default 'em andamento' check (status in ('não iniciado', 'em andamento', 'concluído')),
  origem text not null default 'personalizado' check (origem in ('catalogo', 'personalizado')),
  nota_final numeric(4, 2) check (nota_final >= 0 and nota_final <= 10),
  certificado_url varchar(500),
  criado_em timestamptz not null default now()
);

-- Tabela com as matérias de cada curso
create table if not exists materias (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references cursos(id) on delete cascade,
  nome varchar(200) not null,
  status text not null default 'não iniciada' check (status in ('não iniciada', 'em andamento', 'concluída')),
  criado_em timestamptz not null default now()
);

-- Tabela de assuntos de cada matéria
create table if not exists assuntos (
  id uuid primary key default gen_random_uuid(),
  materia_id uuid not null references materias(id) on delete cascade,
  titulo varchar(200) not null,
  status text not null default 'não iniciado' check (status in ('não iniciado', 'em andamento', 'concluído')),
  prioridade text not null default 'média' check (prioridade in ('baixa', 'média', 'alta')),
  anotacao varchar(2000) not null default '',
  criado_em timestamptz not null default now()
);

-- Tabela de catálogo de cursos 
create table if not exists catalogo (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria text not null default 'Técnico',
  instituicao_padrao text,
  origem text not null default 'sistema' check (origem in ('sistema', 'comunidade')),
  criado_por uuid references alunos(id) on delete set null,
  aprovado boolean not null default false,
  materias jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default now()
);
