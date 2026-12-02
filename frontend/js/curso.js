import { obterSessaoEPerfil } from './api.js';
import { atualizarNomeHeader, renderizarHeader } from './header.js';
import {
  abrirModal,
  comCarregamento,
  configurarModais,
  confirmarAcao,
  fecharModal,
  limparAlerta,
  mostrarAlerta,
  renderizarEstadoErro
} from './ui.js';
import {
  badgePrioridade,
  badgeStatus,
  calcularProgresso,
  dotStatus,
  escaparHtml,
  formatarData,
  ordenarPorOrdemECriacao,
  proximoStatusAssunto,
  traduzirErroSupabase,
  validarNotaFinal,
  validarUrlHttp,
  validarUuid
} from './utils.js';

const ICONE_EDITAR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const ICONE_REMOVER = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';

const params = new URLSearchParams(window.location.search);
const cursoId = params.get('cursoId');

let contexto = null;
let cursoAtual = null;
let materiaAlvo = null;
let assuntoAlvo = null;
const materiasAbertas = new Set();
const assuntosEmAtualizacao = new Set();

function exibirCursoIndisponivel(mensagem) {
  document.getElementById('loading-curso').hidden = true;
  document.getElementById('btn-nova-materia').hidden = true;
  const lista = document.getElementById('materias-lista');
  lista.hidden = false;
  renderizarEstadoErro(lista, mensagem, {
    textoBotao: 'Ir para o dashboard',
    aoTentar: () => {
      window.location.href = 'dashboard.html';
    }
  });
}

async function iniciarCurso() {
  if (!cursoId) {
    window.location.href = 'dashboard.html';
    return;
  }

  configurarModais();
  renderizarHeader({ paginaAtiva: 'dashboard' });

  if (!validarUuid(cursoId)) {
    exibirCursoIndisponivel('Curso não encontrado ou endereço inválido.');
    return;
  }

  try {
    contexto = await obterSessaoEPerfil();
    if (!contexto) return;

    atualizarNomeHeader(contexto.perfil.nome);
    registrarEventos();
    await carregarCurso();
  } catch (err) {
    const msg = traduzirErroSupabase(err, 'Erro ao carregar curso.');
    document.getElementById('loading-curso').hidden = true;
    mostrarAlerta('alerta-curso', msg);
    const lista = document.getElementById('materias-lista');
    lista.hidden = false;
    renderizarEstadoErro(lista, msg, { aoTentar: () => window.location.reload() });
  }
}

async function carregarCurso() {
  const { supabase, perfil } = contexto;

  try {
    const { data: curso, error } = await supabase
      .from('cursos')
      .select('id, nome, instituicao, data_inicio, previsao, status, origem, nota_final, certificado_url, materias(id, nome, status, ordem, criado_em, assuntos(id, titulo, status, prioridade, anotacao, ordem, criado_em))')
      .eq('id', cursoId)
      .eq('aluno_id', perfil.id)
      .maybeSingle();

    if (error) throw error;
    if (!curso) {
      exibirCursoIndisponivel('Curso não encontrado ou você não tem acesso a ele.');
      return;
    }

    curso.materias = ordenarPorOrdemECriacao(curso.materias).map(m => ({
      ...m,
      assuntos: ordenarPorOrdemECriacao(m.assuntos)
    }));

    cursoAtual = curso;
    document.getElementById('btn-nova-materia').hidden = false;

    renderizarTopo();
    renderizarMaterias();

    document.getElementById('loading-curso').hidden = true;
    document.getElementById('curso-topo').hidden = false;
    document.getElementById('materias-lista').hidden = false;
  } catch (err) {
    const msg = `Erro ao carregar curso: ${traduzirErroSupabase(err)}`;
    document.getElementById('loading-curso').hidden = true;
    mostrarAlerta('alerta-curso', msg);
    if (!cursoAtual) {
      const lista = document.getElementById('materias-lista');
      lista.hidden = false;
      renderizarEstadoErro(lista, msg, { aoTentar: carregarCurso });
    }
  }
}

function renderizarTopo() {
  const c = cursoAtual;
  const pct = calcularProgresso(c);

  document.title = `${c.nome} — Hub de Estudos`;
  document.getElementById('curso-nome').textContent = c.nome;
  document.getElementById('curso-inst').textContent = c.instituicao || '';
  document.getElementById('curso-inicio').textContent = c.data_inicio ? `Início: ${formatarData(c.data_inicio)}` : '';
  document.getElementById('curso-prev').textContent = c.previsao ? `Término: ${formatarData(c.previsao)}` : '';
  document.getElementById('curso-nota').textContent =
    c.nota_final !== null && c.nota_final !== undefined ? `Nota: ${c.nota_final}` : '';

  const certEl = document.getElementById('curso-certificado');
  if (c.certificado_url && validarUrlHttp(c.certificado_url)) {
    certEl.innerHTML = `<a href="${escaparHtml(c.certificado_url)}" target="_blank" rel="noopener noreferrer">Certificado</a>`;
  } else {
    certEl.textContent = '';
  }

  document.getElementById('curso-status-badge').innerHTML = badgeStatus(c.status);
  document.getElementById('curso-pct').textContent = `${pct}%`;
  document.getElementById('curso-fill').style.width = `${pct}%`;

  const barra = document.getElementById('curso-progressbar');
  if (barra) barra.setAttribute('aria-valuenow', String(pct));
}

function renderizarMaterias() {
  const lista = document.getElementById('materias-lista');

  if (!cursoAtual.materias.length) {
    lista.innerHTML = `
      <div class="estado-vazio">
        <p>Nenhuma matéria cadastrada ainda.</p>
        <button type="button" class="btn btn-primario btn-sm" data-abrir-add-materia>
          + Adicionar matéria
        </button>
      </div>`;
    return;
  }

  lista.innerHTML = cursoAtual.materias.map(m => {
    const aberta = materiasAbertas.has(m.id);
    const mIdSeguro = escaparHtml(m.id);
    const assuntos = m.assuntos || [];
    const concluidos = assuntos.filter(a => a.status === 'concluído').length;
    const contagemHtml = assuntos.length
      ? `<span class="materia-contagem">${concluidos}/${assuntos.length}</span>`
      : '';

    return `
      <article class="materia-card ${aberta ? 'aberta' : ''}" id="mat-${mIdSeguro}">
        <div class="materia-header">
          <button type="button"
                  class="materia-toggle"
                  data-toggle-materia="${mIdSeguro}"
                  aria-expanded="${aberta}">
            <span class="materia-chevron" aria-hidden="true">&#9654;</span>
            ${dotStatus(m.status)}
            <span class="materia-nome">${escaparHtml(m.nome)}</span>
            ${contagemHtml}
            ${badgeStatus(m.status)}
          </button>
          <div class="materia-acoes">
            <button type="button"
                    class="btn-icone"
                    title="Editar matéria"
                    aria-label="Editar matéria ${escaparHtml(m.nome)}"
                    data-editar-materia="${mIdSeguro}">
              ${ICONE_EDITAR}
            </button>
            <button type="button"
                    class="btn-icone btn-icone--perigo"
                    title="Remover matéria"
                    aria-label="Remover matéria ${escaparHtml(m.nome)}"
                    data-remover-materia="${mIdSeguro}">
              ${ICONE_REMOVER}
            </button>
          </div>
        </div>
        <div class="materia-corpo">${renderizarAssuntos(m)}</div>
      </article>`;
  }).join('');
}

function renderizarAssuntos(materia) {
  const mIdSeguro = escaparHtml(materia.id);
  const assuntos = materia.assuntos || [];

  const itensHtml = !assuntos.length
    ? '<p class="estado-vazio-inline">Nenhum assunto nesta matéria ainda.</p>'
    : assuntos.map(a => {
      const aIdSeguro = escaparHtml(a.id);
      const proxStatus = proximoStatusAssunto(a.status);
      const carregando = assuntosEmAtualizacao.has(a.id);

      return `
        <div class="assunto-item">
          <div class="assunto-linha-principal">
            <div class="assunto-esq">
              <button type="button"
                      class="btn-status-rapido"
                      title="Alterar status para ${escaparHtml(proxStatus)}"
                      aria-label="Alterar status de ${escaparHtml(a.titulo)} para ${escaparHtml(proxStatus)}"
                      data-ciclar-assunto="${mIdSeguro}:${aIdSeguro}"
                      ${carregando ? 'disabled' : ''}>
                ${dotStatus(a.status)}
              </button>
              <span class="assunto-titulo">${escaparHtml(a.titulo)}</span>
            </div>
            <div class="assunto-direita">
              <div class="assunto-badges">
                ${badgePrioridade(a.prioridade)}
                ${badgeStatus(a.status)}
              </div>
              <div class="assunto-acoes">
                <button type="button"
                        class="btn-icone"
                        title="Editar assunto"
                        aria-label="Editar assunto ${escaparHtml(a.titulo)}"
                        data-editar-assunto="${mIdSeguro}:${aIdSeguro}">
                  ${ICONE_EDITAR}
                </button>
                <button type="button"
                        class="btn-icone btn-icone--perigo"
                        title="Remover assunto"
                        aria-label="Remover assunto ${escaparHtml(a.titulo)}"
                        data-remover-assunto="${mIdSeguro}:${aIdSeguro}">
                  ${ICONE_REMOVER}
                </button>
              </div>
            </div>
          </div>
          ${a.anotacao
            ? `<p class="assunto-anotacao">${escaparHtml(a.anotacao)}</p>`
            : ''}
        </div>`;
    }).join('');

  return `
    <div class="secao-header-mat">
      <span class="txt-sub">Assuntos (${assuntos.length})</span>
      <button type="button" class="btn btn-primario btn-sm" data-abrir-add-assunto="${mIdSeguro}">
        + Assunto
      </button>
    </div>
    <div class="assuntos-lista">${itensHtml}</div>`;
}

function abrirEditarCurso() {
  if (!cursoAtual) return;
  limparAlerta('alerta-edit-curso');
  document.getElementById('ec-nome').value = cursoAtual.nome || '';
  document.getElementById('ec-inst').value = cursoAtual.instituicao || '';
  document.getElementById('ec-inicio').value = cursoAtual.data_inicio || '';
  document.getElementById('ec-prev').value = cursoAtual.previsao || '';
  document.getElementById('ec-nota').value =
    cursoAtual.nota_final !== null && cursoAtual.nota_final !== undefined ? cursoAtual.nota_final : '';
  document.getElementById('ec-certificado').value = cursoAtual.certificado_url || '';
  abrirModal('modal-editar-curso');
}

async function salvarEdicaoCurso(event) {
  event.preventDefault();
  limparAlerta('alerta-edit-curso');

  const nome = document.getElementById('ec-nome').value.trim();
  const instituicao = document.getElementById('ec-inst').value.trim();
  const dataInicio = document.getElementById('ec-inicio').value;
  const previsao = document.getElementById('ec-prev').value;
  const notaValor = document.getElementById('ec-nota').value.trim();
  const certificadoUrl = document.getElementById('ec-certificado').value.trim();

  if (!nome) {
    mostrarAlerta('alerta-edit-curso', 'O nome do curso é obrigatório.');
    return;
  }

  if (dataInicio && previsao && previsao < dataInicio) {
    mostrarAlerta('alerta-edit-curso', 'A previsão de término não pode ser anterior ao início.');
    return;
  }

  const validacaoNota = validarNotaFinal(notaValor);
  if (!validacaoNota.valido) {
    mostrarAlerta('alerta-edit-curso', validacaoNota.erro);
    return;
  }

  if (!validarUrlHttp(certificadoUrl)) {
    mostrarAlerta('alerta-edit-curso', 'A URL do certificado deve começar com http:// ou https://.');
    return;
  }

  const botao = event.submitter || document.getElementById('btn-salvar-curso');
  await comCarregamento(botao, 'Salvando...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase
        .from('cursos')
        .update({
          nome,
          instituicao: instituicao || null,
          data_inicio: dataInicio || null,
          previsao: previsao || null,
          nota_final: validacaoNota.valor,
          certificado_url: certificadoUrl || null
        })
        .eq('id', cursoId);

      if (error) throw error;

      fecharModal('modal-editar-curso');
      await carregarCurso();
      mostrarAlerta('alerta-curso', 'Curso atualizado com sucesso.', 'sucesso');
    } catch (err) {
      mostrarAlerta('alerta-edit-curso', traduzirErroSupabase(err, 'Erro ao atualizar curso.'));
    }
  });
}

function abrirModalAddMateria() {
  limparAlerta('alerta-add-mat');
  document.getElementById('form-add-materia')?.reset();
  abrirModal('modal-add-materia');
}

async function adicionarMateria(event) {
  event.preventDefault();
  limparAlerta('alerta-add-mat');

  const nome = document.getElementById('am-nome').value.trim();
  if (!nome) {
    mostrarAlerta('alerta-add-mat', 'O nome da matéria é obrigatório.');
    return;
  }

  const botao = event.submitter || document.getElementById('btn-add-materia');
  await comCarregamento(botao, 'Adicionando...', async () => {
    try {
      const { supabase } = contexto;
      const { data: nova, error } = await supabase
        .from('materias')
        .insert({
          curso_id: cursoId,
          nome,
          status: 'não iniciada',
          ordem: cursoAtual.materias.length
        })
        .select('id')
        .single();

      if (error) throw error;

      materiasAbertas.add(nova.id);
      event.target.reset();
      fecharModal('modal-add-materia');
      await carregarCurso();
      mostrarAlerta('alerta-curso', `Matéria "${nome}" adicionada.`, 'sucesso');
    } catch (err) {
      mostrarAlerta('alerta-add-mat', traduzirErroSupabase(err, 'Erro ao adicionar matéria.'));
    }
  });
}

function abrirEditarMateria(mId) {
  materiaAlvo = mId;
  const materia = cursoAtual.materias.find(x => x.id === mId);
  if (!materia) return;

  limparAlerta('alerta-edit-mat');
  document.getElementById('em-nome').value = materia.nome;
  abrirModal('modal-editar-materia');
}

async function salvarEdicaoMateria(event) {
  event.preventDefault();
  limparAlerta('alerta-edit-mat');

  const nome = document.getElementById('em-nome').value.trim();
  if (!nome) {
    mostrarAlerta('alerta-edit-mat', 'O nome da matéria é obrigatório.');
    return;
  }

  const botao = event.submitter || document.getElementById('btn-salvar-materia');
  await comCarregamento(botao, 'Salvando...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase
        .from('materias')
        .update({ nome })
        .eq('id', materiaAlvo);

      if (error) throw error;

      fecharModal('modal-editar-materia');
      await carregarCurso();
      mostrarAlerta('alerta-curso', 'Matéria atualizada.', 'sucesso');
    } catch (err) {
      mostrarAlerta('alerta-edit-mat', traduzirErroSupabase(err, 'Erro ao atualizar matéria.'));
    }
  });
}

async function removerMateria(mId) {
  const materia = cursoAtual.materias.find(x => x.id === mId);
  const nome = materia ? materia.nome : 'esta matéria';

  const confirmado = await confirmarAcao({
    titulo: 'Remover matéria',
    mensagem: `Remover a matéria "${nome}"?`,
    descricao: 'Todos os assuntos e anotações dessa matéria serão removidos.',
    textoConfirmar: 'Remover'
  });

  if (!confirmado) return;

  try {
    const { supabase } = contexto;
    const { error } = await supabase.from('materias').delete().eq('id', mId);
    if (error) throw error;

    materiasAbertas.delete(mId);
    await carregarCurso();
    mostrarAlerta('alerta-curso', `Matéria "${nome}" removida.`, 'sucesso');
  } catch (err) {
    mostrarAlerta('alerta-curso', traduzirErroSupabase(err, 'Erro ao remover matéria.'));
  }
}

function abrirAddAssunto(mId) {
  materiaAlvo = mId;
  limparAlerta('alerta-add-ass');
  document.getElementById('form-add-assunto')?.reset();
  document.getElementById('aa-prioridade').value = 'média';
  abrirModal('modal-add-assunto');
}

async function adicionarAssunto(event) {
  event.preventDefault();
  limparAlerta('alerta-add-ass');

  const titulo = document.getElementById('aa-titulo').value.trim();
  const prioridade = document.getElementById('aa-prioridade').value;
  if (!titulo) {
    mostrarAlerta('alerta-add-ass', 'O título do assunto é obrigatório.');
    return;
  }

  const materia = cursoAtual.materias.find(m => m.id === materiaAlvo);
  const ordem = materia ? materia.assuntos.length : 0;

  const botao = event.submitter || document.getElementById('btn-add-assunto');
  await comCarregamento(botao, 'Adicionando...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase.from('assuntos').insert({
        materia_id: materiaAlvo,
        titulo,
        status: 'não iniciado',
        prioridade,
        ordem
      });

      if (error) throw error;

      materiasAbertas.add(materiaAlvo);
      fecharModal('modal-add-assunto');
      await carregarCurso();
      mostrarAlerta('alerta-curso', `Assunto "${titulo}" adicionado.`, 'sucesso');
    } catch (err) {
      mostrarAlerta('alerta-add-ass', traduzirErroSupabase(err, 'Erro ao adicionar assunto.'));
    }
  });
}

function abrirEditarAssunto(mId, aId) {
  materiaAlvo = mId;
  assuntoAlvo = aId;

  const materia = cursoAtual.materias.find(x => x.id === mId);
  const assunto = materia?.assuntos.find(x => x.id === aId);
  if (!assunto) return;

  limparAlerta('alerta-edit-ass');
  document.getElementById('ea-titulo').value = assunto.titulo;
  document.getElementById('ea-status').value = assunto.status;
  document.getElementById('ea-prioridade').value = assunto.prioridade;
  document.getElementById('ea-anotacao').value = assunto.anotacao || '';
  document.getElementById('ea-anotacao-count').textContent = (assunto.anotacao || '').length;
  abrirModal('modal-editar-assunto');
}

async function salvarEdicaoAssunto(event) {
  event.preventDefault();
  limparAlerta('alerta-edit-ass');

  const titulo = document.getElementById('ea-titulo').value.trim();
  const status = document.getElementById('ea-status').value;
  const prioridade = document.getElementById('ea-prioridade').value;
  const anotacao = document.getElementById('ea-anotacao').value.slice(0, 2000);

  if (!titulo) {
    mostrarAlerta('alerta-edit-ass', 'O título do assunto é obrigatório.');
    return;
  }

  const botao = event.submitter || document.getElementById('btn-salvar-assunto');
  await comCarregamento(botao, 'Salvando...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase
        .from('assuntos')
        .update({ titulo, status, prioridade, anotacao })
        .eq('id', assuntoAlvo);

      if (error) throw error;

      materiasAbertas.add(materiaAlvo);
      fecharModal('modal-editar-assunto');
      await carregarCurso();
      mostrarAlerta('alerta-curso', 'Assunto atualizado.', 'sucesso');
    } catch (err) {
      mostrarAlerta('alerta-edit-ass', traduzirErroSupabase(err, 'Erro ao atualizar assunto.'));
    }
  });
}

async function ciclarStatusAssunto(mId, aId, botao) {
  if (assuntosEmAtualizacao.has(aId)) return;

  const materia = cursoAtual?.materias.find(x => x.id === mId);
  const assunto = materia?.assuntos.find(x => x.id === aId);
  if (!assunto) return;

  assuntosEmAtualizacao.add(aId);
  if (botao) botao.disabled = true;

  const novoStatus = proximoStatusAssunto(assunto.status);
  try {
    const { supabase } = contexto;
    const { error } = await supabase
      .from('assuntos')
      .update({ status: novoStatus })
      .eq('id', aId);

    if (error) throw error;

    materiasAbertas.add(mId);
    await carregarCurso();
  } catch (err) {
    mostrarAlerta('alerta-curso', traduzirErroSupabase(err, 'Erro ao atualizar status do assunto.'));
  } finally {
    assuntosEmAtualizacao.delete(aId);
    if (botao && document.contains(botao)) botao.disabled = false;
  }
}

async function removerAssunto(mId, aId) {
  const materia = cursoAtual.materias.find(x => x.id === mId);
  const assunto = materia?.assuntos.find(x => x.id === aId);
  const titulo = assunto ? assunto.titulo : 'este assunto';

  const confirmado = await confirmarAcao({
    titulo: 'Remover assunto',
    mensagem: `Remover o assunto "${titulo}"?`,
    textoConfirmar: 'Remover'
  });

  if (!confirmado) return;

  try {
    const { supabase } = contexto;
    const { error } = await supabase.from('assuntos').delete().eq('id', aId);
    if (error) throw error;

    materiasAbertas.add(mId);
    await carregarCurso();
    mostrarAlerta('alerta-curso', `Assunto "${titulo}" removido.`, 'sucesso');
  } catch (err) {
    mostrarAlerta('alerta-curso', traduzirErroSupabase(err, 'Erro ao remover assunto.'));
  }
}

function registrarEventos() {
  document.getElementById('btn-editar-curso')?.addEventListener('click', abrirEditarCurso);
  document.getElementById('btn-nova-materia')?.addEventListener('click', abrirModalAddMateria);

  document.getElementById('form-editar-curso')?.addEventListener('submit', salvarEdicaoCurso);
  document.getElementById('form-add-materia')?.addEventListener('submit', adicionarMateria);
  document.getElementById('form-editar-materia')?.addEventListener('submit', salvarEdicaoMateria);
  document.getElementById('form-add-assunto')?.addEventListener('submit', adicionarAssunto);
  document.getElementById('form-editar-assunto')?.addEventListener('submit', salvarEdicaoAssunto);

  document.getElementById('ea-anotacao')?.addEventListener('input', event => {
    document.getElementById('ea-anotacao-count').textContent = String(event.target.value.length);
  });

  document.getElementById('materias-lista')?.addEventListener('click', event => {
    const btnAbrirAddMat = event.target.closest('[data-abrir-add-materia]');
    if (btnAbrirAddMat) {
      abrirModalAddMateria();
      return;
    }

    const btnToggle = event.target.closest('[data-toggle-materia]');
    if (btnToggle) {
      const mId = btnToggle.dataset.toggleMateria;
      const card = document.getElementById(`mat-${mId}`);
      const aberta = card.classList.toggle('aberta');
      btnToggle.setAttribute('aria-expanded', String(aberta));
      if (aberta) materiasAbertas.add(mId);
      else materiasAbertas.delete(mId);
      return;
    }

    const btnEditarMat = event.target.closest('[data-editar-materia]');
    if (btnEditarMat) {
      abrirEditarMateria(btnEditarMat.dataset.editarMateria);
      return;
    }

    const btnRemMat = event.target.closest('[data-remover-materia]');
    if (btnRemMat) {
      removerMateria(btnRemMat.dataset.removerMateria);
      return;
    }

    const btnAddAss = event.target.closest('[data-abrir-add-assunto]');
    if (btnAddAss) {
      abrirAddAssunto(btnAddAss.dataset.abrirAddAssunto);
      return;
    }

    const btnCiclar = event.target.closest('[data-ciclar-assunto]');
    if (btnCiclar) {
      const [mId, aId] = btnCiclar.dataset.ciclarAssunto.split(':');
      ciclarStatusAssunto(mId, aId, btnCiclar);
      return;
    }

    const btnEditarAss = event.target.closest('[data-editar-assunto]');
    if (btnEditarAss) {
      const [mId, aId] = btnEditarAss.dataset.editarAssunto.split(':');
      abrirEditarAssunto(mId, aId);
      return;
    }

    const btnRemAss = event.target.closest('[data-remover-assunto]');
    if (btnRemAss) {
      const [mId, aId] = btnRemAss.dataset.removerAssunto.split(':');
      removerAssunto(mId, aId);
    }
  });
}

iniciarCurso();
