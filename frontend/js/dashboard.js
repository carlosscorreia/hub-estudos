let dadosAluno    = null;
let ordenacaoAtual = 'nome'; // 'nome' | 'progresso' | 'status'
let termoBusca    = '';

async function carregarDashboard() {
  try {
    const res  = await apiFetch('/api/alunos/me');
    dadosAluno = res.dados;
    renderizarBV();
    calcularStats(dadosAluno.cursos);
    aplicarFiltroEOrdem();
    preencherFormPerfil();
  } catch (err) {
    mostrarAlerta('alerta-dash', 'Erro ao carregar dados: ' + err.message);
  }
}

// ─── Boas-vindas ──────────────────────────────────────────
function renderizarBV() {
  document.getElementById('nome-aluno').textContent = `Ola, ${dadosAluno.nome}!`;
  const total = dadosAluno.cursos.length;
  document.getElementById('subtitulo-bv').textContent = total === 0
    ? 'Voce ainda nao tem cursos. Adicione um para comecar!'
    : `Voce tem ${total} curso${total > 1 ? 's' : ''} cadastrado${total > 1 ? 's' : ''}.`;
}

// ─── Estatísticas ─────────────────────────────────────────
function calcularStats(cursos) {
  let emAndamento = 0, concluidosCurso = 0, totalAss = 0, assConc = 0;

  for (const c of cursos) {
    if (c.status === 'em andamento') emAndamento++;
    if (c.status === 'concluído')    concluidosCurso++;
    for (const m of c.materias)
      for (const a of m.assuntos) {
        totalAss++;
        if (a.status === 'concluído') assConc++;
      }
  }

  const pctGeral = totalAss ? Math.round(assConc / totalAss * 100) : 0;
  document.getElementById('stat-em-andamento').textContent     = emAndamento;
  document.getElementById('stat-concluidos-curso').textContent = concluidosCurso;
  document.getElementById('stat-ass-concluidos').textContent   = assConc;
  document.getElementById('stat-progresso-geral').textContent  = pctGeral + '%';
}

// ─── Busca rápida ─────────────────────────────────────────
function onBusca(valor) {
  termoBusca = valor.toLowerCase().trim();
  aplicarFiltroEOrdem();
}

// ─── Ordenação ────────────────────────────────────────────
function onOrdenacao(valor) {
  ordenacaoAtual = valor;
  aplicarFiltroEOrdem();

  // Destaca botão ativo
  document.querySelectorAll('.btn-ordem').forEach(b => b.classList.remove('ativo'));
  const btn = document.querySelector(`.btn-ordem[data-ordem="${valor}"]`);
  if (btn) btn.classList.add('ativo');
}

function aplicarFiltroEOrdem() {
  let cursos = [...dadosAluno.cursos];

  // Filtro por busca
  if (termoBusca) {
    cursos = cursos.filter(c =>
      c.nome.toLowerCase().includes(termoBusca) ||
      (c.instituicao || '').toLowerCase().includes(termoBusca)
    );
  }

  // Ordenação
  const ordemStatus = { 'em andamento': 0, 'não iniciado': 1, 'concluído': 2 };
  if (ordenacaoAtual === 'progresso') {
    cursos.sort((a, b) => calcularProgresso(b) - calcularProgresso(a));
  } else if (ordenacaoAtual === 'status') {
    cursos.sort((a, b) => (ordemStatus[a.status] ?? 9) - (ordemStatus[b.status] ?? 9));
  } else {
    cursos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  renderizarCursos(cursos);
}

// ─── Renderizar cursos ────────────────────────────────────
function renderizarCursos(cursos) {
  const lista = document.getElementById('lista-cursos');

  if (cursos.length === 0 && termoBusca) {
    lista.innerHTML = `
      <div style="text-align:center;padding:40px;color:var(--cor-texto-sub);grid-column:1/-1">
        <p>Nenhum curso encontrado para "<strong style="color:var(--cor-texto)">${termoBusca}</strong>".</p>
      </div>`;
    return;
  }

  if (dadosAluno.cursos.length === 0) {
    lista.innerHTML = `
      <div style="text-align:center;padding:48px 20px;color:var(--cor-texto-sub);grid-column:1/-1">
        <p style="margin-bottom:16px">Nenhum curso ainda.</p>
        <button class="btn btn-primario" onclick="abrirModal('modal-curso-personalizado')">
          + Adicionar curso
        </button>
      </div>`;
    return;
  }

  lista.innerHTML = cursos.map(curso => {
    const pct = calcularProgresso(curso);
    return `
      <div class="curso-card" onclick="irParaCurso('${curso.id}')">
        <div class="curso-card__header">
          <span class="curso-card__nome">${curso.nome}</span>
          ${badgeStatus(curso.status)}
        </div>
        <p class="curso-card__inst">
          ${curso.instituicao || 'Instituicao nao informada'}
          ${curso.dataInicio  ? ' &middot; Inicio: ' + formatarData(curso.dataInicio) : ''}
          ${curso.previsao    ? ' &middot; Termino: ' + formatarData(curso.previsao) : ''}
        </p>
        <div class="progresso">
          <div class="progresso__info">
            <span>Progresso</span><span>${pct}%</span>
          </div>
          <div class="progresso__barra">
            <div class="progresso__fill" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="curso-card__footer" onclick="event.stopPropagation()">
          <button class="btn btn-primario btn-sm" onclick="irParaCurso('${curso.id}')">Abrir</button>
          <button class="btn btn-secundario btn-sm"
            onclick="confirmarDeletar('${curso.id}','${escapar(curso.nome)}')">Remover</button>
        </div>
      </div>`;
  }).join('');
}

function irParaCurso(id) { window.location.href = `curso.html?cursoId=${id}`; }

// ─── Perfil ───────────────────────────────────────────────
function preencherFormPerfil() {
  document.getElementById('perf-linkedin').value = dadosAluno.linkedin || '';
  document.getElementById('perf-horas').value    = dadosAluno.meta_horas_semana || '';
  document.getElementById('perf-bio').value      = dadosAluno.bio || '';
}

async function salvarPerfil() {
  const linkedin          = document.getElementById('perf-linkedin').value.trim();
  const meta_horas_semana = parseInt(document.getElementById('perf-horas').value) || undefined;
  const bio               = document.getElementById('perf-bio').value.trim();

  try {
    await apiFetch('/api/alunos/me', 'PUT', { linkedin, meta_horas_semana, bio });
    mostrarAlerta('alerta-perfil', 'Perfil atualizado!', 'sucesso');
    setTimeout(() => fecharModal('modal-perfil'), 1200);
    await carregarDashboard();
  } catch (err) {
    mostrarAlerta('alerta-perfil', err.message);
  }
}

// ─── Curso personalizado ──────────────────────────────────
async function criarCursoPersonalizado() {
  const nome       = document.getElementById('nc-nome').value.trim();
  const instituicao = document.getElementById('nc-inst').value.trim();
  const previsao   = document.getElementById('nc-prev').value;
  const dataInicio = document.getElementById('nc-inicio').value;

  if (!nome) { mostrarAlerta('alerta-novo-curso', 'Nome do curso e obrigatorio.'); return; }

  try {
    await apiFetch('/api/alunos/me/cursos', 'POST',
      { nome, instituicao, previsao, dataInicio, origem: 'personalizado' });
    fecharModal('modal-curso-personalizado');
    ['nc-nome','nc-inst','nc-prev','nc-inicio'].forEach(id => {
      document.getElementById(id).value = '';
    });
    await carregarDashboard();
  } catch (err) {
    mostrarAlerta('alerta-novo-curso', err.message);
  }
}

// ─── Deletar curso ────────────────────────────────────────
async function confirmarDeletar(cId, nome) {
  if (!confirm(`Remover o curso "${nome}"? Esta acao nao pode ser desfeita.`)) return;
  try {
    await apiFetch(`/api/alunos/me/cursos/${cId}`, 'DELETE');
    await carregarDashboard();
  } catch (err) {
    mostrarAlerta('alerta-dash', err.message);
  }
}

// ─── Exportar ─────────────────────────────────────────────
function exportar() {
  if (dadosAluno) exportarProgresso(dadosAluno);
}