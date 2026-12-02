-- Schema relacional e políticas de segurança (RLS) do Hub de Estudos

create extension if not exists pgcrypto;

-- ─── Tabelas ──────────────────────────────────────────────

create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 2 and 100),
  email text not null unique,
  role text not null default 'aluno' check (role in ('aluno', 'admin')),
  linkedin text check (linkedin is null or char_length(linkedin) <= 200),
  meta_horas_semana integer check (meta_horas_semana is null or (meta_horas_semana >= 1 and meta_horas_semana <= 168)),
  bio text check (bio is null or char_length(bio) <= 500),
  criado_em timestamptz not null default now()
);

create table if not exists public.cursos (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.perfis (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 200),
  instituicao text check (instituicao is null or char_length(instituicao) <= 200),
  data_inicio date default current_date,
  previsao date,
  status text not null default 'em andamento' check (status in ('não iniciado', 'em andamento', 'concluído')),
  origem text not null default 'personalizado' check (origem in ('catalogo', 'personalizado')),
  nota_final numeric(4, 2) check (nota_final is null or (nota_final >= 0 and nota_final <= 10)),
  certificado_url text check (certificado_url is null or char_length(certificado_url) <= 500),
  criado_em timestamptz not null default now()
);

create table if not exists public.materias (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.cursos (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 200),
  status text not null default 'não iniciada' check (status in ('não iniciada', 'em andamento', 'concluída')),
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists public.assuntos (
  id uuid primary key default gen_random_uuid(),
  materia_id uuid not null references public.materias (id) on delete cascade,
  titulo text not null check (char_length(trim(titulo)) between 1 and 200),
  status text not null default 'não iniciado' check (status in ('não iniciado', 'em andamento', 'concluído')),
  prioridade text not null default 'média' check (prioridade in ('baixa', 'média', 'alta')),
  anotacao text not null default '' check (char_length(anotacao) <= 2000),
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists public.catalogo_cursos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(trim(nome)) between 1 and 200),
  categoria text not null default 'Técnico' check (char_length(trim(categoria)) between 1 and 60),
  instituicao_padrao text check (instituicao_padrao is null or char_length(instituicao_padrao) <= 200),
  origem text not null default 'sistema' check (origem in ('sistema', 'comunidade')),
  criado_por uuid references public.perfis (id) on delete set null,
  aprovado boolean not null default false,
  materias jsonb not null default '[]'::jsonb check (jsonb_typeof(materias) = 'array'),
  criado_em timestamptz not null default now()
);

-- ─── Índices ──────────────────────────────────────────────

create index if not exists idx_cursos_aluno_id on public.cursos (aluno_id);
create index if not exists idx_materias_curso_id on public.materias (curso_id);
create index if not exists idx_assuntos_materia_id on public.assuntos (materia_id);
create index if not exists idx_assuntos_status on public.assuntos (status);
create index if not exists idx_catalogo_aprovado_origem on public.catalogo_cursos (aprovado, origem);

-- ─── Funções auxiliares e triggers ────────────────────────

-- SECURITY DEFINER evita recursão infinita ao consultar public.perfis dentro de políticas RLS
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.perfis
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.perfis
  where id = auth.uid();
$$;

-- Cria o perfil do aluno automaticamente no cadastro do Supabase Auth (sempre com role 'aluno')
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text;
begin
  v_nome := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Aluno'
  );

  if char_length(v_nome) < 2 then
    v_nome := 'Aluno';
  elsif char_length(v_nome) > 100 then
    v_nome := left(v_nome, 100);
  end if;

  insert into public.perfis (id, nome, email, role)
  values (new.id, v_nome, lower(trim(new.email)), 'aluno')
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.recalcular_status_curso(p_curso_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
  v_concluidos integer;
  v_ativos integer;
  v_novo_status text;
begin
  select
    count(a.*),
    count(a.*) filter (where a.status = 'concluído'),
    count(a.*) filter (where a.status <> 'não iniciado')
  into v_total, v_concluidos, v_ativos
  from public.assuntos a
  join public.materias m on m.id = a.materia_id
  where m.curso_id = p_curso_id;

  if v_total = 0 then
    v_novo_status := 'não iniciado';
  elsif v_concluidos = v_total then
    v_novo_status := 'concluído';
  elsif v_ativos > 0 then
    v_novo_status := 'em andamento';
  else
    v_novo_status := 'não iniciado';
  end if;

  update public.cursos
  set status = v_novo_status
  where id = p_curso_id and status is distinct from v_novo_status;
end;
$$;

create or replace function public.sync_status_apos_assunto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_materia_id uuid;
  v_curso_id uuid;
  v_total integer;
  v_concluidos integer;
  v_ativos integer;
  v_novo_status text;
begin
  v_materia_id := coalesce(new.materia_id, old.materia_id);

  select curso_id into v_curso_id
  from public.materias
  where id = v_materia_id;

  if v_curso_id is null then
    return null;
  end if;

  select
    count(*),
    count(*) filter (where status = 'concluído'),
    count(*) filter (where status <> 'não iniciado')
  into v_total, v_concluidos, v_ativos
  from public.assuntos
  where materia_id = v_materia_id;

  if v_total > 0 and v_concluidos = v_total then
    v_novo_status := 'concluída';
  elsif v_ativos > 0 then
    v_novo_status := 'em andamento';
  else
    v_novo_status := 'não iniciada';
  end if;

  update public.materias
  set status = v_novo_status
  where id = v_materia_id and status is distinct from v_novo_status;

  perform public.recalcular_status_curso(v_curso_id);
  return null;
end;
$$;

drop trigger if exists trg_assuntos_sync_status on public.assuntos;
create trigger trg_assuntos_sync_status
  after insert or update of status or delete on public.assuntos
  for each row execute function public.sync_status_apos_assunto();

create or replace function public.sync_status_apos_delete_materia()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalcular_status_curso(old.curso_id);
  return null;
end;
$$;

drop trigger if exists trg_materias_delete_sync_curso on public.materias;
create trigger trg_materias_delete_sync_curso
  after delete on public.materias
  for each row execute function public.sync_status_apos_delete_materia();

-- ─── Row-Level Security (RLS) ─────────────────────────────

alter table public.perfis enable row level security;
alter table public.cursos enable row level security;
alter table public.materias enable row level security;
alter table public.assuntos enable row level security;
alter table public.catalogo_cursos enable row level security;

-- perfis
drop policy if exists "perfis_select_proprio_ou_admin" on public.perfis;
create policy "perfis_select_proprio_ou_admin"
  on public.perfis for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "perfis_update_proprio_sem_escalar_role" on public.perfis;
create policy "perfis_update_proprio_sem_escalar_role"
  on public.perfis for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id and role = public.current_user_role());

-- cursos
drop policy if exists "cursos_select_dono_ou_admin" on public.cursos;
create policy "cursos_select_dono_ou_admin"
  on public.cursos for select
  to authenticated
  using (auth.uid() = aluno_id or public.is_admin());

drop policy if exists "cursos_insert_dono" on public.cursos;
create policy "cursos_insert_dono"
  on public.cursos for insert
  to authenticated
  with check (auth.uid() = aluno_id);

drop policy if exists "cursos_update_dono" on public.cursos;
create policy "cursos_update_dono"
  on public.cursos for update
  to authenticated
  using (auth.uid() = aluno_id)
  with check (auth.uid() = aluno_id);

drop policy if exists "cursos_delete_dono" on public.cursos;
create policy "cursos_delete_dono"
  on public.cursos for delete
  to authenticated
  using (auth.uid() = aluno_id);

-- materias
drop policy if exists "materias_select_dono_ou_admin" on public.materias;
create policy "materias_select_dono_ou_admin"
  on public.materias for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.cursos c
      where c.id = curso_id and c.aluno_id = auth.uid()
    )
  );

drop policy if exists "materias_insert_dono" on public.materias;
create policy "materias_insert_dono"
  on public.materias for insert
  to authenticated
  with check (
    exists (
      select 1 from public.cursos c
      where c.id = curso_id and c.aluno_id = auth.uid()
    )
  );

drop policy if exists "materias_update_dono" on public.materias;
create policy "materias_update_dono"
  on public.materias for update
  to authenticated
  using (
    exists (
      select 1 from public.cursos c
      where c.id = curso_id and c.aluno_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.cursos c
      where c.id = curso_id and c.aluno_id = auth.uid()
    )
  );

drop policy if exists "materias_delete_dono" on public.materias;
create policy "materias_delete_dono"
  on public.materias for delete
  to authenticated
  using (
    exists (
      select 1 from public.cursos c
      where c.id = curso_id and c.aluno_id = auth.uid()
    )
  );

-- assuntos
drop policy if exists "assuntos_select_dono_ou_admin" on public.assuntos;
create policy "assuntos_select_dono_ou_admin"
  on public.assuntos for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.materias m
      join public.cursos c on c.id = m.curso_id
      where m.id = materia_id and c.aluno_id = auth.uid()
    )
  );

drop policy if exists "assuntos_insert_dono" on public.assuntos;
create policy "assuntos_insert_dono"
  on public.assuntos for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.materias m
      join public.cursos c on c.id = m.curso_id
      where m.id = materia_id and c.aluno_id = auth.uid()
    )
  );

drop policy if exists "assuntos_update_dono" on public.assuntos;
create policy "assuntos_update_dono"
  on public.assuntos for update
  to authenticated
  using (
    exists (
      select 1
      from public.materias m
      join public.cursos c on c.id = m.curso_id
      where m.id = materia_id and c.aluno_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.materias m
      join public.cursos c on c.id = m.curso_id
      where m.id = materia_id and c.aluno_id = auth.uid()
    )
  );

drop policy if exists "assuntos_delete_dono" on public.assuntos;
create policy "assuntos_delete_dono"
  on public.assuntos for delete
  to authenticated
  using (
    exists (
      select 1
      from public.materias m
      join public.cursos c on c.id = m.curso_id
      where m.id = materia_id and c.aluno_id = auth.uid()
    )
  );

-- catalogo_cursos
drop policy if exists "catalogo_select_aprovados_ou_autor_ou_admin" on public.catalogo_cursos;
create policy "catalogo_select_aprovados_ou_autor_ou_admin"
  on public.catalogo_cursos for select
  to authenticated
  using (aprovado = true or criado_por = auth.uid() or public.is_admin());

drop policy if exists "catalogo_insert_comunidade_pendente" on public.catalogo_cursos;
create policy "catalogo_insert_comunidade_pendente"
  on public.catalogo_cursos for insert
  to authenticated
  with check (
    auth.uid() = criado_por
    and origem = 'comunidade'
    and aprovado = false
  );

drop policy if exists "catalogo_update_admin" on public.catalogo_cursos;
create policy "catalogo_update_admin"
  on public.catalogo_cursos for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "catalogo_delete_admin" on public.catalogo_cursos;
create policy "catalogo_delete_admin"
  on public.catalogo_cursos for delete
  to authenticated
  using (public.is_admin());
