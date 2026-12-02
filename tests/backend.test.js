import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validarUuid, criarAdminController } = require('../backend/controllers/adminController.js');
const { criarMiddlewareAdmin } = require('../backend/middleware/auth.js');
const { criarApp } = require('../backend/server.js');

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
  perfilBusca = { id: '22222222-2222-2222-2222-222222222222', nome: 'Aluno Teste', role: 'aluno' },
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
        eq: () => ({
          maybeSingle: async () => ({ data: perfilBusca, error: null })
        })
      })
    })
  };
}

test('validarUuid valida formatos corretamente', () => {
  assert.equal(validarUuid('11111111-1111-1111-1111-111111111111'), true);
  assert.equal(validarUuid('nao-e-uuid'), false);
});

test('deletarAluno rejeita UUID inválido, auto-remoção, inexistente e admin', async () => {
  const adminId = '11111111-1111-1111-1111-111111111111';
  const targetId = '22222222-2222-2222-2222-222222222222';

  const ctrlBase = criarAdminController(criarMockSupabaseAdmin());
  const resUuid = criarMockRes();
  await ctrlBase.deletarAluno({ params: { id: 'abc' }, admin: { id: adminId } }, resUuid);
  assert.equal(resUuid.statusCode, 400);

  const resSelf = criarMockRes();
  await ctrlBase.deletarAluno({ params: { id: adminId }, admin: { id: adminId } }, resSelf);
  assert.equal(resSelf.statusCode, 403);

  const ctrlInexistente = criarAdminController(criarMockSupabaseAdmin({ perfilBusca: null }));
  const res404 = criarMockRes();
  await ctrlInexistente.deletarAluno({ params: { id: targetId }, admin: { id: adminId } }, res404);
  assert.equal(res404.statusCode, 404);

  const ctrlAdmin = criarAdminController(
    criarMockSupabaseAdmin({ perfilBusca: { id: targetId, nome: 'Outro Admin', role: 'admin' } })
  );
  const resAdmin = criarMockRes();
  await ctrlAdmin.deletarAluno({ params: { id: targetId }, admin: { id: adminId } }, resAdmin);
  assert.equal(resAdmin.statusCode, 403);

  const resOk = criarMockRes();
  await ctrlBase.deletarAluno({ params: { id: targetId }, admin: { id: adminId } }, resOk);
  assert.equal(resOk.statusCode, 200);
  assert.equal(resOk.body.sucesso, true);
});

test('middleware verificarAdmin bloqueia token ausente, inválido e usuário não-admin', async () => {
  const mwComum = criarMiddlewareAdmin(
    criarMockSupabaseAdmin({ perfilBusca: { id: '1', role: 'aluno' } })
  );

  const resSemToken = criarMockRes();
  await mwComum({ headers: {} }, resSemToken, () => {});
  assert.equal(resSemToken.statusCode, 401);

  const resProibido = criarMockRes();
  await mwComum({ headers: { authorization: 'Bearer token-teste' } }, resProibido, () => {});
  assert.equal(resProibido.statusCode, 403);

  let chamouNext = false;
  const mwAdmin = criarMiddlewareAdmin(
    criarMockSupabaseAdmin({ perfilBusca: { id: '1', role: 'admin' } })
  );
  const reqAdmin = { headers: { authorization: 'Bearer token-teste' } };
  await mwAdmin(reqAdmin, criarMockRes(), () => {
    chamouNext = true;
  });
  assert.equal(chamouNext, true);
  assert.equal(reqAdmin.admin.email, 'admin@exemplo.com');
});

test('app Express responde /health e retorna 404 em rota inexistente', async () => {
  const app = criarApp(criarMockSupabaseAdmin());
  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address();
    const resHealth = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(resHealth.status, 200);
    const jsonHealth = await resHealth.json();
    assert.equal(jsonHealth.status, 'ok');

    const res404 = await fetch(`http://127.0.0.1:${port}/nao-existe`);
    assert.equal(res404.status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
