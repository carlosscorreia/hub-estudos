const { validate: isUuid } = require('uuid');
const { supabase } = require('../config/db');

function formatarCatalogo(c) {
  return {
    _id: c.id,
    id: c.id,
    nome: c.nome,
    categoria: c.categoria,
    instituicao_padrao: c.instituicao_padrao || '',
    origem: c.origem,
    criadoPor: c.criado_por || null,
    aprovado: c.aprovado,
    materias: c.materias || [],
    criadoEm: c.criado_em
  };
}

async function listarAprovados(busca, categoria) {
  let query = supabase
    .from('catalogo')
    .select('*')
    .eq('aprovado', true)
    .order('criado_em', { ascending: true });

  if (typeof busca === 'string' && busca.trim()) {
    query = query.ilike('nome', `%${busca.trim()}%`);
  }

  if (typeof categoria === 'string' && categoria.trim() && categoria !== 'Todos') {
    query = query.eq('categoria', categoria.trim());
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []).map(formatarCatalogo);
}

async function listarPendentes() {
  const { data, error } = await supabase
    .from('catalogo')
    .select('*')
    .eq('aprovado', false)
    .order('criado_em', { ascending: true });

  if (error) throw error;
  return (data || []).map(formatarCatalogo);
}

async function contarPendentes() {
  const { count, error } = await supabase
    .from('catalogo')
    .select('id', { count: 'exact', head: true })
    .eq('aprovado', false);

  if (error) throw error;
  return count || 0;
}

async function criar(dados) {
  const { data, error } = await supabase
    .from('catalogo')
    .insert({
      nome: dados.nome,
      categoria: dados.categoria || 'Técnico',
      instituicao_padrao: dados.instituicao_padrao || null,
      origem: dados.origem || 'sistema',
      criado_por: dados.criadoPor || null,
      aprovado: dados.aprovado || false,
      materias: dados.materias || []
    })
    .select('*')
    .single();

  if (error) throw error;
  return formatarCatalogo(data);
}

async function aprovarPorId(id) {
  if (!isUuid(id)) return null;

  const { data, error } = await supabase
    .from('catalogo')
    .update({ aprovado: true })
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return formatarCatalogo(data);
}

module.exports = {
  listarAprovados,
  listarPendentes,
  contarPendentes,
  criar,
  aprovarPorId
};
