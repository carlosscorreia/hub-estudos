const { v4: uuidv4 } = require('uuid');
const Aluno = require('../models/Aluno');

function tratarErroUpdate(res, err, fallbackMsg) {
  if (err.name === 'ValidationError') {
    return res.status(400).json({ erro: err.message });
  }
  return res.status(500).json({ erro: fallbackMsg });
}

// ─── PERFIL ──────────────────────────────────────────────

async function getMe(req, res) {
  try {
    const aluno = await Aluno.findById(req.aluno.id).select('-senha');
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });
    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao buscar dados do aluno' });
  }
}

async function updateMe(req, res) {
  try {
    const campos = {};
    const remover = {};
    const { linkedin, meta_horas_semana, bio } = req.body;

    if (meta_horas_semana !== undefined) {
      if (meta_horas_semana === null || meta_horas_semana === '') {
        remover.meta_horas_semana = 1;
      } else {
        const horas = Number(meta_horas_semana);
        if (!Number.isInteger(horas) || horas < 1 || horas > 168) {
          return res.status(400).json({ erro: 'meta_horas_semana deve ser um número inteiro entre 1 e 168' });
        }
        campos.meta_horas_semana = horas;
      }
    }

    if (linkedin !== undefined) {
      if (typeof linkedin !== 'string') {
        return res.status(400).json({ erro: 'LinkedIn deve ser um texto válido' });
      }
      const linkedinLimpo = linkedin.trim();
      if (linkedinLimpo && !/^https?:\/\/.+/.test(linkedinLimpo)) {
        return res.status(400).json({ erro: 'LinkedIn deve ser uma URL válida (ex: https://linkedin.com/in/...)' });
      }
      campos.linkedin = linkedinLimpo;
    }

    if (bio !== undefined) {
      if (typeof bio !== 'string') {
        return res.status(400).json({ erro: 'Bio deve ser um texto válido' });
      }
      campos.bio = bio.trim();
    }

    const update = {};
    if (Object.keys(campos).length) update.$set = campos;
    if (Object.keys(remover).length) update.$unset = remover;

    if (!Object.keys(update).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    const aluno = await Aluno.findByIdAndUpdate(
      req.aluno.id,
      update,
      { new: true, runValidators: true }
    ).select('-senha');

    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });
    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    return tratarErroUpdate(res, err, 'Erro ao atualizar perfil');
  }
}

// ─── CURSOS ──────────────────────────────────────────────

async function addCurso(req, res) {
  try {
    const { nome, instituicao, previsao, dataInicio, origem, materias } = req.body;
    if (typeof nome !== 'string' || !nome.trim()) {
      return res.status(400).json({ erro: 'Nome do curso é obrigatório' });
    }

    const materiasNormalizadas = Array.isArray(materias)
      ? materias
          .filter(m => m && typeof m.nome === 'string' && m.nome.trim())
          .map(m => ({
            id: uuidv4(),
            nome: m.nome.trim(),
            status: 'não iniciada',
            assuntos: Array.isArray(m.assuntos)
              ? m.assuntos
                  .map(a => ({
                    titulo: typeof a === 'string' ? a.trim() : (typeof a?.titulo === 'string' ? a.titulo.trim() : ''),
                    prioridade: typeof a === 'object' && a?.prioridade ? a.prioridade : 'média'
                  }))
                  .filter(a => a.titulo)
                  .map(a => ({
                    id: uuidv4(),
                    titulo: a.titulo,
                    status: 'não iniciado',
                    prioridade: a.prioridade
                  }))
              : []
          }))
      : [];

    const curso = {
      id: uuidv4(),
      nome: nome.trim(),
      instituicao: typeof instituicao === 'string' ? instituicao.trim() : undefined,
      previsao: typeof previsao === 'string' ? previsao : undefined,
      dataInicio: (typeof dataInicio === 'string' && dataInicio) || new Date().toISOString().split('T')[0],
      status: 'em andamento',
      origem: origem === 'catalogo' ? 'catalogo' : 'personalizado',
      materias: materiasNormalizadas
    };

    const atualizado = await Aluno.findByIdAndUpdate(
      req.aluno.id,
      { $push: { cursos: curso } },
      { new: true, runValidators: true }
    );
    if (!atualizado) return res.status(404).json({ erro: 'Aluno não encontrado' });

    return res.status(201).json({ sucesso: true, dados: curso });
  } catch (err) {
    console.error('addCurso:', err);
    return tratarErroUpdate(res, err, 'Erro ao adicionar curso');
  }
}

async function updateCurso(req, res) {
  try {
    const { cId } = req.params;
    const { nome, status, previsao, dataInicio, instituicao, nota_final, certificado_url, origem } = req.body;

    const campos = {};
    if (nome !== undefined) {
      if (typeof nome !== 'string' || !nome.trim()) {
        return res.status(400).json({ erro: 'Nome do curso inválido' });
      }
      campos['cursos.$.nome'] = nome.trim();
    }
    if (status          !== undefined) campos['cursos.$.status']          = status;
    if (previsao        !== undefined) campos['cursos.$.previsao']        = previsao;
    if (dataInicio      !== undefined) campos['cursos.$.dataInicio']      = dataInicio;
    if (instituicao     !== undefined && typeof instituicao === 'string') campos['cursos.$.instituicao'] = instituicao.trim();
    if (nota_final      !== undefined) campos['cursos.$.nota_final']      = nota_final;
    if (certificado_url !== undefined && typeof certificado_url === 'string') campos['cursos.$.certificado_url'] = certificado_url.trim();
    if (origem          !== undefined && origem !== 'catalogo') campos['cursos.$.origem'] = origem;

    if (!Object.keys(campos).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, 'cursos.id': cId },
      { $set: campos },
      { new: true, runValidators: true }
    );

    if (!resultado) return res.status(404).json({ erro: 'Curso não encontrado' });
    return res.json({ sucesso: true, dados: resultado });
  } catch (err) {
    return tratarErroUpdate(res, err, 'Erro ao atualizar curso');
  }
}

async function deleteCurso(req, res) {
  try {
    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, 'cursos.id': req.params.cId },
      { $pull: { cursos: { id: req.params.cId } } },
      { new: false }
    );
    if (!resultado) return res.status(404).json({ erro: 'Curso não encontrado' });
    return res.json({ sucesso: true, mensagem: 'Curso removido com sucesso' });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao remover curso' });
  }
}

// ─── MATÉRIAS ────────────────────────────────────────────

async function addMateria(req, res) {
  try {
    const { cId } = req.params;
    const { nome } = req.body;
    if (typeof nome !== 'string' || !nome.trim()) {
      return res.status(400).json({ erro: 'Nome da matéria é obrigatório' });
    }

    const materia = { id: uuidv4(), nome: nome.trim(), status: 'não iniciada', assuntos: [] };

    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, 'cursos.id': cId },
      { $push: { 'cursos.$.materias': materia } },
      { new: true, runValidators: true }
    );
    if (!resultado) return res.status(404).json({ erro: 'Curso não encontrado' });

    return res.status(201).json({ sucesso: true, dados: materia });
  } catch (err) {
    return tratarErroUpdate(res, err, 'Erro ao adicionar matéria');
  }
}

async function updateMateria(req, res) {
  try {
    const { cId, mId } = req.params;
    const campos = {};
    const { nome, status } = req.body;

    if (nome !== undefined) {
      if (typeof nome !== 'string' || !nome.trim()) {
        return res.status(400).json({ erro: 'Nome da matéria inválido' });
      }
      campos['cursos.$[curso].materias.$[materia].nome'] = nome.trim();
    }
    if (status !== undefined) campos['cursos.$[curso].materias.$[materia].status'] = status;

    if (!Object.keys(campos).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, cursos: { $elemMatch: { id: cId, 'materias.id': mId } } },
      { $set: campos },
      { arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }], new: true, runValidators: true }
    );

    if (!resultado) return res.status(404).json({ erro: 'Matéria não encontrada' });
    return res.json({ sucesso: true, dados: resultado });
  } catch (err) {
    return tratarErroUpdate(res, err, 'Erro ao atualizar matéria');
  }
}

async function deleteMateria(req, res) {
  try {
    const { cId, mId } = req.params;
    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, cursos: { $elemMatch: { id: cId, 'materias.id': mId } } },
      { $pull: { 'cursos.$[curso].materias': { id: mId } } },
      { arrayFilters: [{ 'curso.id': cId }], new: false }
    );
    if (!resultado) return res.status(404).json({ erro: 'Matéria não encontrada' });
    return res.json({ sucesso: true, mensagem: 'Matéria removida com sucesso' });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao remover matéria' });
  }
}

// ─── ASSUNTOS ────────────────────────────────────────────

async function addAssunto(req, res) {
  try {
    const { cId, mId } = req.params;
    const { titulo, prioridade } = req.body;
    if (typeof titulo !== 'string' || !titulo.trim()) {
      return res.status(400).json({ erro: 'Título do assunto é obrigatório' });
    }

    const assunto = {
      id: uuidv4(),
      titulo: titulo.trim(),
      status: 'não iniciado',
      prioridade: prioridade || 'média'
    };

    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, cursos: { $elemMatch: { id: cId, 'materias.id': mId } } },
      { $push: { 'cursos.$[curso].materias.$[materia].assuntos': assunto } },
      { arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }], new: true, runValidators: true }
    );
    if (!resultado) return res.status(404).json({ erro: 'Matéria não encontrada' });

    return res.status(201).json({ sucesso: true, dados: assunto });
  } catch (err) {
    return tratarErroUpdate(res, err, 'Erro ao adicionar assunto');
  }
}

async function updateAssunto(req, res) {
  try {
    const { cId, mId, aId } = req.params;
    const { titulo, status, prioridade, anotacao } = req.body;

    const campos = {};
    const base = 'cursos.$[curso].materias.$[materia].assuntos.$[assunto]';
    if (titulo !== undefined) {
      if (typeof titulo !== 'string' || !titulo.trim()) {
        return res.status(400).json({ erro: 'Título do assunto inválido' });
      }
      campos[`${base}.titulo`] = titulo.trim();
    }
    if (status     !== undefined) campos[`${base}.status`]     = status;
    if (prioridade !== undefined) campos[`${base}.prioridade`] = prioridade;
    if (anotacao   !== undefined) {
      if (typeof anotacao !== 'string') {
        return res.status(400).json({ erro: 'Anotação deve ser um texto válido' });
      }
      campos[`${base}.anotacao`] = anotacao.slice(0, 2000);
    }

    if (!Object.keys(campos).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    let aluno = await Aluno.findOneAndUpdate(
      {
        _id: req.aluno.id,
        cursos: { $elemMatch: { id: cId, materias: { $elemMatch: { id: mId, 'assuntos.id': aId } } } }
      },
      { $set: campos },
      {
        arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }, { 'assunto.id': aId }],
        new: true,
        runValidators: true
      }
    );

    if (!aluno) return res.status(404).json({ erro: 'Assunto não encontrado' });

    // Auto-atualizar status da matéria
    const curso   = aluno.cursos.find(c => c.id === cId);
    const materia = curso?.materias.find(m => m.id === mId);

    if (materia && status !== undefined) {
      const total       = materia.assuntos.length;
      const concluidos  = materia.assuntos.filter(a => a.status === 'concluído').length;
      const emAndamento = materia.assuntos.filter(a => a.status === 'em andamento').length;

      let novoStatus = 'não iniciada';
      if (total > 0 && concluidos === total)      novoStatus = 'concluída';
      else if (concluidos > 0 || emAndamento > 0) novoStatus = 'em andamento';

      if (novoStatus !== materia.status) {
        aluno = await Aluno.findOneAndUpdate(
          { _id: req.aluno.id },
          { $set: { 'cursos.$[curso].materias.$[materia].status': novoStatus } },
          { arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }], new: true }
        );
      }

      const cursoAtualizado = aluno.cursos.find(c => c.id === cId);
      const todosAssuntos   = cursoAtualizado ? cursoAtualizado.materias.flatMap(m => m.assuntos) : [];
      if (todosAssuntos.length > 0) {
        const todosConcluidos = todosAssuntos.every(a => a.status === 'concluído');
        const algumIniciado   = todosAssuntos.some(a => a.status !== 'não iniciado');
        const novoStatusCurso = todosConcluidos
          ? 'concluído'
          : (algumIniciado ? 'em andamento' : 'não iniciado');

        if (novoStatusCurso !== cursoAtualizado.status) {
          aluno = await Aluno.findOneAndUpdate(
            { _id: req.aluno.id, 'cursos.id': cId },
            { $set: { 'cursos.$.status': novoStatusCurso } },
            { new: true }
          );
        }
      }
    }

    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    console.error('updateAssunto:', err);
    return tratarErroUpdate(res, err, 'Erro ao atualizar assunto');
  }
}

async function deleteAssunto(req, res) {
  try {
    const { cId, mId, aId } = req.params;
    const resultado = await Aluno.findOneAndUpdate(
      {
        _id: req.aluno.id,
        cursos: { $elemMatch: { id: cId, materias: { $elemMatch: { id: mId, 'assuntos.id': aId } } } }
      },
      { $pull: { 'cursos.$[curso].materias.$[materia].assuntos': { id: aId } } },
      { arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }], new: false }
    );
    if (!resultado) return res.status(404).json({ erro: 'Assunto não encontrado' });
    return res.json({ sucesso: true, mensagem: 'Assunto removido com sucesso' });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao remover assunto' });
  }
}

module.exports = {
  getMe, updateMe,
  addCurso, updateCurso, deleteCurso,
  addMateria, updateMateria, deleteMateria,
  addAssunto, updateAssunto, deleteAssunto
};
