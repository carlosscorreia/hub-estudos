const express = require('express');
const router = express.Router();
const {
  getMe, updateMe,
  addCurso, updateCurso, deleteCurso,
  addMateria, updateMateria, deleteMateria,
  addAssunto, updateAssunto, deleteAssunto
} = require('../controllers/alunoController');

// Perfil
router.get('/me', getMe);
router.put('/me', updateMe);

// Cursos
router.post('/me/cursos', addCurso);
router.put('/me/cursos/:cId', updateCurso);
router.delete('/me/cursos/:cId', deleteCurso);

// Matérias
router.post('/me/cursos/:cId/materias', addMateria);
router.put('/me/cursos/:cId/materias/:mId', updateMateria);
router.delete('/me/cursos/:cId/materias/:mId', deleteMateria);

// Assuntos
router.post('/me/cursos/:cId/materias/:mId/assuntos', addAssunto);
router.put('/me/cursos/:cId/materias/:mId/assuntos/:aId', updateAssunto);
router.delete('/me/cursos/:cId/materias/:mId/assuntos/:aId', deleteAssunto);

module.exports = router;