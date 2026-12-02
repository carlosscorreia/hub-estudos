import { obterSessaoEPerfil } from './api.js';
import { atualizarNomeHeader, renderizarHeader } from './header.js';
import {
  abrirModal,
  comCarregamento,
  configurarModais,
  fecharModal,
  limparAlerta,
  mostrarAlerta,
  renderizarEstadoErro
} from './ui.js';
import { dataLocalHojeIso, escaparHtml, traduzirErroSupabase } from './utils.js';

let contexto = null;
let catalogoCompleto = [];
let cursosPersonalizados = [];
let meusEnviosNomes = new Set();
let cursoParaAdd = null;
let cursoParaEnviar = null;

async function iniciarCatalogo() {
  configurarModais();
  renderizarHeader({ paginaAtiva: 'catalogo' });

  try {
    contexto = await obterSessaoEPerfil();
    if (!contexto) return;

    atualizarNomeHeader(contexto.perfil.nome);
    registrarEventos();
    await carregarCatalogo();
  } catch (err) {
    const msg = traduzirErroSupabase(err, 'Erro ao carregar catálogo.');
    mostrarAlerta('alerta-cat', msg);
    renderizarErroCatalogo(msg, () => window.location.reload());
  }
}

function renderizarErroCatalogo(mensagem, aoTentar = carregarCatalogo) {
  renderizarEstadoErro(document.getElementById('grid-sistema'), mensagem, { aoTentar });
  renderizarEstadoErro(document.getElementById('grid-comunidade'), mensagem, { aoTentar });
}

async function carregarCatalogo() {
  const { supabase, perfil } = contexto;

  try {
    const [{ data: catData, error: catError }, { data: meusData, error: meusError }] =
      await Promise.all([
        supabase
          .from('catalogo_cursos')
          .select('id, nome, categoria, instituicao_padrao, origem, aprovado, criado_por, materias, criado_em')
          .or(`aprovado.eq.true,criado_por.eq.${perfil.id}`)
          .order('nome', { ascending: true }),
        supabase
          .from('cursos')
          .select('id, nome, instituicao, materias(id, nome, ordem, assuntos(id, titulo, ordem))')
          .eq('aluno_id', perfil.id)
          .eq('origem', 'personalizado')
          .order('nome', { ascending: true })
      ]);

    if (catError) throw catError;
    if (meusError) throw meusError;

    const registros = catData || [];
    catalogoCompleto = registros.filter(c => c.aprovado);
    meusEnviosNomes = new Set(
      registros
        .filter(c => c.criado_por === perfil.id)
        .map(c => c.nome.trim().toLowerCase())
    );
    cursosPersonalizados = meusData || [];

    atualizarOpcoesCategoria();
    filtrarCatalogo();
  } catch (err) {
    const msg = `Erro ao carregar catálogo: ${traduzirErroSupabase(err)}`;
    mostrarAlerta('alerta-cat', msg);
    renderizarErroCatalogo(msg);
  }
}

function atualizarOpcoesCategoria() {
  const select = document.getElementById('select-categoria');
  const valorAnterior = select.value || 'Todos';
  const categorias = new Set(['Técnico', 'Livre']);

  for (const curso of catalogoCompleto) {
    if (curso.categoria) categorias.add(curso.categoria);
  }

  const ordenadas = [...categorias].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  select.innerHTML = [
    '<option value="Todos">Todas as categorias</option>',
    ...ordenadas.map(cat => `<option value="${escaparHtml(cat)}">${escaparHtml(cat)}</option>`)
  ].join('');

  select.value = categorias.has(valorAnterior) ? valorAnterior : 'Todos';
}

function renderizarCatalogos(cursos, filtrando = false) {
  const sistema = cursos.filter(c => c.origem === 'sistema');
  const comunidade = cursos.filter(c => c.origem === 'comunidade');

  renderizarGrid('grid-sistema', sistema, filtrando);
  renderizarGrid('grid-comunidade', comunidade, filtrando);

  const divResultado = document.getElementById('resultado-busca');
  if (filtrando) {
    divResultado.hidden = false;
    divResultado.textContent = `${cursos.length} curso${cursos.length !== 1 ? 's' : ''} encontrado${cursos.length !== 1 ? 's' : ''}`;
  } else {
    divResultado.hidden = true;
  }
}

function renderizarGrid(idGrid, cursos, filtrando = false) {
  const grid = document.getElementById(idGrid);

  if (!cursos.length) {
    const mensagem = filtrando
      ? 'Nenhum curso encontrado nesta seção com os filtros atuais.'
      : 'Nenhum curso disponível nesta seção ainda.';
    grid.innerHTML = `<div class="estado-vazio"><p>${mensagem}</p></div>`;
    return;
  }

  grid.innerHTML = cursos.map(c => {
    const materias = Array.isArray(c.materias) ? c.materias : [];
    const seloOrigem = c.origem === 'comunidade'
      ? 'Comunidade'
      : (c.instituicao_padrao || 'Sistema');

    return `
      <article class="cat-card">
        <div>
          <h3 class="cat-card__nome">${escaparHtml(c.nome)}</h3>
          <p class="cat-card__inst">
            ${escaparHtml(c.instituicao_padrao || 'Instituição não informada')} · ${escaparHtml(c.categoria)}
          </p>
        </div>

        <div class="cat-card__materias">
          ${materias.slice(0, 4).map(m => `
            <div class="cat-card__materia">
              <span>${escaparHtml(m.nome)}</span>
              <span class="cat-card__assuntos">
                ${(m.assuntos || []).slice(0, 3).map(escaparHtml).join(', ')}
                ${(m.assuntos || []).length > 3 ? '...' : ''}
              </span>
            </div>`).join('')}
          ${materias.length > 4
            ? `<p class="cat-card__extras">+${materias.length - 4} matéria(s)</p>`
            : ''}
        </div>

        <div class="cat-card__footer">
          <span class="badge ${c.origem === 'comunidade' ? 'badge-andamento' : 'badge-concluido'}">
            ${escaparHtml(seloOrigem)}
          </span>
          <button type="button" class="btn btn-primario btn-sm" data-adicionar-catalogo="${escaparHtml(c.id)}">
            + Adicionar
          </button>
        </div>
      </article>`;
  }).join('');
}

function filtrarCatalogo() {
  const busca = document.getElementById('input-busca').value.trim().toLowerCase();
  const categoria = document.getElementById('select-categoria').value;
  const filtrando = Boolean(busca || categoria !== 'Todos');

  const filtrados = catalogoCompleto.filter(c => {
    const nomeOk = !busca || c.nome.toLowerCase().includes(busca);
    const catOk = categoria === 'Todos' || c.categoria === categoria;
    return nomeOk && catOk;
  });

  renderizarCatalogos(filtrados, filtrando);
}

function limparFiltros() {
  document.getElementById('input-busca').value = '';
  document.getElementById('select-categoria').value = 'Todos';
  filtrarCatalogo();
}

function prepararAdd(cursoId) {
  const curso = catalogoCompleto.find(c => c.id === cursoId);
  if (!curso) return;
  cursoParaAdd = curso;
  limparAlerta('alerta-confirm-add');
  document.getElementById('confirm-add-desc').textContent =
    `Deseja adicionar "${curso.nome}" ao seu dashboard?`;
  abrirModal('modal-confirmar-add');
}

async function confirmarAddCurso() {
  if (!cursoParaAdd) return;
  const botao = document.getElementById('btn-confirmar-add');

  await comCarregamento(botao, 'Adicionando...', async () => {
    try {
      const { supabase } = contexto;
      const cursoOrigem = cursoParaAdd;

      const { data: novoCursoId, error } = await supabase.rpc('clonar_curso_catalogo', {
        p_catalogo_id: cursoOrigem.id,
        p_data_inicio: dataLocalHojeIso()
      });

      if (error) throw error;

      fecharModal('modal-confirmar-add');

      const banner = document.getElementById('banner-curso-adicionado');
      document.getElementById('texto-curso-adicionado').textContent =
        `"${cursoOrigem.nome}" foi adicionado ao seu dashboard.`;
      document.getElementById('link-abrir-adicionado').href = `curso.html?cursoId=${encodeURIComponent(novoCursoId)}`;
      banner.hidden = false;
      banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      mostrarAlerta('alerta-confirm-add', traduzirErroSupabase(err, 'Erro ao adicionar curso.'));
    }
  });
}

function abrirCompartilhar() {
  cursoParaEnviar = null;
  limparAlerta('alerta-comp');
  document.getElementById('form-compartilhar')?.reset();

  const lista = document.getElementById('lista-meus-cursos');
  const btnEnviar = document.getElementById('btn-enviar-comunidade');
  const cursosElegiveis = cursosPersonalizados.filter(c => (c.materias || []).length > 0);
  const temDisponivel = cursosElegiveis.some(c => !meusEnviosNomes.has(c.nome.trim().toLowerCase()));

  btnEnviar.disabled = !temDisponivel;

  if (!cursosElegiveis.length) {
    lista.innerHTML = `
      <p class="estado-vazio-inline">
        Você não tem cursos personalizados com matérias cadastradas para compartilhar.<br>
        Crie um curso no dashboard e adicione pelo menos uma matéria antes de enviar.
      </p>`;
  } else {
    lista.innerHTML = cursosElegiveis.map(c => {
      const jaEnviado = meusEnviosNomes.has(c.nome.trim().toLowerCase());
      return `
        <button type="button" class="curso-opcao" data-curso-opcao="${escaparHtml(c.id)}" ${jaEnviado ? 'disabled' : ''}>
          <span>${escaparHtml(c.nome)}</span>
          ${c.instituicao ? `<span class="txt-sub"> · ${escaparHtml(c.instituicao)}</span>` : ''}
          ${jaEnviado ? '<span class="txt-sub"> · Já enviado</span>' : ''}
        </button>`;
    }).join('');
  }

  abrirModal('modal-compartilhar');
}

function selecionarCursoParaEnviar(id) {
  document.querySelectorAll('.curso-opcao').forEach(el => {
    const ativo = el.dataset.cursoOpcao === id;
    el.classList.toggle('selecionado', ativo);
    el.setAttribute('aria-pressed', String(ativo));
  });
  cursoParaEnviar = id;
}

async function enviarParaComunidade(event) {
  event.preventDefault();
  limparAlerta('alerta-comp');

  if (!cursoParaEnviar) {
    mostrarAlerta('alerta-comp', 'Selecione um curso para compartilhar.');
    return;
  }

  const curso = cursosPersonalizados.find(c => c.id === cursoParaEnviar);
  if (!curso) return;

  if (meusEnviosNomes.has(curso.nome.trim().toLowerCase())) {
    mostrarAlerta('alerta-comp', 'Você já enviou um curso com este nome para o catálogo.');
    return;
  }

  const materiasFormatadas = (curso.materias || [])
    .filter(m => m && typeof m.nome === 'string' && m.nome.trim())
    .map(m => ({
      nome: m.nome.trim(),
      assuntos: (m.assuntos || []).map(a => a.titulo.trim()).filter(Boolean)
    }));

  if (!materiasFormatadas.length) {
    mostrarAlerta('alerta-comp', 'Adicione pelo menos uma matéria ao curso antes de compartilhar.');
    return;
  }

  const categoria = document.getElementById('comp-categoria').value || 'Técnico';
  const botao = event.submitter || document.getElementById('btn-enviar-comunidade');

  await comCarregamento(botao, 'Enviando...', async () => {
    try {
      const { supabase, perfil } = contexto;
      const { error } = await supabase.from('catalogo_cursos').insert({
        nome: curso.nome,
        categoria,
        instituicao_padrao: curso.instituicao || null,
        origem: 'comunidade',
        criado_por: perfil.id,
        aprovado: false,
        materias: materiasFormatadas
      });

      if (error) throw error;

      meusEnviosNomes.add(curso.nome.trim().toLowerCase());
      fecharModal('modal-compartilhar');
      mostrarAlerta('alerta-cat', 'Curso enviado! Aguardando aprovação do administrador.', 'sucesso');
    } catch (err) {
      mostrarAlerta('alerta-comp', traduzirErroSupabase(err, 'Erro ao enviar curso.'));
    }
  });
}

function registrarEventos() {
  document.getElementById('input-busca')?.addEventListener('input', filtrarCatalogo);
  document.getElementById('select-categoria')?.addEventListener('change', filtrarCatalogo);
  document.getElementById('btn-limpar-filtros')?.addEventListener('click', limparFiltros);
  document.getElementById('btn-compartilhar-curso')?.addEventListener('click', abrirCompartilhar);
  document.getElementById('btn-confirmar-add')?.addEventListener('click', confirmarAddCurso);
  document.getElementById('form-compartilhar')?.addEventListener('submit', enviarParaComunidade);

  const lidarClickGrid = event => {
    const botao = event.target.closest('[data-adicionar-catalogo]');
    if (botao) prepararAdd(botao.dataset.adicionarCatalogo);
  };

  document.getElementById('grid-sistema')?.addEventListener('click', lidarClickGrid);
  document.getElementById('grid-comunidade')?.addEventListener('click', lidarClickGrid);

  document.getElementById('lista-meus-cursos')?.addEventListener('click', event => {
    const opcao = event.target.closest('[data-curso-opcao]');
    if (opcao && !opcao.disabled) selecionarCursoParaEnviar(opcao.dataset.cursoOpcao);
  });
}

iniciarCatalogo();
