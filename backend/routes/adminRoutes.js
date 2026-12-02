const express = require('express');
const { criarAdminController } = require('../controllers/adminController');

function criarAdminRoutes(supabaseAdmin) {
  const router = express.Router();
  const { deletarAluno } = criarAdminController(supabaseAdmin);

  router.delete('/alunos/:id', deletarAluno);

  return router;
}

module.exports = criarAdminRoutes;
