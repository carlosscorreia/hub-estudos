const express = require('express');
const router = express.Router();
const {
  listarAlunos,
  verAluno,
  deletarAluno,
  dashboard,
  listarPendentes,
  listarTodosCursos,
  listarAssuntosConcluidos
} = require('../controllers/adminController');

router.get('/dashboard', dashboard);
router.get('/alunos', listarAlunos);
router.get('/alunos/:id', verAluno);
router.delete('/alunos/:id', deletarAluno);
router.get('/pendentes', listarPendentes);
router.get('/cursos', listarTodosCursos);
router.get('/assuntos-concluidos', listarAssuntosConcluidos);

module.exports = router;