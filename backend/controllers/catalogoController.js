const mongoose = require('mongoose');
const Catalogo = require('../models/Catalogo');

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/catalogo?busca&categoria
async function listarCatalogo(req, res) {
  try {
    const { busca, categoria } = req.query;
    const filtro = { aprovado: true };

    if (typeof busca === 'string' && busca.trim()) {
      filtro.nome = { $regex: escaparRegex(busca.trim()), $options: 'i' };
    }

    if (typeof categoria === 'string' && categoria.trim() && categoria !== 'Todos') {
      filtro.categoria = categoria.trim();
    }

    const cursos = await Catalogo.find(filtro);
    return res.json({ sucesso: true, dados: cursos });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao listar catálogo' });
  }
}

// POST /api/catalogo — aluno envia curso para a comunidade
async function enviarCurso(req, res) {
  try {
    const { nome, categoria, instituicao_padrao, materias } = req.body;

    if (typeof nome !== 'string' || !nome.trim()) {
      return res.status(400).json({ erro: 'Nome do curso é obrigatório' });
    }

    const materiasSanitizadas = Array.isArray(materias)
      ? materias
          .filter(m => m && typeof m.nome === 'string' && m.nome.trim())
          .map(m => ({
            nome: m.nome.trim(),
            assuntos: Array.isArray(m.assuntos)
              ? m.assuntos.filter(a => typeof a === 'string' && a.trim()).map(a => a.trim())
              : []
          }))
      : [];

    const curso = await Catalogo.create({
      nome: nome.trim(),
      categoria: typeof categoria === 'string' && categoria.trim() ? categoria.trim() : 'Técnico',
      instituicao_padrao: typeof instituicao_padrao === 'string' ? instituicao_padrao.trim() : undefined,
      origem: 'comunidade',
      criadoPor: req.aluno.id,
      aprovado: false,
      materias: materiasSanitizadas
    });

    return res.status(201).json({
      sucesso: true,
      mensagem: 'Curso enviado! Aguardando aprovação do administrador.',
      dados: curso
    });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao enviar curso ao catálogo' });
  }
}

// PUT /api/catalogo/:id/aprovar — somente admin
async function aprovarCurso(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ erro: 'ID de curso inválido' });
    }

    const curso = await Catalogo.findByIdAndUpdate(
      req.params.id,
      { $set: { aprovado: true } },
      { new: true }
    );

    if (!curso) return res.status(404).json({ erro: 'Curso não encontrado' });

    return res.json({ sucesso: true, mensagem: 'Curso aprovado com sucesso!', dados: curso });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao aprovar curso' });
  }
}

module.exports = { listarCatalogo, enviarCurso, aprovarCurso };