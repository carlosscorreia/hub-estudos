const mongoose = require('mongoose');
const Aluno = require('../models/Aluno');
const Catalogo = require('../models/Catalogo');

// GET /api/admin/alunos — listagem com paginação
async function listarAlunos(req, res) {
  try {
    const page  = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip  = (page - 1) * limit;

    const [alunos, total] = await Promise.all([
      Aluno.find({ role: 'aluno' })
           .select('-senha')
           .skip(skip)
           .limit(limit),
      Aluno.countDocuments({ role: 'aluno' })
    ]);

    return res.json({
      sucesso: true,
      dados: alunos,
      paginacao: {
        paginaAtual: page,
        totalPaginas: Math.ceil(total / limit),
        totalAlunos: total
      }
    });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao listar alunos' });
  }
}

// GET /api/admin/alunos/:id — dados completos de um aluno
async function verAluno(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ erro: 'ID de aluno inválido' });
    }
    const aluno = await Aluno.findById(req.params.id).select('-senha');
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });
    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao buscar aluno' });
  }
}

// DELETE /api/admin/alunos/:id
async function deletarAluno(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ erro: 'ID de aluno inválido' });
    }
    const aluno = await Aluno.findById(req.params.id);
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });
    if (aluno.role === 'admin')
      return res.status(403).json({ erro: 'Não é possível remover uma conta de administrador' });
    await aluno.deleteOne();
    return res.json({ sucesso: true, mensagem: `Aluno "${aluno.nome}" removido com sucesso` });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao deletar aluno' });
  }
}

// GET /api/admin/dashboard — totais do sistema
async function dashboard(req, res) {
  try {
    const [alunos, pendentes] = await Promise.all([
      Aluno.find({ role: 'aluno' }).select('cursos'),
      Catalogo.countDocuments({ aprovado: false })
    ]);

    let totalCursos = 0;
    let totalAssuntosConcluidos = 0;

    for (const aluno of alunos) {
      totalCursos += aluno.cursos.length;

      for (const curso of aluno.cursos) {
        for (const materia of curso.materias) {
          for (const assunto of materia.assuntos) {
            if (assunto.status === 'concluído') totalAssuntosConcluidos++;
          }
        }
      }
    }

    return res.json({
      sucesso: true,
      dados: {
        totalAlunos: alunos.length,
        totalCursos,
        totalAssuntosConcluidos,
        cursosPendentesAprovacao: pendentes
      }
    });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao carregar dashboard' });
  }
}

// GET /api/admin/pendentes
async function listarPendentes(req, res) {
  try {
    const pendentes = await Catalogo.find({ aprovado: false });
    return res.json({ sucesso: true, dados: pendentes });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao listar pendentes' });
  }
}

// GET /api/admin/cursos — todos os cursos de todos os alunos
async function listarTodosCursos(req, res) {
  try {
    const alunos = await Aluno.find({ role: 'aluno' }).select('nome email cursos');
    const cursos = [];

    for (const aluno of alunos) {
      for (const curso of aluno.cursos) {
        const assuntos = curso.materias.flatMap(m => m.assuntos);
        const total     = assuntos.length;
        const concluidos = assuntos.filter(a => a.status === 'concluído').length;
        const progresso  = total === 0 ? 0 : Math.round((concluidos / total) * 100);

        cursos.push({
          id:          curso.id,
          nome:        curso.nome,
          status:      curso.status,
          instituicao: curso.instituicao,
          progresso,
          alunoNome:   aluno.nome,
          alunoEmail:  aluno.email,
          alunoId:     aluno._id
        });
      }
    }

    return res.json({ sucesso: true, dados: cursos });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao listar cursos' });
  }
}

// GET /api/admin/assuntos-concluidos
async function listarAssuntosConcluidos(req, res) {
  try {
    const alunos = await Aluno.find({ role: 'aluno' }).select('nome email cursos');
    const concluidos = [];

    for (const aluno of alunos) {
      for (const curso of aluno.cursos) {
        for (const materia of curso.materias) {
          for (const assunto of materia.assuntos) {
            if (assunto.status === 'concluído') {
              concluidos.push({
                titulo:     assunto.titulo,
                prioridade: assunto.prioridade,
                materia:    materia.nome,
                curso:      curso.nome,
                alunoNome:  aluno.nome,
                alunoEmail: aluno.email,
                alunoId:    aluno._id
              });
            }
          }
        }
      }
    }

    return res.json({ sucesso: true, dados: concluidos });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao listar assuntos concluídos' });
  }
}

module.exports = {
  listarAlunos,
  verAluno,
  deletarAluno,
  dashboard,
  listarPendentes,
  listarTodosCursos,
  listarAssuntosConcluidos
};