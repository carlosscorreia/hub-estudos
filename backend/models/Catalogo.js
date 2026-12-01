const mongoose = require('mongoose');

const MateriaCatalogoSchema = new mongoose.Schema({
  nome: { type: String, required: true },
  assuntos: [{ type: String }]
}, { _id: false });

const CatalogoSchema = new mongoose.Schema({
  nome: { type: String, required: true },
  categoria: { type: String, default: 'Técnico' },
  instituicao_padrao: { type: String },
  origem: { type: String, enum: ['sistema', 'comunidade'], default: 'sistema' },
  criadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'Aluno', default: null },
  aprovado: { type: Boolean, default: false },
  materias: [MateriaCatalogoSchema]
}, { timestamps: { createdAt: 'criadoEm' } });

module.exports = mongoose.model('Catalogo', CatalogoSchema);