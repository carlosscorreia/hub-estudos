const Aluno = require('../models/Aluno');
const Catalogo = require('../models/Catalogo');

// GET /api/catalogo?busca&categoria
async function listarCatalogo(req, res) {
  try {
    const { busca, categoria } = req.query;
    const cursos = await Catalogo.listarAprovados(busca, categoria);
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

    const materiasSanitizadas = [];
    if (Array.isArray(materias)) {
      for (const m of materias) {
        if (!m || typeof m.nome !== 'string' || !m.nome.trim()) continue;
        const assuntos = Array.isArray(m.assuntos)
          ? m.assuntos.filter(a => typeof a === 'string' && a.trim()).map(a => a.trim())
          : [];
        materiasSanitizadas.push({ nome: m.nome.trim(), assuntos });
      }
    }

    const curso = await Catalogo.criar({
      nome: nome.trim(),
      categoria: typeof categoria === 'string' && categoria.trim() ? categoria.trim() : 'Técnico',
      instituicao_padrao: typeof instituicao_padrao === 'string' && instituicao_padrao.trim()
        ? instituicao_padrao.trim()
        : undefined,
      origem: 'comunidade',
      criadoPor: Aluno.isUuid(req.aluno.id) ? req.aluno.id : null,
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
    if (!Aluno.isUuid(req.params.id)) {
      return res.status(400).json({ erro: 'ID de curso inválido' });
    }

    const curso = await Catalogo.aprovarPorId(req.params.id);
    if (!curso) return res.status(404).json({ erro: 'Curso não encontrado' });

    return res.json({ sucesso: true, mensagem: 'Curso aprovado com sucesso!', dados: curso });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao aprovar curso' });
  }
}

module.exports = { listarCatalogo, enviarCurso, aprovarCurso };
