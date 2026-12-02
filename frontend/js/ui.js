import { escaparHtml, gerarTextoRelatorio, sanitizarNomeArquivo } from './utils.js';

const SELETOR_FOCAVEL = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

const pilhaModais = [];
const callbacksFechamentoModal = new Map();
const timersAlerta = new Map();
let modaisConfigurados = false;

function obterFocaveisVisiveis(container) {
  return [...container.querySelectorAll(SELETOR_FOCAVEL)].filter(
    el => !el.hidden && el.offsetParent !== null
  );
}

export function mostrarAlerta(elementoId, mensagem, tipo = 'erro') {
  const el = document.getElementById(elementoId);
  if (!el) return;

  if (timersAlerta.has(elementoId)) {
    clearTimeout(timersAlerta.get(elementoId));
    timersAlerta.delete(elementoId);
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

  if (timersAlerta.has(elementoId)) {
    clearTimeout(timersAlerta.get(elementoId));
    timersAlerta.delete(elementoId);
  }

  el.textContent = '';
  el.className = 'alerta';
  el.removeAttribute('role');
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
    const topo = pilhaModais[pilhaModais.length - 1];
    if (!topo) return;

    const modalOverlay = document.getElementById(topo.id);
    if (!modalOverlay) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      fecharModal(topo.id);
      return;
    }

    if (event.key !== 'Tab') return;

    const focaveis = obterFocaveisVisiveis(modalOverlay);
    if (!focaveis.length) {
      event.preventDefault();
      return;
    }

    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];

    if (event.shiftKey && (document.activeElement === primeiro || !modalOverlay.contains(document.activeElement))) {
      event.preventDefault();
      ultimo.focus();
    } else if (!event.shiftKey && document.activeElement === ultimo) {
      event.preventDefault();
      primeiro.focus();
    }
  });
}

export function abrirModal(id) {
  configurarModais();
  const modalOverlay = document.getElementById(id);
  if (!modalOverlay) return;

  const indiceExistente = pilhaModais.findIndex(item => item.id === id);
  if (indiceExistente !== -1) {
    pilhaModais.splice(indiceExistente, 1);
  }

  pilhaModais.push({ id, ultimoFoco: document.activeElement });
  modalOverlay.classList.add('ativo');
  modalOverlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-aberto');

  const focaveis = obterFocaveisVisiveis(modalOverlay);
  const primeiroCampo = focaveis.find(el => !el.classList.contains('modal__fechar')) || focaveis[0];
  if (primeiroCampo && typeof primeiroCampo.focus === 'function') {
    primeiroCampo.focus();
  }
}

export function fecharModal(id, { motivo = 'cancel' } = {}) {
  const modalOverlay = document.getElementById(id);
  if (!modalOverlay) return;

  modalOverlay.classList.remove('ativo');
  modalOverlay.setAttribute('aria-hidden', 'true');

  const indice = pilhaModais.findIndex(item => item.id === id);
  let ultimoFoco = null;
  if (indice !== -1) {
    ultimoFoco = pilhaModais[indice].ultimoFoco;
    pilhaModais.splice(indice, 1);
  }

  if (!pilhaModais.length) {
    document.body.classList.remove('modal-aberto');
  }

  const aoFechar = callbacksFechamentoModal.get(id);
  if (aoFechar) {
    callbacksFechamentoModal.delete(id);
    aoFechar(motivo);
  }

  if (ultimoFoco && typeof ultimoFoco.focus === 'function' && document.contains(ultimoFoco)) {
    ultimoFoco.focus();
  }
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

function garantirModalConfirmacao() {
  let overlay = document.getElementById('modal-confirmacao');
  if (overlay) return overlay;

  const markup = `
    <div id="modal-confirmacao" class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="confirmacao-titulo" aria-hidden="true">
      <div class="modal">
        <div class="modal__header">
          <h3 id="confirmacao-titulo" class="modal__titulo">Confirmar ação</h3>
          <button type="button" class="modal__fechar" data-fechar-modal="modal-confirmacao" aria-label="Fechar">×</button>
        </div>
        <p id="confirmacao-mensagem" class="modal__mensagem"></p>
        <p id="confirmacao-descricao" class="txt-sub"></p>
        <div class="modal__acoes">
          <button type="button" id="confirmacao-cancelar" class="btn btn-ghost">Cancelar</button>
          <button type="button" id="confirmacao-ok" class="btn btn-perigo">Confirmar</button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', markup);
  overlay = document.getElementById('modal-confirmacao');
  return overlay;
}

export function confirmarAcao({
  titulo = 'Confirmar ação',
  mensagem,
  descricao = 'Esta ação não pode ser desfeita.',
  textoConfirmar = 'Confirmar',
  classeConfirmar = 'btn-perigo'
}) {
  garantirModalConfirmacao();

  document.getElementById('confirmacao-titulo').textContent = titulo;
  document.getElementById('confirmacao-mensagem').textContent = mensagem;
  const descEl = document.getElementById('confirmacao-descricao');
  descEl.textContent = descricao || '';
  descEl.hidden = !descricao;

  const btnOk = document.getElementById('confirmacao-ok');
  const btnCancelar = document.getElementById('confirmacao-cancelar');
  btnOk.textContent = textoConfirmar;
  btnOk.className = `btn ${classeConfirmar}`;

  return new Promise(resolve => {
    let resolvido = false;

    const limparListeners = () => {
      btnOk.removeEventListener('click', aoConfirmar);
      btnCancelar.removeEventListener('click', aoCancelar);
    };

    const concluir = resultado => {
      if (resolvido) return;
      resolvido = true;
      limparListeners();
      resolve(resultado);
    };

    const aoConfirmar = () => {
      callbacksFechamentoModal.delete('modal-confirmacao');
      fecharModal('modal-confirmacao', { motivo: 'confirm' });
      concluir(true);
    };

    const aoCancelar = () => {
      fecharModal('modal-confirmacao', { motivo: 'cancel' });
    };

    callbacksFechamentoModal.set('modal-confirmacao', () => concluir(false));
    btnOk.addEventListener('click', aoConfirmar);
    btnCancelar.addEventListener('click', aoCancelar);

    abrirModal('modal-confirmacao');
  });
}

export function renderizarEstadoErro(container, mensagem, { textoBotao = 'Tentar novamente', aoTentar = null, colSpan = null } = {}) {
  if (!container) return;

  const msgSegura = escaparHtml(mensagem);
  const botaoHtml = aoTentar
    ? `<button type="button" class="btn btn-secundario btn-sm" data-tentar-novamente>${escaparHtml(textoBotao)}</button>`
    : '';

  if (colSpan !== null) {
    container.innerHTML = `
      <tr>
        <td colspan="${Number(colSpan)}" class="tabela-vazia">
          <p class="mb-0">${msgSegura}</p>
          ${botaoHtml ? `<div class="mt-16">${botaoHtml}</div>` : ''}
        </td>
      </tr>`;
  } else {
    container.innerHTML = `
      <div class="estado-vazio">
        <p>${msgSegura}</p>
        ${botaoHtml}
      </div>`;
  }

  if (aoTentar) {
    container.querySelector('[data-tentar-novamente]')?.addEventListener('click', aoTentar, { once: true });
  }
}

export function exportarProgresso(perfil, cursos) {
  const data = new Date().toLocaleDateString('pt-BR');
  const texto = gerarTextoRelatorio(perfil, cursos, data);
  const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const nomeSlug = sanitizarNomeArquivo(perfil?.nome, 'aluno');

  link.href = url;
  link.download = `hub-estudos-${nomeSlug}-${data.replace(/\//g, '-')}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
