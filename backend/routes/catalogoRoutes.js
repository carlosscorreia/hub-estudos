const express = require('express');
const router = express.Router();
const { listarCatalogo, enviarCurso, aprovarCurso } = require('../controllers/catalogoController');
const { verificarToken, verificarAdmin } = require('../middleware/auth');

router.get('/', listarCatalogo);               // pública
router.post('/', verificarToken, enviarCurso);  // aluno autenticado
router.put('/:id/aprovar', verificarAdmin, aprovarCurso); // somente admin

module.exports = router;