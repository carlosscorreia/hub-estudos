import { logout } from './api.js';
import { escaparHtml } from './utils.js';

export function renderizarHeader(paginaAtiva = '', nomeUsuario = '') {
  const nome = escaparHtml(nomeUsuario);

  const header = `
    <header class="header">
      <div class="header__inner">
        <a href="dashboard.html" class="header__logo">Hub<span> de Estudos</span></a>
        <nav class="header__nav" aria-label="Navegação principal">
          ${nome ? `<span class="header__nome">${nome}</span>` : ''}
          <a href="dashboard.html"
             class="btn btn-ghost btn-sm ${paginaAtiva === 'dashboard' ? 'ativo' : ''}">
            Dashboard
          </a>
          <a href="catalogo.html"
             class="btn btn-ghost btn-sm ${paginaAtiva === 'catalogo' ? 'ativo' : ''}">
            Catálogo
          </a>
          <button type="button" id="btn-logout" class="btn btn-ghost btn-sm">Sair</button>
        </nav>
      </div>
    </header>
  `;

  document.body.insertAdjacentHTML('afterbegin', header);
  document.getElementById('btn-logout')?.addEventListener('click', () => logout('index.html'));
}
