let paginaAtual  = 1;
let totalPaginas = 1;
let alunoAtual   = null;
let secaoAtiva   = null;
let alunosPagina = [];

// ─── Init ─────────────────────────────────────────────────
document.getElementById('nome-admin').textContent =
  localStorage.getItem('hubNome') || 'Admin';

function logoutAdmin() {
  localStorage.removeItem('hubToken');
  localStorage.removeItem('hubNome');
  localStorage.removeItem('hubRole');
  window.location.href = '../index.html';
}

// ─── Navegação por cards ──────────────────────────────────
function mostrarSecao(id) {
  if (secaoAtiva === id) {
    document.getElementById(`secao-${id}`).style.display = 'none';
    document.getElementById(`card-${id}`)?.classList.remove('ativo');
    secaoAtiva = null;
    return;
  }

  ['alunos','cursos','concluidos','pendentes'].forEach(s => {
    document.getElementById(`secao-${s}`).style.display = 'none';
    document.getElementById(`card-${s}`)?.classList.remove('ativo');
  });

  document.getElementById(`secao-${id}`).style.display = 'block';
  document.getElementById(`card-${id}`)?.classList.add('ativo');
  document.getElementById(`secao-${id}`)
    .scrollIntoView({ behavior: 'smooth', block: 'start' });
  secaoAtiva = id;

  if (id === 'alunos')     carregarAlunos(1);
  if (id === 'cursos')     carregarTodosCursos();
  if (id === 'concluidos') carregarConcluidos();
  if (id === 'pendentes')  carregarPendentes();
}

// ─── Dashboard ────────────────────────────────────────────
async function carregarDashboard() {
  try {
    const res = await apiFetch('/api/admin/dashboard');
    const d   = res.dados;
    document.getElementById('stat-alunos').textContent     = d.totalAlunos;
    document.getElementById('stat-cursos').textContent     = d.totalCursos;
    document.getElementById('stat-concluidos').textContent = d.totalAssuntosConcluidos;
    document.getElementById('stat-pendentes').textContent  = d.cursosPendentesAprovacao;
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao carregar dashboard: ' + err.message);
  }
}

// ─── Alunos ───────────────────────────────────────────────
async function carregarAlunos(pagina) {
  paginaAtual = pagina;
  const corpo = document.getElementById('tabela-body');
  corpo.innerHTML = `<tr><td colspan="5"
    style="text-align:center;padding:32px;color:var(--cor-texto-sub)">
    <div class="spinner" style="margin:0 auto"></div></td></tr>`;

  try {
    const res               = await apiFetch(`/api/admin/alunos?page=${pagina}&limit=20`);
    const { dados, paginacao } = res;
    alunosPagina = dados;

    totalPaginas = paginacao.totalPaginas;
    const totalPagExibicao = Math.max(1, totalPaginas);
    document.getElementById('pag-info').textContent =
      `Página ${paginacao.paginaAtual} de ${totalPagExibicao} · ${paginacao.totalAlunos} alunos`;
    document.getElementById('btn-anterior').disabled = pagina <= 1;
    document.getElementById('btn-proximo').disabled  = pagina >= totalPaginas;

    if (!dados.length) {
      corpo.innerHTML = `<tr><td colspan="5"
        style="text-align:center;padding:32px;color:var(--cor-texto-sub)">
        Nenhum aluno cadastrado.</td></tr>`;
      return;
    }

    corpo.innerHTML = dados.map(a => {
      const idSeguro = escaparHtml(a._id);
      return `
      <tr>
        <td style="font-weight:500">${escaparHtml(a.nome)}</td>
        <td style="color:var(--cor-texto-sub)">${escaparHtml(a.email)}</td>
        <td>${a.cursos.length} curso${a.cursos.length !== 1 ? 's' : ''}</td>
        <td style="color:var(--cor-texto-sub)">${escaparHtml(formatarData(a.criadoEm))}</td>
        <td>
          <div style="display:flex;gap:6px">
            <button class="btn btn-secundario btn-sm"
              onclick="verAluno('${idSeguro}')">Ver</button>
            <button class="btn btn-perigo btn-sm"
              onclick="confirmarDeletePorId('${idSeguro}')">Remover</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao listar alunos: ' + err.message);
  }
}

function mudarPagina(delta) {
  const nova = paginaAtual + delta;
  if (nova < 1 || nova > totalPaginas) return;
  carregarAlunos(nova);
}

// ─── Detalhe do aluno ─────────────────────────────────────
async function verAluno(id) {
  const detalhe = document.getElementById('aluno-detalhe');
  detalhe.classList.add('visivel');
  detalhe.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('det-nome').textContent = 'Carregando...';
  document.getElementById('det-campos').innerHTML = '';
  document.getElementById('det-cursos').innerHTML = '';

  try {
    const res   = await apiFetch(`/api/admin/alunos/${id}`);
    const aluno = res.dados;
    alunoAtual  = { _id: aluno._id, nome: aluno.nome };

    document.getElementById('det-nome').textContent = aluno.nome;
    document.getElementById('det-campos').innerHTML = `
      <div class="aluno-detalhe__campo">E-mail: <span>${escaparHtml(aluno.email)}</span></div>
      <div class="aluno-detalhe__campo">Cadastro: <span>${escaparHtml(formatarData(aluno.criadoEm))}</span></div>
      ${aluno.linkedin        ? `<div class="aluno-detalhe__campo">LinkedIn: <span>${escaparHtml(aluno.linkedin)}</span></div>` : ''}
      ${aluno.meta_horas_semana ? `<div class="aluno-detalhe__campo">Meta semanal: <span>${escaparHtml(aluno.meta_horas_semana)}h</span></div>` : ''}
      ${aluno.bio             ? `<div class="aluno-detalhe__campo">Bio: <span>${escaparHtml(aluno.bio)}</span></div>` : ''}`;

    document.getElementById('det-cursos').innerHTML = !aluno.cursos.length
      ? `<p class="txt-sub" style="margin-top:12px;font-size:0.85rem">Sem cursos cadastrados.</p>`
      : aluno.cursos.map(c => {
          const pct = calcularProgresso(c);
          return `
            <div class="arvore-curso">
              <div class="arvore-curso__nome">
                ${escaparHtml(c.nome)} ${badgeStatus(c.status)}
                <span class="txt-sub" style="font-size:0.78rem">(${pct}%)</span>
              </div>
              ${c.materias.map(m => `
                <div class="arvore-materia">
                  <div class="arvore-materia__nome">
                    &mdash; ${escaparHtml(m.nome)} ${badgeStatus(m.status)}
                  </div>
                  <div class="arvore-assuntos">
                    ${m.assuntos.map(a =>
                      `<span class="arvore-assunto">
                        ${a.status === 'concluído' ? '[ok]' : '[  ]'} ${escaparHtml(a.titulo)}
                      </span>`
                    ).join('')}
                  </div>
                </div>`).join('')}
            </div>`;
        }).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao carregar aluno: ' + err.message);
  }
}

function fecharDetalhe() {
  document.getElementById('aluno-detalhe').classList.remove('visivel');
  alunoAtual = null;
}

// ─── Deletar aluno ────────────────────────────────────────
function confirmarDeletePorId(id) {
  const encontrado = alunosPagina.find(a => a._id === id);
  confirmarDelete(id, encontrado ? encontrado.nome : 'aluno');
}

function confirmarDelete(id, nome) {
  alunoAtual = { _id: id, nome };
  document.getElementById('msg-confirmar-delete').textContent =
    `Tem certeza que deseja remover o aluno "${nome}"?`;
  abrirModal('modal-confirmar-delete');
}

function deletarAlunoAtual() {
  if (alunoAtual) confirmarDelete(alunoAtual._id, alunoAtual.nome);
}

async function executarDelete() {
  if (!alunoAtual) return;
  try {
    await apiFetch(`/api/admin/alunos/${alunoAtual._id}`, 'DELETE');
    fecharModal('modal-confirmar-delete');
    fecharDetalhe();
    mostrarAlerta('alerta-admin',
      `Aluno "${alunoAtual.nome}" removido com sucesso.`, 'sucesso');
    alunoAtual = null;
    await carregarAlunos(paginaAtual);
    await carregarDashboard();
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao remover: ' + err.message);
  }
}

// ─── Todos os cursos ──────────────────────────────────────
async function carregarTodosCursos() {
  const corpo = document.getElementById('tabela-cursos');
  corpo.innerHTML = `<tr><td colspan="4"
    style="text-align:center;padding:32px;color:var(--cor-texto-sub)">
    <div class="spinner" style="margin:0 auto"></div></td></tr>`;

  try {
    const res    = await apiFetch('/api/admin/cursos');
    const cursos = res.dados;

    if (!cursos.length) {
      corpo.innerHTML = `<tr><td colspan="4"
        style="text-align:center;padding:32px;color:var(--cor-texto-sub)">
        Nenhum curso cadastrado.</td></tr>`;
      return;
    }

    corpo.innerHTML = cursos.map(c => `
      <tr>
        <td style="font-weight:500">${escaparHtml(c.nome)}</td>
        <td>
          <div style="font-weight:500;font-size:0.875rem">${escaparHtml(c.alunoNome)}</div>
          <div style="font-size:0.78rem;color:var(--cor-texto-sub)">${escaparHtml(c.alunoEmail)}</div>
        </td>
        <td>${badgeStatus(c.status)}</td>
        <td>
          <div class="progresso-mini">
            <div class="progresso-mini__barra">
              <div class="progresso-mini__fill" style="width:${Number(c.progresso) || 0}%"></div>
            </div>
            <span class="progresso-mini__pct">${Number(c.progresso) || 0}%</span>
          </div>
        </td>
      </tr>`).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao listar cursos: ' + err.message);
  }
}

// ─── Assuntos concluídos ──────────────────────────────────
async function carregarConcluidos() {
  const corpo = document.getElementById('tabela-concluidos');
  corpo.innerHTML = `<tr><td colspan="5"
    style="text-align:center;padding:32px;color:var(--cor-texto-sub)">
    <div class="spinner" style="margin:0 auto"></div></td></tr>`;

  try {
    const res   = await apiFetch('/api/admin/assuntos-concluidos');
    const lista = res.dados;

    if (!lista.length) {
      corpo.innerHTML = `<tr><td colspan="5"
        style="text-align:center;padding:32px;color:var(--cor-texto-sub)">
        Nenhum assunto concluído ainda.</td></tr>`;
      return;
    }

    corpo.innerHTML = lista.map(a => `
      <tr>
        <td style="font-weight:500">${escaparHtml(a.titulo)}</td>
        <td style="color:var(--cor-texto-sub)">${escaparHtml(a.materia)}</td>
        <td style="color:var(--cor-texto-sub)">${escaparHtml(a.curso)}</td>
        <td>
          <div style="font-weight:500;font-size:0.875rem">${escaparHtml(a.alunoNome)}</div>
          <div style="font-size:0.78rem;color:var(--cor-texto-sub)">${escaparHtml(a.alunoEmail)}</div>
        </td>
        <td>${badgePrioridade(a.prioridade)}</td>
      </tr>`).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao listar assuntos: ' + err.message);
  }
}

// ─── Pendentes ────────────────────────────────────────────
function renderizarPendentesVazio(lista) {
  lista.innerHTML = `
    <div style="text-align:center;padding:32px;color:var(--cor-texto-sub);
                background:var(--cor-fundo-card);border:1px dashed var(--cor-borda);
                border-radius:12px;font-size:0.875rem">
      Nenhum curso aguardando aprovação.
    </div>`;
}

async function carregarPendentes() {
  const lista = document.getElementById('lista-pendentes');
  lista.innerHTML = `<div class="carregando">
    <div class="spinner"></div> Carregando...</div>`;

  try {
    const res      = await apiFetch('/api/admin/pendentes');
    const pendentes = res.dados;

    if (!pendentes.length) {
      renderizarPendentesVazio(lista);
      return;
    }

    lista.innerHTML = pendentes.map(c => {
      const idSeguro = escaparHtml(c._id);
      return `
      <div class="pendente-card" id="pend-${idSeguro}">
        <div class="pendente-card__info">
          <div class="pendente-card__nome">${escaparHtml(c.nome)}</div>
          <div style="font-size:0.78rem;color:var(--cor-texto-sub);margin-top:4px">
            Matérias: ${(c.materias || []).map(m =>
              `${escaparHtml(m.nome)} (${(m.assuntos || []).length} assuntos)`
            ).join(' · ')}
          </div>
        </div>
        <button class="btn btn-primario btn-sm"
          onclick="aprovarCurso('${idSeguro}')">Aprovar</button>
      </div>`;
    }).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao carregar pendentes: ' + err.message);
  }
}

async function aprovarCurso(id) {
  try {
    await apiFetch(`/api/catalogo/${id}/aprovar`, 'PUT');
    document.getElementById(`pend-${id}`)?.remove();
    const lista = document.getElementById('lista-pendentes');
    if (lista && !lista.querySelector('.pendente-card')) {
      renderizarPendentesVazio(lista);
    }
    mostrarAlerta('alerta-admin', 'Curso aprovado e publicado no catálogo!', 'sucesso');
    carregarDashboard();
  } catch (err) {
    mostrarAlerta('alerta-admin', 'Erro ao aprovar: ' + err.message);
  }
}