const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

// Nível 4 — Assunto
const AssuntoSchema = new mongoose.Schema({
  id: { type: String, default: uuidv4 },
  titulo: { type: String, required: true, maxlength: 200 },
  status: { type: String, enum: ['não iniciado', 'em andamento', 'concluído'], default: 'não iniciado' },
  prioridade: { type: String, enum: ['baixa', 'média', 'alta'], default: 'média' },
  anotacao: { type: String, default: '', maxlength: 2000 }
}, { _id: false });

// Nível 3 — Matéria
const MateriaSchema = new mongoose.Schema({
  id: { type: String, default: uuidv4 },
  nome: { type: String, required: true, maxlength: 200 },
  status: { type: String, enum: ['não iniciada', 'em andamento', 'concluída'], default: 'não iniciada' },
  assuntos: [AssuntoSchema]
}, { _id: false });

// Nível 2 — Curso
const CursoSchema = new mongoose.Schema({
  id: { type: String, default: uuidv4 },
  nome: { type: String, required: true, maxlength: 200 },
  instituicao: { type: String, maxlength: 200 },
  dataInicio: { type: String },
  previsao: { type: String },
  status: { type: String, enum: ['não iniciado', 'em andamento', 'concluído'], default: 'em andamento' },
  origem: { type: String, enum: ['catalogo', 'personalizado'], default: 'personalizado' },
  nota_final: { type: Number, min: 0, max: 10 },
  certificado_url: { type: String, maxlength: 500 },
  materias: [MateriaSchema]
}, { _id: false });

// Nível 1 — Aluno (documento raiz)
const AlunoSchema = new mongoose.Schema({
  nome: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  senha: { type: String, required: true, select: false },
  role: { type: String, enum: ['aluno', 'admin'], default: 'aluno' },
  linkedin: { type: String, maxlength: 200 },
  meta_horas_semana: { type: Number, min: 1, max: 168 },
  bio: { type: String, maxlength: 500 },
  cursos: [CursoSchema]
}, { timestamps: { createdAt: 'criadoEm' } });

module.exports = mongoose.model('Aluno', AlunoSchema);