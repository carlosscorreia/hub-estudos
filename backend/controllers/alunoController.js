const { v4: uuidv4 } = require('uuid');
const Aluno = require('../models/Aluno');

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
    const { linkedin, meta_horas_semana, bio } = req.body;

    if (meta_horas_semana !== undefined) {
      const horas = Number(meta_horas_semana);
      if (isNaN(horas) || horas < 1 || horas > 168)
        return res.status(400).json({ erro: 'meta_horas_semana deve ser um número entre 1 e 168' });
      campos.meta_horas_semana = horas;
    }

    if (linkedin !== undefined) {
      if (linkedin && !/^https?:\/\/.+/.test(linkedin))
        return res.status(400).json({ erro: 'LinkedIn deve ser uma URL válida (ex: https://linkedin.com/in/...)' });
      campos.linkedin = linkedin;
    }

    if (bio !== undefined) campos.bio = bio;

    const aluno = await Aluno.findByIdAndUpdate(
      req.aluno.id,
      { $set: campos },
      { new: true }
    ).select('-senha');

    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao atualizar perfil' });
  }
}

// ─── CURSOS ──────────────────────────────────────────────

async function addCurso(req, res) {
  try {
    const { nome, instituicao, previsao, dataInicio, origem, materias } = req.body;
    if (!nome) return res.status(400).json({ erro: 'Nome do curso é obrigatório' });

    const curso = {
      id: uuidv4(),
      nome: nome.trim(),
      instituicao,
      previsao,
      dataInicio: dataInicio || new Date().toISOString().split('T')[0], // ← data de início
      status: 'em andamento',
      origem: origem || 'personalizado',
      materias: (materias || []).map(m => ({
        id: uuidv4(),
        nome: m.nome,
        status: 'não iniciada',
        assuntos: (m.assuntos || []).map(a => ({
          id: uuidv4(),
          titulo: typeof a === 'string' ? a : a.titulo,
          status: 'não iniciado',
          prioridade: a.prioridade || 'média'
        }))
      }))
    };

    await Aluno.findByIdAndUpdate(req.aluno.id, { $push: { cursos: curso } });
    return res.status(201).json({ sucesso: true, dados: curso });
  } catch (err) {
    console.error('addCurso:', err);
    return res.status(500).json({ erro: 'Erro ao adicionar curso' });
  }
}

async function updateCurso(req, res) {
  try {
    const { cId } = req.params;
    const { nome, status, previsao, dataInicio, instituicao, nota_final, certificado_url, origem } = req.body;

    // Só atualiza campos que foram enviados — nunca sobrescreve com undefined
    const campos = {};
    if (nome            !== undefined) campos['cursos.$.nome']            = nome.trim();
    if (status          !== undefined) campos['cursos.$.status']          = status;
    if (previsao        !== undefined) campos['cursos.$.previsao']        = previsao;
    if (dataInicio      !== undefined) campos['cursos.$.dataInicio']      = dataInicio;
    if (instituicao     !== undefined) campos['cursos.$.instituicao']     = instituicao;
    if (nota_final      !== undefined) campos['cursos.$.nota_final']      = nota_final;
    if (certificado_url !== undefined) campos['cursos.$.certificado_url'] = certificado_url;
    if (origem          !== undefined && origem !== 'catalogo') campos['cursos.$.origem'] = origem;

    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, 'cursos.id': cId },
      { $set: campos },
      { new: true }
    );

    if (!resultado) return res.status(404).json({ erro: 'Curso não encontrado' });
    return res.json({ sucesso: true, dados: resultado });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao atualizar curso' });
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
    if (!nome) return res.status(400).json({ erro: 'Nome da matéria é obrigatório' });

    const materia = { id: uuidv4(), nome: nome.trim(), status: 'não iniciada', assuntos: [] };

    await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, 'cursos.id': cId },
      { $push: { 'cursos.$.materias': materia } }
    );
    return res.status(201).json({ sucesso: true, dados: materia });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao adicionar matéria' });
  }
}

async function updateMateria(req, res) {
  try {
    const { cId, mId } = req.params;
    const campos = {};
    const { nome, status } = req.body;
    if (nome   !== undefined) campos['cursos.$[curso].materias.$[materia].nome']   = nome.trim();
    if (status !== undefined) campos['cursos.$[curso].materias.$[materia].status'] = status;

    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id },
      { $set: campos },
      { arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }], new: true }
    );

    if (!resultado) return res.status(404).json({ erro: 'Matéria não encontrada' });
    return res.json({ sucesso: true, dados: resultado });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao atualizar matéria' });
  }
}

async function deleteMateria(req, res) {
  try {
    const { cId, mId } = req.params;
    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, 'cursos.id': cId, 'cursos.materias.id': mId },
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
    if (!titulo) return res.status(400).json({ erro: 'Título do assunto é obrigatório' });

    const assunto = {
      id: uuidv4(),
      titulo: titulo.trim(),
      status: 'não iniciado',
      prioridade: prioridade || 'média'
    };

    await Aluno.findOneAndUpdate(
      { _id: req.aluno.id },
      { $push: { 'cursos.$[curso].materias.$[materia].assuntos': assunto } },
      { arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }] }
    );
    return res.status(201).json({ sucesso: true, dados: assunto });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao adicionar assunto' });
  }
}

async function updateAssunto(req, res) {
  try {
    const { cId, mId, aId } = req.params;
    const { titulo, status, prioridade, anotacao } = req.body;

    const campos = {};
    const base = 'cursos.$[curso].materias.$[materia].assuntos.$[assunto]';
    if (titulo    !== undefined) campos[`${base}.titulo`]     = titulo.trim();
    if (status    !== undefined) campos[`${base}.status`]     = status;
    if (prioridade!== undefined) campos[`${base}.prioridade`] = prioridade;
    if (anotacao  !== undefined) campos[`${base}.anotacao`]   = anotacao.slice(0, 2000);

    let aluno = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id },
      { $set: campos },
      {
        arrayFilters: [{ 'curso.id': cId }, { 'materia.id': mId }, { 'assunto.id': aId }],
        new: true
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
    }

    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    console.error('updateAssunto:', err);
    return res.status(500).json({ erro: 'Erro ao atualizar assunto' });
  }
}

async function deleteAssunto(req, res) {
  try {
    const { cId, mId, aId } = req.params;
    const resultado = await Aluno.findOneAndUpdate(
      { _id: req.aluno.id, 'cursos.id': cId },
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