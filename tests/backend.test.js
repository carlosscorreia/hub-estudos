import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { criarApp, validarUuid, removerAlunoHandler } = require('../backend/server.js');
const { criarMiddlewareAdmin } = require('../backend/auth.js');
const { CURSOS_INICIAIS, popularCatalogo } = require('../backend/seed.js');

function criarMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function criarMockSupabaseAdmin({
  authUser = { id: '11111111-1111-1111-1111-111111111111', email: 'admin@exemplo.com' },
  authError = null,
  perfilPorId = {
    '11111111-1111-1111-1111-111111111111': { id: '11111111-1111-1111-1111-111111111111', nome: 'Admin', role: 'admin' },
    '22222222-2222-2222-2222-222222222222': { id: '22222222-2222-2222-2222-222222222222', nome: 'Aluno Teste', role: 'aluno' }
  },
  deleteError = null
} = {}) {
  return {
    auth: {
      getUser: async () => ({ data: { user: authUser }, error: authError }),
      admin: {
        deleteUser: async () => ({ error: deleteError })
      }
    },
    from: () => ({
      select: () => ({
        eq: (_col, valor) => ({
          maybeSingle: async () => ({ data: perfilPorId[valor] ?? null, error: null })
        })
      })
    })
  };
}

test('validarUuid valida formatos corretamente', () => {
  assert.equal(validarUuid('11111111-1111-1111-1111-111111111111'), true);
  assert.equal(validarUuid('nao-e-uuid'), false);
});

test('removerAlunoHandler rejeita UUID inválido, auto-remoção, inexistente e admin', async () => {
  const adminId = '11111111-1111-1111-1111-111111111111';
  const targetId = '22222222-2222-2222-2222-222222222222';
  const outroAdminId = '33333333-3333-3333-3333-333333333333';
  const mockSupabase = criarMockSupabaseAdmin({
    perfilPorId: {
      [targetId]: { id: targetId, nome: 'Aluno Teste', role: 'aluno' },
      [outroAdminId]: { id: outroAdminId, nome: 'Outro Admin', role: 'admin' }
    }
  });

  const resUuid = criarMockRes();
  await removerAlunoHandler(mockSupabase, { params: { id: 'abc' }, admin: { id: adminId } }, resUuid);
  assert.equal(resUuid.statusCode, 400);

  const resSelf = criarMockRes();
  await removerAlunoHandler(mockSupabase, { params: { id: adminId }, admin: { id: adminId } }, resSelf);
  assert.equal(resSelf.statusCode, 403);

  const res404 = criarMockRes();
  await removerAlunoHandler(mockSupabase, { params: { id: '44444444-4444-4444-4444-444444444444' }, admin: { id: adminId } }, res404);
  assert.equal(res404.statusCode, 404);

  const resAdmin = criarMockRes();
  await removerAlunoHandler(mockSupabase, { params: { id: outroAdminId }, admin: { id: adminId } }, resAdmin);
  assert.equal(resAdmin.statusCode, 403);

  const resOk = criarMockRes();
  await removerAlunoHandler(mockSupabase, { params: { id: targetId }, admin: { id: adminId } }, resOk);
  assert.equal(resOk.statusCode, 200);
  assert.equal(resOk.body.sucesso, true);
});

test('middleware verificarAdmin bloqueia token ausente, inválido e usuário não-admin', async () => {
  const mwComum = criarMiddlewareAdmin(
    criarMockSupabaseAdmin({
      perfilPorId: { '11111111-1111-1111-1111-111111111111': { id: '11111111-1111-1111-1111-111111111111', role: 'aluno' } }
    })
  );

  const resSemToken = criarMockRes();
  await mwComum({ headers: {} }, resSemToken, () => {});
  assert.equal(resSemToken.statusCode, 401);

  const resProibido = criarMockRes();
  await mwComum({ headers: { authorization: 'Bearer token-teste' } }, resProibido, () => {});
  assert.equal(resProibido.statusCode, 403);

  let chamouNext = false;
  const mwAdmin = criarMiddlewareAdmin(criarMockSupabaseAdmin());
  const reqAdmin = { headers: { authorization: 'Bearer token-teste' } };
  await mwAdmin(reqAdmin, criarMockRes(), () => {
    chamouNext = true;
  });
  assert.equal(chamouNext, true);
  assert.equal(reqAdmin.admin.email, 'admin@exemplo.com');
});

test('app Express responde /health, protege DELETE /api/admin/alunos/:id e bloqueia CORS inválido', async () => {
  const app = criarApp(criarMockSupabaseAdmin());
  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const resHealth = await fetch(`${base}/health`);
    assert.equal(resHealth.status, 200);
    const jsonHealth = await resHealth.json();
    assert.equal(jsonHealth.status, 'ok');

    const resCorsBloqueado = await fetch(`${base}/health`, {
      headers: { Origin: 'https://origem-nao-permitida.exemplo' }
    });
    assert.equal(resCorsBloqueado.status, 403);

    const resSemAuth = await fetch(`${base}/api/admin/alunos/22222222-2222-2222-2222-222222222222`, {
      method: 'DELETE'
    });
    assert.equal(resSemAuth.status, 401);

    const resDeleteOk = await fetch(`${base}/api/admin/alunos/22222222-2222-2222-2222-222222222222`, {
      method: 'DELETE',
      headers: {
        Origin: 'https://hub-estudo.vercel.app',
        Authorization: 'Bearer token-valido'
      }
    });
    assert.equal(resDeleteOk.status, 200);
    const jsonDelete = await resDeleteOk.json();
    assert.equal(jsonDelete.sucesso, true);

    const res404 = await fetch(`${base}/nao-existe`);
    assert.equal(res404.status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('popularCatalogo insere apenas cursos ausentes e mantém sincronia com supabase/seed.sql', async () => {
  let inseridos = [];
  const mockSupabase = {
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: [{ nome: CURSOS_INICIAIS[0].nome }],
          error: null
        })
      }),
      insert: async payload => {
        inseridos = payload;
        return { error: null };
      }
    })
  };

  const qtd = await popularCatalogo(mockSupabase);
  assert.equal(qtd, CURSOS_INICIAIS.length - 1);
  assert.equal(inseridos.some(c => c.nome === CURSOS_INICIAIS[0].nome), false);

  const seedSql = readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8');
  const blocosJson = [...seedSql.matchAll(/'(\[[\s\S]*?\])'::jsonb/g)].map(m => JSON.parse(m[1]));
  assert.equal(blocosJson.length, CURSOS_INICIAIS.length);

  CURSOS_INICIAIS.forEach((curso, idx) => {
    assert.match(seedSql, new RegExp(curso.nome));
    assert.deepEqual(blocosJson[idx], curso.materias);
  });
});
