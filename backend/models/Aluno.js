const { validate: isUuid } = require('uuid');
const { supabase } = require('../config/db');

// Campos para buscar aluno completo com cursos, matérias e assuntos
const SELECT_COMPLETO = `
  id, nome, email, role, linkedin, meta_horas_semana, bio, criado_em,
  cursos (
    id, nome, instituicao, data_inicio, previsao, status, origem, nota_final, certificado_url, criado_em,
    materias (
      id, nome, status, criado_em,
      assuntos (
        id, titulo, status, prioridade, anotacao, criado_em
      )
    )
  )
`;

function formatarAluno(aluno) {
  const cursosOrdenados = (aluno.cursos || []).sort(
    (a, b) => new Date(a.criado_em) - new Date(b.criado_em)
  );

  const cursos = cursosOrdenados.map(c => {
    const materiasOrdenadas = (c.materias || []).sort(
      (a, b) => new Date(a.criado_em) - new Date(b.criado_em)
    );

    const materias = materiasOrdenadas.map(m => {
      const assuntosOrdenados = (m.assuntos || []).sort(
        (a, b) => new Date(a.criado_em) - new Date(b.criado_em)
      );

      return {
        id: m.id,
        nome: m.nome,
        status: m.status,
        assuntos: assuntosOrdenados.map(a => ({
          id: a.id,
          titulo: a.titulo,
          status: a.status,
          prioridade: a.prioridade,
          anotacao: a.anotacao || ''
        }))
      };
    });

    return {
      id: c.id,
      nome: c.nome,
      instituicao: c.instituicao || '',
      dataInicio: c.data_inicio || '',
      previsao: c.previsao || '',
      status: c.status,
      origem: c.origem,
      nota_final: c.nota_final,
      certificado_url: c.certificado_url,
      materias
    };
  });

  return {
    _id: aluno.id,
    id: aluno.id,
    nome: aluno.nome,
    email: aluno.email,
    role: aluno.role,
    linkedin: aluno.linkedin || '',
    meta_horas_semana: aluno.meta_horas_semana,
    bio: aluno.bio || '',
    criadoEm: aluno.criado_em,
    cursos
  };
}

async function buscarPorId(id) {
  if (!isUuid(id)) return null;

  const { data, error } = await supabase
    .from('alunos')
    .select(SELECT_COMPLETO)
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return formatarAluno(data);
}

async function buscarPorEmail(email) {
  const { data, error } = await supabase
    .from('alunos')
    .select('id, nome, email, senha, role')
    .eq('email', email)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function criar(dados) {
  const { data, error } = await supabase
    .from('alunos')
    .insert(dados)
    .select('id, nome, email, role, criado_em')
    .single();

  if (error) throw error;
  return data;
}

async function atualizarPerfil(id, campos) {
  if (!isUuid(id)) return null;

  const { data, error } = await supabase
    .from('alunos')
    .update(campos)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return buscarPorId(id);
}

async function listarPaginado(page, limit) {
  const inicio = (page - 1) * limit;
  const fim = inicio + limit - 1;

  const { data, count, error } = await supabase
    .from('alunos')
    .select(SELECT_COMPLETO, { count: 'exact' })
    .eq('role', 'aluno')
    .order('criado_em', { ascending: false })
    .range(inicio, fim);

  if (error) throw error;

  const alunos = (data || []).map(formatarAluno);
  return { alunos, total: count || 0 };
}

async function listarTodosComCursos() {
  const { data, error } = await supabase
    .from('alunos')
    .select(SELECT_COMPLETO)
    .eq('role', 'aluno');

  if (error) throw error;
  return (data || []).map(formatarAluno);
}

async function deletarPorId(id) {
  if (!isUuid(id)) return false;

  const { error } = await supabase
    .from('alunos')
    .delete()
    .eq('id', id);

  if (error) throw error;
  return true;
}

module.exports = {
  isUuid,
  buscarPorId,
  buscarPorEmail,
  criar,
  atualizarPerfil,
  listarPaginado,
  listarTodosComCursos,
  deletarPorId
};
