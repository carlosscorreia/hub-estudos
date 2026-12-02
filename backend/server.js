require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const { criarMiddlewareAdmin } = require('./auth');

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ORIGENS_PADRAO = [
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:3000',
  'https://hub-estudo.vercel.app'
];

function validarUuid(id) {
  return typeof id === 'string' && REGEX_UUID.test(id);
}

function criarSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo .env do backend.');
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

function obterOrigensPermitidas() {
  if (!process.env.CORS_ORIGINS) return ORIGENS_PADRAO;
  return process.env.CORS_ORIGINS.split(',').map(o => o.trim()).filter(Boolean);
}

/**
 * Remove um aluno do Supabase Auth (e por cascata do banco) usando service_role.
 */
async function removerAlunoHandler(supabaseAdmin, req, res) {
  const { id } = req.params;

  if (!validarUuid(id)) {
    return res.status(400).json({ erro: 'ID de aluno inválido.' });
  }

  if (req.admin?.id === id) {
    return res.status(403).json({ erro: 'Não é possível remover a própria conta de administrador.' });
  }

  try {
    const { data: perfil, error: buscaError } = await supabaseAdmin
      .from('perfis')
      .select('id, nome, role')
      .eq('id', id)
      .maybeSingle();

    if (buscaError) {
      console.error('Erro ao buscar aluno:', buscaError.message);
      return res.status(500).json({ erro: 'Erro ao buscar aluno.' });
    }

    if (!perfil) {
      return res.status(404).json({ erro: 'Aluno não encontrado.' });
    }

    if (perfil.role === 'admin') {
      return res.status(403).json({ erro: 'Não é possível remover uma conta de administrador.' });
    }

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (deleteError) {
      console.error('Erro ao remover usuário no Auth:', deleteError.message);
      return res.status(500).json({ erro: 'Não foi possível remover o aluno.' });
    }

    return res.json({
      sucesso: true,
      mensagem: `Aluno "${perfil.nome}" removido com sucesso.`
    });
  } catch (err) {
    console.error('Erro inesperado ao remover aluno:', err.message);
    return res.status(500).json({ erro: 'Erro interno ao remover aluno.' });
  }
}

function criarApp(supabaseAdmin) {
  const app = express();
  const origensPermitidas = obterOrigensPermitidas();

  app.set('trust proxy', 1);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origensPermitidas.includes(origin)) {
          return callback(null, true);
        }
        const erroCors = new Error('Origem não permitida pelo CORS.');
        erroCors.status = 403;
        return callback(erroCors);
      },
      credentials: true
    })
  );

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', mensagem: 'Backend administrativo do Hub de Estudos ativo.' });
  });

  app.delete('/api/admin/alunos/:id', criarMiddlewareAdmin(supabaseAdmin), (req, res) =>
    removerAlunoHandler(supabaseAdmin, req, res)
  );

  app.use((req, res) => {
    res.status(404).json({ erro: 'Rota não encontrada.' });
  });

  app.use((err, req, res, next) => {
    if (err.status === 403) {
      return res.status(403).json({ erro: err.message });
    }
    console.error(err.stack);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  });

  return app;
}

if (require.main === module) {
  const supabaseAdmin = criarSupabaseAdmin();
  const app = criarApp(supabaseAdmin);
  const port = process.env.PORT || 3000;

  app.listen(port, () => {
    console.log(`Backend administrativo rodando na porta ${port}`);
  });
}

module.exports = { criarApp, criarSupabaseAdmin, validarUuid, removerAlunoHandler };
