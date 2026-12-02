import {
  abrirModal,
  comCarregamento,
  configurarModais,
  fecharModal,
  limparAlerta,
  mostrarAlerta,
  obterSessaoEPerfil,
  tratarErro
} from './api.js';
import { renderizarHeader } from './header.js';
import { escaparHtml } from './utils.js';

let contexto = null;
let catalogoCompleto = [];
let cursosPersonalizados = [];
let cursoParaAdd = null;
let cursoParaEnviar = null;

async function iniciarCatalogo() {
  configurarModais();

  try {
    contexto = await obterSessaoEPerfil();
    if (!contexto) return;

    renderizarHeader('catalogo', contexto.perfil.nome);
    registrarEventos();
    await carregarCatalogo();
  } catch (err) {
    mostrarAlerta('alerta-cat', tratarErro(err, 'Erro ao carregar catálogo.'));
  }
}

async function carregarCatalogo() {
  const { supabase, perfil } = contexto;

  try {
    const [{ data: catData, error: catError }, { data: meusData, error: meusError }] =
      await Promise.all([
        supabase
          .from('catalogo_cursos')
          .select('id, nome, categoria, instituicao_padrao, origem, materias, criado_em')
          .eq('aprovado', true)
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

    catalogoCompleto = catData || [];
    cursosPersonalizados = meusData || [];

    renderizarCatalogos(catalogoCompleto);
  } catch (err) {
    mostrarAlerta('alerta-cat', `Erro ao carregar catálogo: ${tratarErro(err)}`);
  }
}

function renderizarCatalogos(cursos) {
  const sistema = cursos.filter(c => c.origem === 'sistema');
  const comunidade = cursos.filter(c => c.origem === 'comunidade');

  renderizarGrid('grid-senai', sistema);
  renderizarGrid('grid-comunidade', comunidade);

  const divResultado = document.getElementById('resultado-busca');
  const busca = document.getElementById('input-busca').value.trim();
  const categoria = document.getElementById('select-categoria').value;
  const filtrando = Boolean(busca || categoria !== 'Todos');

  if (filtrando) {
    divResultado.hidden = false;
    divResultado.textContent = `${cursos.length} curso${cursos.length !== 1 ? 's' : ''} encontrado${cursos.length !== 1 ? 's' : ''}`;
  } else {
    divResultado.hidden = true;
  }
}

function renderizarGrid(idGrid, cursos) {
  const grid = document.getElementById(idGrid);

  if (!cursos.length) {
    grid.innerHTML = '<div class="comunidade-vazio">Nenhum curso disponível nesta seção ainda.</div>';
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

  const filtrados = catalogoCompleto.filter(c => {
    const nomeOk = !busca || c.nome.toLowerCase().includes(busca);
    const catOk = categoria === 'Todos' || c.categoria === categoria;
    return nomeOk && catOk;
  });

  renderizarCatalogos(filtrados);
}

function limparFiltros() {
  document.getElementById('input-busca').value = '';
  document.getElementById('select-categoria').value = 'Todos';
  renderizarCatalogos(catalogoCompleto);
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
      const { supabase, perfil } = contexto;
      const cursoOrigem = cursoParaAdd;

      const { data: novoCurso, error: cursoError } = await supabase
        .from('cursos')
        .insert({
          aluno_id: perfil.id,
          nome: cursoOrigem.nome,
          instituicao: cursoOrigem.instituicao_padrao || null,
          data_inicio: new Date().toISOString().split('T')[0],
          origem: 'catalogo',
          status: 'não iniciado'
        })
        .select('id')
        .single();

      if (cursoError) throw cursoError;

      const materiasOrigem = Array.isArray(cursoOrigem.materias) ? cursoOrigem.materias : [];
      if (materiasOrigem.length) {
        const materiasParaInserir = materiasOrigem
          .filter(m => m && typeof m.nome === 'string' && m.nome.trim())
          .map((m, idx) => ({
            curso_id: novoCurso.id,
            nome: m.nome.trim(),
            status: 'não iniciada',
            ordem: idx
          }));

        if (materiasParaInserir.length) {
          const { data: materiasCriadas, error: matError } = await supabase
            .from('materias')
            .insert(materiasParaInserir)
            .select('id, ordem');

          if (matError) throw matError;

          const assuntosParaInserir = [];
          for (const matCriada of materiasCriadas || []) {
            const listaAssuntos = materiasOrigem[matCriada.ordem]?.assuntos || [];
            listaAssuntos.forEach((titulo, ordemAssunto) => {
              if (typeof titulo === 'string' && titulo.trim()) {
                assuntosParaInserir.push({
                  materia_id: matCriada.id,
                  titulo: titulo.trim(),
                  status: 'não iniciado',
                  prioridade: 'média',
                  ordem: ordemAssunto
                });
              }
            });
          }

          if (assuntosParaInserir.length) {
            const { error: assError } = await supabase.from('assuntos').insert(assuntosParaInserir);
            if (assError) throw assError;
          }
        }
      }

      fecharModal('modal-confirmar-add');
      mostrarAlerta('alerta-cat', `"${cursoOrigem.nome}" adicionado com sucesso!`, 'sucesso');
      setTimeout(() => {
        window.location.href = `curso.html?cursoId=${novoCurso.id}`;
      }, 900);
    } catch (err) {
      mostrarAlerta('alerta-confirm-add', tratarErro(err, 'Erro ao adicionar curso.'));
    }
  });
}

function abrirCompartilhar() {
  cursoParaEnviar = null;
  limparAlerta('alerta-comp');

  const lista = document.getElementById('lista-meus-cursos');
  const btnEnviar = document.getElementById('btn-enviar-comunidade');

  if (!cursosPersonalizados.length) {
    lista.innerHTML = `
      <p class="estado-vazio-inline">
        Você não tem cursos personalizados para compartilhar.<br>
        Crie um curso personalizado no dashboard primeiro.
      </p>`;
    btnEnviar.disabled = true;
  } else {
    btnEnviar.disabled = false;
    lista.innerHTML = cursosPersonalizados.map(c => `
      <button type="button" class="curso-opcao" data-curso-opcao="${escaparHtml(c.id)}">
        <span>${escaparHtml(c.nome)}</span>
        ${c.instituicao ? `<span class="txt-sub"> · ${escaparHtml(c.instituicao)}</span>` : ''}
      </button>`).join('');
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

  const categoria = document.getElementById('comp-categoria').value || 'Técnico';
  const materiasFormatadas = (curso.materias || []).map(m => ({
    nome: m.nome,
    assuntos: (m.assuntos || []).map(a => a.titulo)
  }));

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

      fecharModal('modal-compartilhar');
      mostrarAlerta('alerta-cat', 'Curso enviado! Aguardando aprovação do administrador.', 'sucesso');
    } catch (err) {
      mostrarAlerta('alerta-comp', tratarErro(err, 'Erro ao enviar curso.'));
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

  document.getElementById('grid-senai')?.addEventListener('click', lidarClickGrid);
  document.getElementById('grid-comunidade')?.addEventListener('click', lidarClickGrid);

  document.getElementById('lista-meus-cursos')?.addEventListener('click', event => {
    const opcao = event.target.closest('[data-curso-opcao]');
    if (opcao) selecionarCursoParaEnviar(opcao.dataset.cursoOpcao);
  });
}

iniciarCatalogo();
