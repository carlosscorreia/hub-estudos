let catalogoCompleto = [];
let meusCursos       = [];
let cursoParaAdd     = null;
let cursoParaEnviar  = null;

// ─── Carregar ─────────────────────────────────────────────
async function carregarCatalogo() {
  try {
    const [resCat, resAluno] = await Promise.all([
      apiFetch('/api/catalogo'),
      apiFetch('/api/alunos/me')
    ]);

    catalogoCompleto = resCat.dados;
    meusCursos       = resAluno.dados.cursos;

    renderizarCatalogos(catalogoCompleto);
  } catch (err) {
    mostrarAlerta('alerta-cat', 'Erro ao carregar catálogo: ' + err.message);
  }
}

function renderizarCatalogos(cursos) {
  const senai      = cursos.filter(c => c.origem === 'sistema');
  const comunidade = cursos.filter(c => c.origem === 'comunidade');

  renderizarGrid('grid-senai',      senai);
  renderizarGrid('grid-comunidade', comunidade);

  // Resultado de busca
  const divRes   = document.getElementById('resultado-busca');
  const busca    = document.getElementById('input-busca').value.trim();
  const cat      = document.getElementById('select-categoria').value;
  const filtrando = busca || cat !== 'Todos';

  if (filtrando) {
    divRes.style.display = 'block';
    divRes.textContent   = `${cursos.length} curso${cursos.length !== 1 ? 's' : ''} encontrado${cursos.length !== 1 ? 's' : ''}`;
  } else {
    divRes.style.display = 'none';
  }
}

function renderizarGrid(idGrid, cursos) {
  const grid = document.getElementById(idGrid);

  if (!cursos.length) {
    grid.innerHTML = `
      <div class="comunidade-vazio" style="grid-column:1/-1">
        Nenhum curso disponível aqui ainda.
      </div>`;
    return;
  }

  grid.innerHTML = cursos.map(c => `
    <div class="cat-card">
      <div>
        <p class="cat-card__nome">${escaparHtml(c.nome)}</p>
        <p class="cat-card__inst">
          ${escaparHtml(c.instituicao_padrao || 'Instituição não informada')} · ${escaparHtml(c.categoria)}
        </p>
      </div>

      <div class="cat-card__materias">
        ${(c.materias || []).slice(0, 4).map(m => `
          <div class="cat-card__materia">
            <span>${escaparHtml(m.nome)}</span>
            <span class="cat-card__assuntos">
              ${(m.assuntos || []).slice(0, 3).map(escaparHtml).join(', ')}
              ${(m.assuntos || []).length > 3 ? '...' : ''}
            </span>
          </div>`).join('')}
        ${(c.materias || []).length > 4
          ? `<p class="txt-sub" style="font-size:0.75rem;margin-top:4px">
               +${c.materias.length - 4} matéria(s)
             </p>`
          : ''}
      </div>

      <div class="cat-card__footer">
        <span class="badge ${c.origem === 'comunidade' ? 'badge-andamento' : 'badge-concluido'}">
          ${c.origem === 'comunidade' ? 'comunidade' : 'SENAI'}
        </span>
        <button class="btn btn-primario btn-sm"
          onclick="prepararAdd('${escaparHtml(c._id)}')">
          + Adicionar
        </button>
      </div>
    </div>`).join('');
}

// ─── Filtro local ─────────────────────────────────────────
function filtrarCatalogo() {
  const busca = document.getElementById('input-busca').value.trim().toLowerCase();
  const cat   = document.getElementById('select-categoria').value;

  const filtrados = catalogoCompleto.filter(c => {
    const nomeOk = !busca || c.nome.toLowerCase().includes(busca);
    const catOk  = cat === 'Todos' || c.categoria === cat;
    return nomeOk && catOk;
  });

  renderizarCatalogos(filtrados);
}

function limparFiltros() {
  document.getElementById('input-busca').value      = '';
  document.getElementById('select-categoria').value = 'Todos';
  renderizarCatalogos(catalogoCompleto);
}

// ─── Adicionar curso do catálogo ──────────────────────────
function prepararAdd(cursoId) {
  const curso = catalogoCompleto.find(c => c._id === cursoId);
  if (!curso) return;
  cursoParaAdd = curso;
  document.getElementById('confirm-add-desc').textContent =
    `Deseja adicionar "${curso.nome}" ao seu dashboard?`;
  abrirModal('modal-confirmar-add');
}

async function confirmarAddCurso() {
  const c = cursoParaAdd;

  const body = {
    nome:        c.nome,
    instituicao: c.instituicao_padrao || '',
    origem:      'catalogo',
    materias: (c.materias || []).map(m => ({
      nome:     m.nome,
      assuntos: (m.assuntos || []).map(titulo => ({ titulo, prioridade: 'média' }))
    }))
  };

  try {
    const res = await apiFetch('/api/alunos/me/cursos', 'POST', body);
    fecharModal('modal-confirmar-add');
    mostrarAlerta('alerta-cat', `"${c.nome}" adicionado com sucesso!`, 'sucesso');
    setTimeout(() => {
      window.location.href = `curso.html?cursoId=${res.dados.id}`;
    }, 1200);
  } catch (err) {
    mostrarAlerta('alerta-confirm-add', err.message);
  }
}

// ─── Compartilhar curso da comunidade ─────────────────────
function abrirCompartilhar() {
  cursoParaEnviar = null;

  const personalizados = meusCursos.filter(c => c.origem === 'personalizado');
  const lista          = document.getElementById('lista-meus-cursos');

  if (!personalizados.length) {
    lista.innerHTML = `
      <p class="txt-sub" style="font-size:0.85rem;text-align:center;padding:16px 0">
        Você não tem cursos personalizados para compartilhar.<br>
        Crie um no dashboard primeiro.
      </p>`;
  } else {
    lista.innerHTML = personalizados.map(c => `
      <div class="curso-opcao" id="opcao-${escaparHtml(c.id)}"
        onclick="selecionarCursoParaEnviar('${escaparHtml(c.id)}')">
        ${escaparHtml(c.nome)}
        ${c.instituicao ? `<span class="txt-sub"> · ${escaparHtml(c.instituicao)}</span>` : ''}
      </div>`).join('');
  }

  abrirModal('modal-compartilhar');
}

function selecionarCursoParaEnviar(id) {
  document.querySelectorAll('.curso-opcao').forEach(el => el.classList.remove('selecionado'));
  document.getElementById(`opcao-${id}`).classList.add('selecionado');
  cursoParaEnviar = id;
}

async function enviarParaComunidade() {
  if (!cursoParaEnviar) {
    mostrarAlerta('alerta-comp', 'Selecione um curso para compartilhar.');
    return;
  }

  const curso = meusCursos.find(c => c.id === cursoParaEnviar);
  if (!curso) return;
  const body  = {
    nome:               curso.nome,
    categoria:          'Técnico',
    instituicao_padrao: curso.instituicao || '',
    materias: (curso.materias || []).map(m => ({
      nome:     m.nome,
      assuntos: (m.assuntos || []).map(a => a.titulo)
    }))
  };

  try {
    await apiFetch('/api/catalogo', 'POST', body);
    fecharModal('modal-compartilhar');
    mostrarAlerta('alerta-cat',
      'Curso enviado! Aguardando aprovação do administrador.', 'sucesso');
  } catch (err) {
    mostrarAlerta('alerta-comp', err.message);
  }
}