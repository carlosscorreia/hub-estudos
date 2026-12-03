const { supabase } = require('../config/db');
const Aluno = require('../models/Aluno');

const STATUS_CURSO = ['não iniciado', 'em andamento', 'concluído'];
const STATUS_MATERIA = ['não iniciada', 'em andamento', 'concluída'];
const STATUS_ASSUNTO = ['não iniciado', 'em andamento', 'concluído'];
const PRIORIDADES = ['baixa', 'média', 'alta'];

// ─── PERFIL ──────────────────────────────────────────────

async function getMe(req, res) {
  try {
    const aluno = await Aluno.buscarPorId(req.aluno.id);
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
      if (meta_horas_semana === null || meta_horas_semana === '') {
        campos.meta_horas_semana = null;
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
      if (linkedinLimpo.length > 200) {
        return res.status(400).json({ erro: 'LinkedIn deve ter no máximo 200 caracteres' });
      }
      if (linkedinLimpo && !/^https?:\/\/.+/.test(linkedinLimpo)) {
        return res.status(400).json({ erro: 'LinkedIn deve ser uma URL válida (ex: https://linkedin.com/in/...)' });
      }
      campos.linkedin = linkedinLimpo;
    }

    if (bio !== undefined) {
      if (typeof bio !== 'string') {
        return res.status(400).json({ erro: 'Bio deve ser um texto válido' });
      }
      const bioLimpa = bio.trim();
      if (bioLimpa.length > 500) {
        return res.status(400).json({ erro: 'Bio deve ter no máximo 500 caracteres' });
      }
      campos.bio = bioLimpa;
    }

    if (!Object.keys(campos).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    const aluno = await Aluno.atualizarPerfil(req.aluno.id, campos);
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });
    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao atualizar perfil' });
  }
}

// ─── CURSOS ──────────────────────────────────────────────

async function addCurso(req, res) {
  try {
    if (!Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Aluno não encontrado' });
    }

    const { nome, instituicao, previsao, dataInicio, origem, materias } = req.body;
    if (typeof nome !== 'string' || !nome.trim()) {
      return res.status(400).json({ erro: 'Nome do curso é obrigatório' });
    }

    if (nome.trim().length > 200) {
      return res.status(400).json({ erro: 'Nome do curso deve ter no máximo 200 caracteres' });
    }

    const aluno = await Aluno.buscarPorId(req.aluno.id);
    if (!aluno) return res.status(404).json({ erro: 'Aluno não encontrado' });

    const { data: cursoCriado, error: errCurso } = await supabase
      .from('cursos')
      .insert({
        aluno_id: req.aluno.id,
        nome: nome.trim(),
        instituicao: typeof instituicao === 'string' && instituicao.trim() ? instituicao.trim().slice(0, 200) : null,
        previsao: typeof previsao === 'string' && previsao ? previsao : null,
        data_inicio: (typeof dataInicio === 'string' && dataInicio) || new Date().toISOString().split('T')[0],
        status: 'em andamento',
        origem: origem === 'catalogo' ? 'catalogo' : 'personalizado'
      })
      .select('*')
      .single();

    if (errCurso) throw errCurso;

    const materiasCriadas = [];

    if (Array.isArray(materias)) {
      for (const mat of materias) {
        if (!mat || typeof mat.nome !== 'string' || !mat.nome.trim()) continue;

        const { data: matCriada, error: errMat } = await supabase
          .from('materias')
          .insert({
            curso_id: cursoCriado.id,
            nome: mat.nome.trim().slice(0, 200),
            status: 'não iniciada'
          })
          .select('*')
          .single();

        if (errMat) throw errMat;

        const assuntosCriados = [];
        if (Array.isArray(mat.assuntos)) {
          for (const ass of mat.assuntos) {
            const titulo = typeof ass === 'string'
              ? ass.trim()
              : (typeof ass?.titulo === 'string' ? ass.titulo.trim() : '');

            if (!titulo) continue;

            const prioridade = (typeof ass === 'object' && PRIORIDADES.includes(ass?.prioridade))
              ? ass.prioridade
              : 'média';

            const { data: assCriado, error: errAss } = await supabase
              .from('assuntos')
              .insert({
                materia_id: matCriada.id,
                titulo: titulo.slice(0, 200),
                status: 'não iniciado',
                prioridade,
                anotacao: ''
              })
              .select('*')
              .single();

            if (errAss) throw errAss;

            assuntosCriados.push({
              id: assCriado.id,
              titulo: assCriado.titulo,
              status: assCriado.status,
              prioridade: assCriado.prioridade,
              anotacao: assCriado.anotacao || ''
            });
          }
        }

        materiasCriadas.push({
          id: matCriada.id,
          nome: matCriada.nome,
          status: matCriada.status,
          assuntos: assuntosCriados
        });
      }
    }

    return res.status(201).json({
      sucesso: true,
      dados: {
        id: cursoCriado.id,
        nome: cursoCriado.nome,
        instituicao: cursoCriado.instituicao || '',
        dataInicio: cursoCriado.data_inicio || '',
        previsao: cursoCriado.previsao || '',
        status: cursoCriado.status,
        origem: cursoCriado.origem,
        materias: materiasCriadas
      }
    });
  } catch (err) {
    console.error('addCurso:', err);
    return res.status(500).json({ erro: 'Erro ao adicionar curso' });
  }
}

async function updateCurso(req, res) {
  try {
    const { cId } = req.params;
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Curso não encontrado' });
    }

    const { nome, status, previsao, dataInicio, instituicao, nota_final, certificado_url, origem } = req.body;
    const campos = {};

    if (nome !== undefined) {
      if (typeof nome !== 'string' || !nome.trim() || nome.trim().length > 200) {
        return res.status(400).json({ erro: 'Nome do curso inválido' });
      }
      campos.nome = nome.trim();
    }
    if (status !== undefined) {
      if (!STATUS_CURSO.includes(status)) {
        return res.status(400).json({ erro: 'Status do curso inválido' });
      }
      campos.status = status;
    }
    if (previsao !== undefined) campos.previsao = previsao || null;
    if (dataInicio !== undefined) campos.data_inicio = dataInicio || null;
    if (instituicao !== undefined && typeof instituicao === 'string') {
      campos.instituicao = instituicao.trim().slice(0, 200);
    }
    if (nota_final !== undefined) {
      const nota = Number(nota_final);
      if (Number.isNaN(nota) || nota < 0 || nota > 10) {
        return res.status(400).json({ erro: 'nota_final deve estar entre 0 e 10' });
      }
      campos.nota_final = nota;
    }
    if (certificado_url !== undefined && typeof certificado_url === 'string') {
      campos.certificado_url = certificado_url.trim().slice(0, 500);
    }
    if (origem !== undefined && origem !== 'catalogo') {
      campos.origem = origem;
    }

    if (!Object.keys(campos).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    const { data, error } = await supabase
      .from('cursos')
      .update(campos)
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ erro: 'Curso não encontrado' });

    const aluno = await Aluno.buscarPorId(req.aluno.id);
    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao atualizar curso' });
  }
}

async function deleteCurso(req, res) {
  try {
    const { cId } = req.params;
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Curso não encontrado' });
    }

    const { data, error } = await supabase
      .from('cursos')
      .delete()
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ erro: 'Curso não encontrado' });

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
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Curso não encontrado' });
    }

    const { data: curso } = await supabase
      .from('cursos')
      .select('id')
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .maybeSingle();

    if (!curso) return res.status(404).json({ erro: 'Curso não encontrado' });

    const { data, error } = await supabase
      .from('materias')
      .insert({
        curso_id: cId,
        nome: nome.trim().slice(0, 200),
        status: 'não iniciada'
      })
      .select('id, nome, status')
      .single();

    if (error) throw error;

    return res.status(201).json({
      sucesso: true,
      dados: { id: data.id, nome: data.nome, status: data.status, assuntos: [] }
    });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao adicionar matéria' });
  }
}

async function updateMateria(req, res) {
  try {
    const { cId, mId } = req.params;
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(mId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Matéria não encontrada' });
    }

    const campos = {};
    const { nome, status } = req.body;

    if (nome !== undefined) {
      if (typeof nome !== 'string' || !nome.trim() || nome.trim().length > 200) {
        return res.status(400).json({ erro: 'Nome da matéria inválido' });
      }
      campos.nome = nome.trim();
    }
    if (status !== undefined) {
      if (!STATUS_MATERIA.includes(status)) {
        return res.status(400).json({ erro: 'Status da matéria inválido' });
      }
      campos.status = status;
    }

    if (!Object.keys(campos).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    const { data: curso } = await supabase
      .from('cursos')
      .select('id')
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .maybeSingle();

    if (!curso) return res.status(404).json({ erro: 'Matéria não encontrada' });

    const { data, error } = await supabase
      .from('materias')
      .update(campos)
      .eq('id', mId)
      .eq('curso_id', cId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ erro: 'Matéria não encontrada' });

    const aluno = await Aluno.buscarPorId(req.aluno.id);
    return res.json({ sucesso: true, dados: aluno });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao atualizar matéria' });
  }
}

async function deleteMateria(req, res) {
  try {
    const { cId, mId } = req.params;
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(mId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Matéria não encontrada' });
    }

    const { data: curso } = await supabase
      .from('cursos')
      .select('id')
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .maybeSingle();

    if (!curso) return res.status(404).json({ erro: 'Matéria não encontrada' });

    const { data, error } = await supabase
      .from('materias')
      .delete()
      .eq('id', mId)
      .eq('curso_id', cId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ erro: 'Matéria não encontrada' });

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
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(mId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Matéria não encontrada' });
    }

    const prioridadeLimpa = prioridade || 'média';
    if (!PRIORIDADES.includes(prioridadeLimpa)) {
      return res.status(400).json({ erro: 'Prioridade inválida' });
    }

    const { data: curso } = await supabase
      .from('cursos')
      .select('id')
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .maybeSingle();

    if (!curso) return res.status(404).json({ erro: 'Matéria não encontrada' });

    const { data: materia } = await supabase
      .from('materias')
      .select('id')
      .eq('id', mId)
      .eq('curso_id', cId)
      .maybeSingle();

    if (!materia) return res.status(404).json({ erro: 'Matéria não encontrada' });

    const { data, error } = await supabase
      .from('assuntos')
      .insert({
        materia_id: mId,
        titulo: titulo.trim().slice(0, 200),
        status: 'não iniciado',
        prioridade: prioridadeLimpa,
        anotacao: ''
      })
      .select('id, titulo, status, prioridade, anotacao')
      .single();

    if (error) throw error;

    return res.status(201).json({ sucesso: true, dados: data });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao adicionar assunto' });
  }
}

async function updateAssunto(req, res) {
  try {
    const { cId, mId, aId } = req.params;
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(mId) || !Aluno.isUuid(aId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Assunto não encontrado' });
    }

    const { titulo, status, prioridade, anotacao } = req.body;
    const campos = {};

    if (titulo !== undefined) {
      if (typeof titulo !== 'string' || !titulo.trim() || titulo.trim().length > 200) {
        return res.status(400).json({ erro: 'Título do assunto inválido' });
      }
      campos.titulo = titulo.trim();
    }
    if (status !== undefined) {
      if (!STATUS_ASSUNTO.includes(status)) {
        return res.status(400).json({ erro: 'Status do assunto inválido' });
      }
      campos.status = status;
    }
    if (prioridade !== undefined) {
      if (!PRIORIDADES.includes(prioridade)) {
        return res.status(400).json({ erro: 'Prioridade inválida' });
      }
      campos.prioridade = prioridade;
    }
    if (anotacao !== undefined) {
      if (typeof anotacao !== 'string') {
        return res.status(400).json({ erro: 'Anotação deve ser um texto válido' });
      }
      campos.anotacao = anotacao.slice(0, 2000);
    }

    if (!Object.keys(campos).length) {
      return res.status(400).json({ erro: 'Nenhum campo válido informado para atualização' });
    }

    const { data: cursoRef } = await supabase
      .from('cursos')
      .select('id')
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .maybeSingle();

    if (!cursoRef) return res.status(404).json({ erro: 'Assunto não encontrado' });

    const { data: materiaRef } = await supabase
      .from('materias')
      .select('id')
      .eq('id', mId)
      .eq('curso_id', cId)
      .maybeSingle();

    if (!materiaRef) return res.status(404).json({ erro: 'Assunto não encontrado' });

    const { data: atualizado, error: errAss } = await supabase
      .from('assuntos')
      .update(campos)
      .eq('id', aId)
      .eq('materia_id', mId)
      .select('id')
      .maybeSingle();

    if (errAss) throw errAss;
    if (!atualizado) return res.status(404).json({ erro: 'Assunto não encontrado' });

    // Auto-atualizar status da matéria e do curso
    const aluno = await Aluno.buscarPorId(req.aluno.id);
    const curso = aluno.cursos.find(c => c.id === cId);
    const materia = curso?.materias.find(m => m.id === mId);

    if (materia && status !== undefined) {
      const total = materia.assuntos.length;
      const concluidos = materia.assuntos.filter(a => a.status === 'concluído').length;
      const emAndamento = materia.assuntos.filter(a => a.status === 'em andamento').length;

      let novoStatus = 'não iniciada';
      if (total > 0 && concluidos === total) novoStatus = 'concluída';
      else if (concluidos > 0 || emAndamento > 0) novoStatus = 'em andamento';

      if (novoStatus !== materia.status) {
        await supabase
          .from('materias')
          .update({ status: novoStatus })
          .eq('id', mId)
          .eq('curso_id', cId);
        materia.status = novoStatus;
      }

      const todosAssuntos = curso.materias.flatMap(m => m.assuntos);
      if (todosAssuntos.length > 0) {
        const todosConcluidos = todosAssuntos.every(a => a.status === 'concluído');
        const algumIniciado = todosAssuntos.some(a => a.status !== 'não iniciado');
        const novoStatusCurso = todosConcluidos
          ? 'concluído'
          : (algumIniciado ? 'em andamento' : 'não iniciado');

        if (novoStatusCurso !== curso.status) {
          await supabase
            .from('cursos')
            .update({ status: novoStatusCurso })
            .eq('id', cId)
            .eq('aluno_id', req.aluno.id);
          curso.status = novoStatusCurso;
        }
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
    if (!Aluno.isUuid(cId) || !Aluno.isUuid(mId) || !Aluno.isUuid(aId) || !Aluno.isUuid(req.aluno.id)) {
      return res.status(404).json({ erro: 'Assunto não encontrado' });
    }

    const { data: curso } = await supabase
      .from('cursos')
      .select('id')
      .eq('id', cId)
      .eq('aluno_id', req.aluno.id)
      .maybeSingle();

    if (!curso) return res.status(404).json({ erro: 'Assunto não encontrado' });

    const { data: materia } = await supabase
      .from('materias')
      .select('id')
      .eq('id', mId)
      .eq('curso_id', cId)
      .maybeSingle();

    if (!materia) return res.status(404).json({ erro: 'Assunto não encontrado' });

    const { data, error } = await supabase
      .from('assuntos')
      .delete()
      .eq('id', aId)
      .eq('materia_id', mId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ erro: 'Assunto não encontrado' });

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
