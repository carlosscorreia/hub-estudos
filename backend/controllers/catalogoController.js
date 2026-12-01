const Catalogo = require('../models/Catalogo');
const Aluno = require('../models/Aluno');

// GET /api/catalogo?busca
async function listarCatalogo(req, res) {
  try {
    const { busca, categoria } = req.query;
    const filtro = { aprovado: true };

    if (busca && busca.trim()) {
      filtro.nome = { $regex: busca.trim(), $options: 'i' };
    }

    if (categoria && categoria.trim() && categoria !== 'Todos') {
      filtro.categoria = categoria.trim();
    }

    const cursos = await Catalogo.find(filtro);
    return res.json({ sucesso: true, dados: cursos });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao listar catalogo' });
  }
}

// POST /api/catalogo — Tarefa 33 — aluno envia curso para a comunidade
async function enviarCurso(req, res) {
  try {
    const { nome, categoria, instituicao_padrao, materias } = req.body;

    if (!nome) return res.status(400).json({ erro: 'Nome do curso é obrigatório' });

    const curso = await Catalogo.create({
      nome,
      categoria: categoria || 'Técnico',
      instituicao_padrao,
      origem: 'comunidade',
      criadoPor: req.aluno.id,
      aprovado: false,        // fica pendente até o admin aprovar
      materias: materias || []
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

// PUT /api/catalogo/:id/aprovar — Tarefa 34 — somente admin
async function aprovarCurso(req, res) {
  try {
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