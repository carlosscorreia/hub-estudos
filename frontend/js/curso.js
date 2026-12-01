const params  = new URLSearchParams(window.location.search);
const cursoId = params.get('cursoId');
let cursoAtual  = null;
let materiaAlvo = null;
let assuntoAlvo = null;

if (!cursoId) window.location.href = 'dashboard.html';

async function carregarCurso() {
  try {
    const res  = await apiFetch('/api/alunos/me');
    cursoAtual = res.dados.cursos.find(c => c.id === cursoId);
    if (!cursoAtual) { window.location.href = 'dashboard.html'; return; }

    renderizarTopo();
    renderizarMaterias();

    document.getElementById('loading-curso').style.display  = 'none';
    document.getElementById('curso-topo').style.display     = 'block';
    document.getElementById('materias-lista').style.display = 'flex';
  } catch (err) {
    mostrarAlerta('alerta-curso', 'Erro ao carregar curso: ' + err.message);
  }
}

function renderizarTopo() {
  const c   = cursoAtual;
  const pct = calcularProgresso(c);

  document.title = `${c.nome} — Hub de Estudos`;
  document.getElementById('curso-nome').textContent       = c.nome;
  document.getElementById('curso-inst').textContent       = c.instituicao || '';
  document.getElementById('curso-inicio').textContent     = c.dataInicio ? 'Inicio: ' + formatarData(c.dataInicio) : '';
  document.getElementById('curso-prev').textContent       = c.previsao   ? 'Termino: ' + formatarData(c.previsao)  : '';
  document.getElementById('curso-status-badge').innerHTML = badgeStatus(c.status);
  document.getElementById('curso-pct').textContent        = pct + '%';
  document.getElementById('curso-fill').style.width       = pct + '%';
}

function renderizarMaterias() {
  const lista = document.getElementById('materias-lista');

  if (!cursoAtual.materias.length) {
    lista.innerHTML = `
      <div style="text-align:center;padding:40px;color:var(--cor-texto-sub)">
        <p>Nenhuma materia ainda.</p>
        <button class="btn btn-primario btn-sm" style="margin-top:12px"
          onclick="abrirModal('modal-add-materia')">+ Adicionar materia</button>
      </div>`;
    return;
  }

  lista.innerHTML = cursoAtual.materias.map(m => `
    <div class="materia-card" id="mat-${m.id}">
      <div class="materia-header" onclick="toggleMateria('${m.id}')">
        <div class="materia-header__esq">
          <span class="materia-chevron">&#9654;</span>
          ${dotStatus(m.status)}
          <span class="materia-nome">${m.nome}</span>
          ${badgeStatus(m.status)}
        </div>
        <div class="materia-acoes" onclick="event.stopPropagation()">
          <button class="btn-icone" onclick="abrirEditarMateria('${m.id}')">ed</button>
          <button class="btn-icone btn-icone--perigo"
            onclick="deletarMateria('${m.id}','${escapar(m.nome)}')">rm</button>
        </div>
      </div>
      <div class="materia-corpo">${renderizarAssuntos(m)}</div>
    </div>`).join('');
}

function toggleMateria(mId) {
  document.getElementById(`mat-${mId}`).classList.toggle('aberta');
}

function renderizarAssuntos(m) {
  let html = `
    <div class="secao-header-mat">
      <span class="txt-sub">Assuntos (${m.assuntos.length})</span>
      <button class="btn btn-primario btn-sm"
        onclick="abrirAddAssunto('${m.id}')">+ Assunto</button>
    </div>
    <div class="assuntos-lista">`;

  if (!m.assuntos.length) {
    html += `<p class="txt-sub" style="font-size:0.82rem;padding:8px 0">Nenhum assunto ainda.</p>`;
  } else {
    html += m.assuntos.map(a => `
      <div class="assunto-item" style="${a.anotacao ? 'flex-wrap:wrap' : ''}">
        <div class="assunto-esq" style="${a.anotacao ? 'width:100%' : ''}">
          ${dotStatus(a.status)}
          <span class="assunto-titulo">${a.titulo}</span>
        </div>
        ${a.anotacao ? `
          <div style="width:100%;padding-left:20px;margin-top:4px">
            <p style="font-size:0.78rem;color:var(--cor-texto-sub);
                      line-height:1.5;white-space:pre-wrap">${a.anotacao}</p>
          </div>` : ''}
        <div style="display:flex;align-items:center;gap:8px;
                    justify-content:flex-end;${a.anotacao ? 'width:100%' : 'flex-shrink:0'};margin-top:${a.anotacao ? '6' : '0'}px">
          <div class="assunto-badges">
            ${badgePrioridade(a.prioridade)}
            ${badgeStatus(a.status)}
          </div>
          <div class="assunto-acoes">
            <button class="btn-icone"
              onclick="abrirEditarAssunto('${m.id}','${a.id}')">ed</button>
            <button class="btn-icone btn-icone--perigo"
              onclick="deletarAssunto('${m.id}','${a.id}','${escapar(a.titulo)}')">rm</button>
          </div>
        </div>
      </div>`).join('');
  }

  return html + '</div>';
}

// ─── Matérias ─────────────────────────────────────────────
async function adicionarMateria() {
  const nome = document.getElementById('am-nome').value.trim();
  if (!nome) { mostrarAlerta('alerta-add-mat', 'Nome obrigatorio.'); return; }
  try {
    await apiFetch(`/api/alunos/me/cursos/${cursoId}/materias`, 'POST', { nome });
    document.getElementById('am-nome').value = '';
    fecharModal('modal-add-materia');
    await carregarCurso();
  } catch (err) { mostrarAlerta('alerta-add-mat', err.message); }
}

function abrirEditarMateria(mId) {
  materiaAlvo = mId;
  const m = cursoAtual.materias.find(x => x.id === mId);
  document.getElementById('em-nome').value   = m.nome;
  document.getElementById('em-status').value = m.status;
  abrirModal('modal-editar-materia');
}

async function salvarEdicaoMateria() {
  const nome   = document.getElementById('em-nome').value.trim();
  const status = document.getElementById('em-status').value;
  if (!nome) { mostrarAlerta('alerta-edit-mat', 'Nome obrigatorio.'); return; }
  try {
    await apiFetch(`/api/alunos/me/cursos/${cursoId}/materias/${materiaAlvo}`, 'PUT', { nome, status });
    fecharModal('modal-editar-materia');
    await carregarCurso();
    document.getElementById(`mat-${materiaAlvo}`)?.classList.add('aberta');
  } catch (err) { mostrarAlerta('alerta-edit-mat', err.message); }
}

async function deletarMateria(mId, nome) {
  if (!confirm(`Remover a materia "${nome}" e todos os seus assuntos?`)) return;
  try {
    await apiFetch(`/api/alunos/me/cursos/${cursoId}/materias/${mId}`, 'DELETE');
    await carregarCurso();
  } catch (err) { mostrarAlerta('alerta-curso', err.message); }
}

// ─── Assuntos ─────────────────────────────────────────────
function abrirAddAssunto(mId) {
  materiaAlvo = mId;
  document.getElementById('aa-titulo').value     = '';
  document.getElementById('aa-prioridade').value = 'média';
  abrirModal('modal-add-assunto');
}

async function adicionarAssunto() {
  const titulo     = document.getElementById('aa-titulo').value.trim();
  const prioridade = document.getElementById('aa-prioridade').value;
  if (!titulo) { mostrarAlerta('alerta-add-ass', 'Titulo obrigatorio.'); return; }
  try {
    await apiFetch(`/api/alunos/me/cursos/${cursoId}/materias/${materiaAlvo}/assuntos`,
      'POST', { titulo, prioridade });
    fecharModal('modal-add-assunto');
    await carregarCurso();
    document.getElementById(`mat-${materiaAlvo}`)?.classList.add('aberta');
  } catch (err) { mostrarAlerta('alerta-add-ass', err.message); }
}

function abrirEditarAssunto(mId, aId) {
  materiaAlvo = mId;
  assuntoAlvo = aId;
  const m = cursoAtual.materias.find(x => x.id === mId);
  const a = m.assuntos.find(x => x.id === aId);
  document.getElementById('ea-titulo').value     = a.titulo;
  document.getElementById('ea-status').value     = a.status;
  document.getElementById('ea-prioridade').value = a.prioridade;
  document.getElementById('ea-anotacao').value   = a.anotacao || '';
  document.getElementById('ea-anotacao-count').textContent = (a.anotacao || '').length;
  abrirModal('modal-editar-assunto');
}

document.addEventListener('DOMContentLoaded', () => {
  const ta = document.getElementById('ea-anotacao');
  if (ta) ta.addEventListener('input', function () {
    document.getElementById('ea-anotacao-count').textContent = this.value.length;
  });
});

async function salvarEdicaoAssunto() {
  const titulo     = document.getElementById('ea-titulo').value.trim();
  const status     = document.getElementById('ea-status').value;
  const prioridade = document.getElementById('ea-prioridade').value;
  const anotacao   = document.getElementById('ea-anotacao').value;
  if (!titulo) { mostrarAlerta('alerta-edit-ass', 'Titulo obrigatorio.'); return; }
  try {
    await apiFetch(
      `/api/alunos/me/cursos/${cursoId}/materias/${materiaAlvo}/assuntos/${assuntoAlvo}`,
      'PUT', { titulo, status, prioridade, anotacao }
    );
    fecharModal('modal-editar-assunto');
    await carregarCurso();
    document.getElementById(`mat-${materiaAlvo}`)?.classList.add('aberta');
  } catch (err) { mostrarAlerta('alerta-edit-ass', err.message); }
}

async function deletarAssunto(mId, aId, titulo) {
  if (!confirm(`Remover o assunto "${titulo}"?`)) return;
  try {
    await apiFetch(
      `/api/alunos/me/cursos/${cursoId}/materias/${mId}/assuntos/${aId}`,
      'DELETE'
    );
    await carregarCurso();
    document.getElementById(`mat-${mId}`)?.classList.add('aberta');
  } catch (err) { mostrarAlerta('alerta-curso', err.message); }
}