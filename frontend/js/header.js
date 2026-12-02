import { logout } from './api.js';
import { escaparHtml } from './utils.js';

export function renderizarHeader({
  paginaAtiva = '',
  nomeUsuario = '',
  admin = false,
  caminhoLogin = 'index.html'
} = {}) {
  const existente = document.querySelector('.header');
  if (existente) {
    atualizarNomeHeader(nomeUsuario);
    return;
  }

  const nome = escaparHtml(nomeUsuario);
  const navLinks = admin
    ? `<button type="button" id="btn-logout" class="btn btn-perigo btn-sm">Sair</button>`
    : `
      <a href="dashboard.html"
         class="btn btn-ghost btn-sm ${paginaAtiva === 'dashboard' ? 'ativo' : ''}">
        Dashboard
      </a>
      <a href="catalogo.html"
         class="btn btn-ghost btn-sm ${paginaAtiva === 'catalogo' ? 'ativo' : ''}">
        Catálogo
      </a>
      <button type="button" id="btn-logout" class="btn btn-ghost btn-sm">Sair</button>
    `;

  const logoHtml = admin
    ? `<span class="header__logo">Hub<span> de Estudos</span><span class="header__badge-admin">ADMIN</span></span>`
    : `<a href="dashboard.html" class="header__logo">Hub<span> de Estudos</span></a>`;

  const header = `
    <header class="header">
      <div class="header__inner">
        ${logoHtml}
        <nav class="header__nav" aria-label="${admin ? 'Navegação administrativa' : 'Navegação principal'}">
          <span class="header__nome" id="header-nome-usuario"${nome ? '' : ' hidden'}>${nome}</span>
          ${navLinks}
        </nav>
      </div>
    </header>
  `;

  document.body.insertAdjacentHTML('afterbegin', header);
  document.getElementById('btn-logout')?.addEventListener('click', () => logout(caminhoLogin));
}

export function atualizarNomeHeader(nomeUsuario = '') {
  const el = document.getElementById('header-nome-usuario');
  if (!el) return;
  const limpo = String(nomeUsuario || '').trim();
  el.textContent = limpo;
  el.hidden = !limpo;
}
