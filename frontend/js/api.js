import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG, supabaseConfigurado } from './config.js';

let clienteSupabase = null;

export function obterSupabase() {
  if (!supabaseConfigurado()) {
    console.error('Configuração ausente: defina SUPABASE_URL e SUPABASE_ANON_KEY em frontend/js/config.js.');
    throw new Error('O sistema está indisponível no momento. Tente novamente em instantes.');
  }
  if (!clienteSupabase) {
    clienteSupabase = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  }
  return clienteSupabase;
}

export async function obterSessaoEPerfil({ exigirAdmin = false, caminhoLogin = 'index.html' } = {}) {
  const supabase = obterSupabase();
  const { data: sessaoData, error: sessaoError } = await supabase.auth.getSession();

  if (sessaoError) {
    throw sessaoError;
  }

  const sessao = sessaoData?.session;
  if (!sessao) {
    window.location.href = caminhoLogin;
    return null;
  }

  const { data: perfil, error: perfilError } = await supabase
    .from('perfis')
    .select('id, nome, email, role, linkedin, meta_horas_semana, bio, criado_em')
    .eq('id', sessao.user.id)
    .maybeSingle();

  // Em falha transitória de rede/API, não desconecta o usuário para preservar a sessão ativa.
  if (perfilError) {
    throw perfilError;
  }

  if (!perfil) {
    await supabase.auth.signOut();
    window.location.href = caminhoLogin;
    return null;
  }

  if (exigirAdmin && perfil.role !== 'admin') {
    window.location.href = caminhoLogin;
    return null;
  }

  return { supabase, sessao, perfil };
}

export async function logout(caminhoLogin = 'index.html') {
  try {
    if (supabaseConfigurado()) {
      await obterSupabase().auth.signOut();
    }
  } finally {
    window.location.href = caminhoLogin;
  }
}

export async function chamarApiAdmin(rota, metodo = 'GET', body = null) {
  const supabase = obterSupabase();
  const { data: sessaoData } = await supabase.auth.getSession();
  const token = sessaoData?.session?.access_token;

  if (!token) {
    window.location.href = '../index.html';
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  const opcoes = {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`
    }
  };

  if (body !== null) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(body);
  }

  let resposta;
  try {
    resposta = await fetch(`${CONFIG.ADMIN_API_URL}${rota}`, opcoes);
  } catch {
    throw new Error('Não foi possível conectar ao servidor administrativo.');
  }

  let dados = null;
  try {
    dados = await resposta.json();
  } catch {
    dados = null;
  }

  if (resposta.status === 401) {
    await logout('../index.html');
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (!resposta.ok) {
    throw new Error(dados?.erro || 'Erro ao processar solicitação administrativa.');
  }

  return dados;
}
