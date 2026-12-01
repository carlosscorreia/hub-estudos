function renderizarHeader(paginaAtiva = '') {
  const nome = escaparHtml(localStorage.getItem('hubNome') || '');

  const header = `
    <header class="header">
      <div class="header__inner">
        <a href="dashboard.html" class="header__logo">Hub<span> de Estudos</span></a>
        <nav class="header__nav">
          <span class="header__nome">${nome}</span>
          <a href="dashboard.html"
             class="btn btn-ghost btn-sm ${paginaAtiva === 'dashboard' ? 'ativo' : ''}">
            Dashboard
          </a>
          <a href="catalogo.html"
             class="btn btn-ghost btn-sm ${paginaAtiva === 'catalogo' ? 'ativo' : ''}">
            Catálogo
          </a>
          <button onclick="logout()" class="btn btn-ghost btn-sm">Sair</button>
        </nav>
      </div>
    </header>
  `;

  document.body.insertAdjacentHTML('afterbegin', header);
}

function logout() {
  localStorage.removeItem('hubToken');
  localStorage.removeItem('hubNome');
  localStorage.removeItem('hubRole');
  window.location.href = 'index.html';
}