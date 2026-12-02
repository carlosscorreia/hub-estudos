require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { criarSupabaseAdmin } = require('./config/supabase');
const { criarMiddlewareAdmin } = require('./middleware/auth');
const criarAdminRoutes = require('./routes/adminRoutes');

const origensPadrao = [
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:3000',
  'https://hub-estudo.vercel.app'
];

function obterOrigensPermitidas() {
  if (!process.env.CORS_ORIGINS) return origensPadrao;
  return process.env.CORS_ORIGINS.split(',').map(o => o.trim()).filter(Boolean);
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

  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', mensagem: 'Backend administrativo do Hub de Estudos ativo.' });
  });

  app.use('/api/admin', criarMiddlewareAdmin(supabaseAdmin), criarAdminRoutes(supabaseAdmin));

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

module.exports = { criarApp };
