import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG, supabaseConfigurado } from './config.js';
import { gerarTextoRelatorio, traduzirErroSupabase } from './utils.js';

let clienteSupabase = null;
let ultimoFocoAntesModal = null;
let modaisConfigurados = false;
const timersAlerta = new Map();

export function obterSupabase() {
  if (!supabaseConfigurado()) {
    throw new Error(
      'Configure SUPABASE_URL e SUPABASE_ANON_KEY em frontend/js/config.js para conectar ao Supabase.'
    );
  }
  if (!clienteSupabase) {
    clienteSupabase = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  }
  return clienteSupabase;
}

export async function obterSessaoEPerfil({ exigirAdmin = false, caminhoLogin = 'index.html' } = {}) {
  const supabase = obterSupabase();
  const { data: sessaoData, error: sessaoError } = await supabase.auth.getSession();
  const sessao = sessaoData?.session;

  if (sessaoError || !sessao) {
    window.location.href = caminhoLogin;
    return null;
  }

  const { data: perfil, error: perfilError } = await supabase
    .from('perfis')
    .select('id, nome, email, role, linkedin, meta_horas_semana, bio, criado_em')
    .eq('id', sessao.user.id)
    .maybeSingle();

  if (perfilError || !perfil) {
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

export function mostrarAlerta(elementoId, mensagem, tipo = 'erro') {
  const el = document.getElementById(elementoId);
  if (!el) return;

  if (timersAlerta.has(elementoId)) {
    clearTimeout(timersAlerta.get(elementoId));
  }

  el.textContent = mensagem;
  el.className = `alerta alerta-${tipo} visivel`;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');

  const timer = setTimeout(() => {
    el.classList.remove('visivel');
    timersAlerta.delete(elementoId);
  }, tipo === 'erro' ? 6000 : 4000);

  timersAlerta.set(elementoId, timer);
}

export function limparAlerta(elementoId) {
  const el = document.getElementById(elementoId);
  if (!el) return;
  el.textContent = '';
  el.classList.remove('visivel');
}

export function configurarModais() {
  if (modaisConfigurados) return;
  modaisConfigurados = true;

  document.addEventListener('click', event => {
    const botaoFechar = event.target.closest('[data-fechar-modal]');
    if (botaoFechar) {
      fecharModal(botaoFechar.dataset.fecharModal);
      return;
    }

    if (event.target.classList.contains('modal-overlay')) {
      fecharModal(event.target.id);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const ativo = document.querySelector('.modal-overlay.ativo');
    if (ativo) fecharModal(ativo.id);
  });
}

export function abrirModal(id) {
  configurarModais();
  const modalOverlay = document.getElementById(id);
  if (!modalOverlay) return;

  ultimoFocoAntesModal = document.activeElement;
  modalOverlay.classList.add('ativo');
  modalOverlay.setAttribute('aria-hidden', 'false');

  const primeiroCampo = modalOverlay.querySelector('input, select, textarea, button:not(.modal__fechar)');
  if (primeiroCampo) primeiroCampo.focus();
}

export function fecharModal(id) {
  const modalOverlay = document.getElementById(id);
  if (!modalOverlay) return;

  modalOverlay.classList.remove('ativo');
  modalOverlay.setAttribute('aria-hidden', 'true');

  if (ultimoFocoAntesModal && typeof ultimoFocoAntesModal.focus === 'function') {
    ultimoFocoAntesModal.focus();
  }
  ultimoFocoAntesModal = null;
}

export async function comCarregamento(botao, textoCarregando, fn) {
  if (!botao) return fn();
  const textoOriginal = botao.textContent;
  botao.disabled = true;
  botao.textContent = textoCarregando;
  try {
    return await fn();
  } finally {
    botao.disabled = false;
    botao.textContent = textoOriginal;
  }
}

export function confirmarAcao({
  titulo = 'Confirmar ação',
  mensagem,
  descricao = 'Esta ação não pode ser desfeita.',
  textoConfirmar = 'Confirmar',
  classeConfirmar = 'btn-perigo'
}) {
  const overlay = document.getElementById('modal-confirmacao');
  if (!overlay) {
    return Promise.resolve(window.confirm(mensagem));
  }

  document.getElementById('confirmacao-titulo').textContent = titulo;
  document.getElementById('confirmacao-mensagem').textContent = mensagem;
  document.getElementById('confirmacao-descricao').textContent = descricao;

  const btnOk = document.getElementById('confirmacao-ok');
  const btnCancelar = document.getElementById('confirmacao-cancelar');
  btnOk.textContent = textoConfirmar;
  btnOk.className = `btn ${classeConfirmar}`;

  abrirModal('modal-confirmacao');

  return new Promise(resolve => {
    const finalizar = resultado => {
      btnOk.removeEventListener('click', aoConfirmar);
      btnCancelar.removeEventListener('click', aoCancelar);
      overlay.removeEventListener('click', aoClicarFundo);
      document.removeEventListener('keydown', aoPressionarEsc);
      fecharModal('modal-confirmacao');
      resolve(resultado);
    };

    const aoConfirmar = () => finalizar(true);
    const aoCancelar = () => finalizar(false);
    const aoClicarFundo = e => {
      if (e.target === overlay || e.target.closest('[data-fechar-modal]')) finalizar(false);
    };
    const aoPressionarEsc = e => {
      if (e.key === 'Escape') finalizar(false);
    };

    btnOk.addEventListener('click', aoConfirmar);
    btnCancelar.addEventListener('click', aoCancelar);
    overlay.addEventListener('click', aoClicarFundo);
    document.addEventListener('keydown', aoPressionarEsc);
  });
}

export function exportarProgresso(perfil, cursos) {
  const data = new Date().toLocaleDateString('pt-BR');
  const texto = gerarTextoRelatorio(perfil, cursos, data);
  const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const nomeSlug = String(perfil.nome || 'aluno')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase();

  link.href = url;
  link.download = `hub-estudos-${nomeSlug}-${data.replace(/\//g, '-')}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

export function tratarErro(err, fallback) {
  return traduzirErroSupabase(err, fallback);
}
