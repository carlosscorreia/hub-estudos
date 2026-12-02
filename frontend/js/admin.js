import { chamarApiAdmin, obterSessaoEPerfil } from './api.js';
import { renderizarHeader } from './header.js';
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
  escaparHtml,
  formatarData,
  traduzirErroSupabase
} from './utils.js';

const SECOES = ['alunos', 'cursos', 'concluidos', 'pendentes', 'catalogo'];

const CONFIG_PAGINACAO = {
  alunos: {
    limite: 20,
    colSpan: 5,
    tabelaId: 'tabela-body',
    infoId: 'pag-info',
    btnAnteriorId: 'btn-anterior',
    btnProximoId: 'btn-proximo',
    rotuloPlural: 'alunos',
    vazioMensagem: 'Nenhum aluno cadastrado.',
    erroMensagem: 'Erro ao listar alunos',
    buscar: (supabase, inicio, fim) =>
      supabase
        .from('perfis')
        .select('id, nome, email, criado_em, cursos(id)', { count: 'exact' })
        .eq('role', 'aluno')
        .order('criado_em', { ascending: false })
        .range(inicio, fim),
    aoCarregar: dados => {
      alunosPagina = dados;
    },
    renderizarLinha: a => {
      const idSeguro = escaparHtml(a.id);
      const qtdCursos = (a.cursos || []).length;
      return `
        <tr>
          <td class="celula-destaque">${escaparHtml(a.nome)}</td>
          <td class="celula-secundaria">${escaparHtml(a.email)}</td>
          <td>${qtdCursos} curso${qtdCursos !== 1 ? 's' : ''}</td>
          <td class="celula-secundaria">${escaparHtml(formatarData(a.criado_em))}</td>
          <td>
            <div class="acoes-linha">
              <button type="button" class="btn btn-secundario btn-sm" data-ver-aluno="${idSeguro}">Ver</button>
              <button type="button" class="btn btn-perigo btn-sm" data-remover-aluno="${idSeguro}">Remover</button>
            </div>
          </td>
        </tr>`;
    }
  },
  cursos: {
    limite: 20,
    colSpan: 4,
    tabelaId: 'tabela-cursos',
    infoId: 'pag-cursos-info',
    btnAnteriorId: 'btn-cursos-anterior',
    btnProximoId: 'btn-cursos-proximo',
    rotuloPlural: 'cursos',
    vazioMensagem: 'Nenhum curso cadastrado.',
    erroMensagem: 'Erro ao listar cursos',
    buscar: (supabase, inicio, fim) =>
      supabase
        .from('cursos')
        .select('id, nome, status, aluno:perfis(nome, email), materias(assuntos(status))', { count: 'exact' })
        .order('criado_em', { ascending: false })
        .range(inicio, fim),
    renderizarLinha: c => {
      const pct = calcularProgresso(c);
      return `
        <tr>
          <td class="celula-destaque">${escaparHtml(c.nome)}</td>
          <td>
            <div class="celula-destaque">${escaparHtml(c.aluno?.nome || '—')}</div>
            <div class="celula-sub">${escaparHtml(c.aluno?.email || '')}</div>
          </td>
          <td>${badgeStatus(c.status)}</td>
          <td>
            <div class="progresso-mini">
              <div class="progresso-mini__barra">
                <div class="progresso-mini__fill" style="width:${pct}%"></div>
              </div>
              <span class="progresso-mini__pct">${pct}%</span>
            </div>
          </td>
        </tr>`;
    }
  },
  concluidos: {
    limite: 30,
    colSpan: 5,
    tabelaId: 'tabela-concluidos',
    infoId: 'pag-concluidos-info',
    btnAnteriorId: 'btn-concluidos-anterior',
    btnProximoId: 'btn-concluidos-proximo',
    rotuloPlural: 'assuntos',
    vazioMensagem: 'Nenhum assunto concluído ainda.',
    erroMensagem: 'Erro ao listar assuntos',
    buscar: (supabase, inicio, fim) =>
      supabase
        .from('assuntos')
        .select('id, titulo, prioridade, materia:materias(nome, curso:cursos(nome, aluno:perfis(nome, email)))', { count: 'exact' })
        .eq('status', 'concluído')
        .order('criado_em', { ascending: false })
        .range(inicio, fim),
    renderizarLinha: a => `
      <tr>
        <td class="celula-destaque">${escaparHtml(a.titulo)}</td>
        <td class="celula-secundaria">${escaparHtml(a.materia?.nome || '—')}</td>
        <td class="celula-secundaria">${escaparHtml(a.materia?.curso?.nome || '—')}</td>
        <td>
          <div class="celula-destaque">${escaparHtml(a.materia?.curso?.aluno?.nome || '—')}</div>
          <div class="celula-sub">${escaparHtml(a.materia?.curso?.aluno?.email || '')}</div>
        </td>
        <td>${badgePrioridade(a.prioridade)}</td>
      </tr>`
  }
};

const estadoPaginacao = {
  alunos: { pagina: 1, totalPaginas: 1, reqId: 0 },
  cursos: { pagina: 1, totalPaginas: 1, reqId: 0 },
  concluidos: { pagina: 1, totalPaginas: 1, reqId: 0 }
};

let contexto = null;
let alunoDetalhe = null;
let secaoAtiva = null;
let alunosPagina = [];
let catalogoPublicados = [];
let catalogoEditandoId = null;
let reqCatalogoToken = 0;
let reqAlunoDetalheToken = 0;

async function iniciarAdmin() {
  configurarModais();

  try {
    contexto = await obterSessaoEPerfil({
      exigirAdmin: true,
      caminhoLogin: '../index.html'
    });
    if (!contexto) return;

    renderizarHeader({
      admin: true,
      nomeUsuario: contexto.perfil.nome || 'Administrador',
      caminhoLogin: '../index.html'
    });
    document.getElementById('admin-conteudo').hidden = false;

    registrarEventos();
    await carregarVisaoGeral();
  } catch (err) {
    const msg = traduzirErroSupabase(err, 'Erro ao carregar painel administrativo.');
    mostrarAlerta('alerta-admin', msg);
    const erroEl = document.getElementById('admin-erro');
    if (erroEl) {
      erroEl.hidden = false;
      renderizarEstadoErro(erroEl, msg, { aoTentar: () => window.location.reload() });
    }
  }
}

function mostrarSecao(id) {
  if (!contexto) return;
  if (secaoAtiva === id) {
    document.getElementById(`secao-${id}`).hidden = true;
    const card = document.getElementById(`card-${id}`);
    card?.classList.remove('ativo');
    card?.setAttribute('aria-expanded', 'false');
    secaoAtiva = null;
    return;
  }

  for (const s of SECOES) {
    document.getElementById(`secao-${s}`).hidden = true;
    const card = document.getElementById(`card-${s}`);
    card?.classList.remove('ativo');
    card?.setAttribute('aria-expanded', 'false');
  }

  const secao = document.getElementById(`secao-${id}`);
  const cardAtivo = document.getElementById(`card-${id}`);
  secao.hidden = false;
  cardAtivo?.classList.add('ativo');
  cardAtivo?.setAttribute('aria-expanded', 'true');
  secao.scrollIntoView({ behavior: 'smooth', block: 'start' });
  secaoAtiva = id;

  if (id === 'alunos' || id === 'cursos' || id === 'concluidos') {
    carregarListaPaginada(id, 1);
  } else if (id === 'pendentes') {
    carregarListaCatalogoAdmin({ pendentes: true });
  } else if (id === 'catalogo') {
    carregarListaCatalogoAdmin({ pendentes: false });
  }
}

async function carregarVisaoGeral() {
  const { supabase } = contexto;

  try {
    const [alunosRes, cursosRes, concluidosRes, pendentesRes, catalogoRes] = await Promise.all([
      supabase.from('perfis').select('id', { count: 'exact', head: true }).eq('role', 'aluno'),
      supabase.from('cursos').select('id', { count: 'exact', head: true }),
      supabase.from('assuntos').select('id', { count: 'exact', head: true }).eq('status', 'concluído'),
      supabase.from('catalogo_cursos').select('id', { count: 'exact', head: true }).eq('aprovado', false),
      supabase.from('catalogo_cursos').select('id', { count: 'exact', head: true }).eq('aprovado', true)
    ]);

    for (const res of [alunosRes, cursosRes, concluidosRes, pendentesRes, catalogoRes]) {
      if (res.error) throw res.error;
    }

    document.getElementById('stat-alunos').textContent = alunosRes.count ?? 0;
    document.getElementById('stat-cursos').textContent = cursosRes.count ?? 0;
    document.getElementById('stat-concluidos').textContent = concluidosRes.count ?? 0;
    document.getElementById('stat-pendentes').textContent = pendentesRes.count ?? 0;
    document.getElementById('stat-catalogo').textContent = catalogoRes.count ?? 0;
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao carregar visão geral: ${traduzirErroSupabase(err)}`);
  }
}

async function carregarListaPaginada(chave, pagina) {
  const cfg = CONFIG_PAGINACAO[chave];
  const estado = estadoPaginacao[chave];
  if (!cfg || !estado) return;

  const reqId = ++estado.reqId;
  estado.pagina = pagina;

  const corpo = document.getElementById(cfg.tabelaId);
  corpo.innerHTML = `<tr><td colspan="${cfg.colSpan}" class="tabela-vazia"><div class="spinner"></div></td></tr>`;

  try {
    const { supabase } = contexto;
    const inicio = (pagina - 1) * cfg.limite;
    const fim = inicio + cfg.limite - 1;

    const { data: dados, count, error } = await cfg.buscar(supabase, inicio, fim);
    if (error) throw error;
    if (reqId !== estado.reqId) return;

    const lista = dados || [];
    if (cfg.aoCarregar) cfg.aoCarregar(lista);

    const total = count ?? 0;
    estado.totalPaginas = Math.max(1, Math.ceil(total / cfg.limite));

    document.getElementById(cfg.infoId).textContent =
      `Página ${pagina} de ${estado.totalPaginas} · ${total} ${cfg.rotuloPlural}`;
    document.getElementById(cfg.btnAnteriorId).disabled = pagina <= 1;
    document.getElementById(cfg.btnProximoId).disabled = pagina >= estado.totalPaginas;

    if (!lista.length) {
      corpo.innerHTML = `<tr><td colspan="${cfg.colSpan}" class="tabela-vazia">${cfg.vazioMensagem}</td></tr>`;
      return;
    }

    corpo.innerHTML = lista.map(cfg.renderizarLinha).join('');
  } catch (err) {
    if (reqId !== estado.reqId) return;
    const msg = `${cfg.erroMensagem}: ${traduzirErroSupabase(err)}`;
    mostrarAlerta('alerta-admin', msg);
    renderizarEstadoErro(corpo, msg, {
      colSpan: cfg.colSpan,
      aoTentar: () => carregarListaPaginada(chave, pagina)
    });
  }
}

async function verAluno(id) {
  const token = ++reqAlunoDetalheToken;
  const detalhe = document.getElementById('aluno-detalhe');
  detalhe.hidden = false;
  detalhe.scrollIntoView({ behavior: 'smooth', block: 'start' });

  document.getElementById('det-nome').textContent = 'Carregando...';
  document.getElementById('det-campos').innerHTML = '';
  document.getElementById('det-cursos').innerHTML = '';

  try {
    const { supabase } = contexto;
    const { data: aluno, error } = await supabase
      .from('perfis')
      .select('id, nome, email, criado_em, linkedin, meta_horas_semana, bio, cursos(id, nome, status, materias(id, nome, status, assuntos(id, titulo, status)))')
      .eq('id', id)
      .single();

    if (error) throw error;
    if (token !== reqAlunoDetalheToken) return;

    alunoDetalhe = { id: aluno.id, nome: aluno.nome };
    document.getElementById('det-nome').textContent = aluno.nome;
    document.getElementById('det-campos').innerHTML = `
      <div class="aluno-detalhe__campo">E-mail: <span>${escaparHtml(aluno.email)}</span></div>
      <div class="aluno-detalhe__campo">Cadastro: <span>${escaparHtml(formatarData(aluno.criado_em))}</span></div>
      ${aluno.linkedin ? `<div class="aluno-detalhe__campo">LinkedIn: <span>${escaparHtml(aluno.linkedin)}</span></div>` : ''}
      ${aluno.meta_horas_semana ? `<div class="aluno-detalhe__campo">Meta semanal: <span>${escaparHtml(aluno.meta_horas_semana)}h</span></div>` : ''}
      ${aluno.bio ? `<div class="aluno-detalhe__campo">Bio: <span>${escaparHtml(aluno.bio)}</span></div>` : ''}`;

    const cursos = aluno.cursos || [];
    document.getElementById('det-cursos').innerHTML = !cursos.length
      ? '<p class="estado-vazio-inline">Sem cursos cadastrados.</p>'
      : cursos.map(c => {
          const pct = calcularProgresso(c);
          return `
            <div class="arvore-curso">
              <div class="arvore-curso__nome">
                <span>${escaparHtml(c.nome)}</span>
                ${badgeStatus(c.status)}
                <span class="txt-sub">(${pct}%)</span>
              </div>
              ${(c.materias || []).map(m => `
                <div class="arvore-materia">
                  <div class="arvore-materia__nome">
                    &mdash; ${escaparHtml(m.nome)} ${badgeStatus(m.status)}
                  </div>
                  <div class="arvore-assuntos">
                    ${(m.assuntos || []).map(a => `
                      <span class="arvore-assunto">
                        ${a.status === 'concluído' ? '[ok]' : '[  ]'} ${escaparHtml(a.titulo)}
                      </span>`).join('')}
                  </div>
                </div>`).join('')}
            </div>`;
        }).join('');
  } catch (err) {
    if (token !== reqAlunoDetalheToken) return;
    const msg = `Erro ao carregar aluno: ${traduzirErroSupabase(err)}`;
    mostrarAlerta('alerta-admin', msg);
    document.getElementById('det-nome').textContent = 'Erro ao carregar';
    document.getElementById('det-cursos').innerHTML = `<p class="estado-vazio-inline">${escaparHtml(msg)}</p>`;
  }
}

function fecharDetalhe() {
  reqAlunoDetalheToken++;
  document.getElementById('aluno-detalhe').hidden = true;
  alunoDetalhe = null;
}

async function removerAluno(id, nomeFallback) {
  const encontrado = alunosPagina.find(a => a.id === id);
  const nome = encontrado?.nome || nomeFallback || 'aluno';

  const confirmado = await confirmarAcao({
    titulo: 'Remover aluno',
    mensagem: `Tem certeza que deseja remover o aluno "${nome}"?`,
    descricao: 'Esta ação é irreversível e remove a conta de acesso e todos os dados vinculados.',
    textoConfirmar: 'Remover'
  });

  if (!confirmado) return;

  try {
    await chamarApiAdmin(`/api/admin/alunos/${id}`, 'DELETE');
    fecharDetalhe();
    mostrarAlerta('alerta-admin', `Aluno "${nome}" removido com sucesso.`, 'sucesso');

    const paginaAtual = estadoPaginacao.alunos.pagina;
    const proximaPagina = alunosPagina.length <= 1 && paginaAtual > 1 ? paginaAtual - 1 : paginaAtual;
    await Promise.all([carregarListaPaginada('alunos', proximaPagina), carregarVisaoGeral()]);
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao remover aluno: ${traduzirErroSupabase(err)}`);
  }
}

function renderizarCardCatalogoAdmin(curso, { pendente }) {
  const idSeguro = escaparHtml(curso.id);
  const materiasTexto = (curso.materias || [])
    .map(m => `${escaparHtml(m.nome)} (${(m.assuntos || []).length} assuntos)`)
    .join(' · ');

  const seloOrigem = curso.origem === 'comunidade' ? 'Comunidade' : 'Sistema';
  const acoesHtml = pendente
    ? `
      <button type="button" class="btn btn-primario btn-sm" data-aprovar-curso="${idSeguro}">Aprovar</button>
      <button type="button" class="btn btn-perigo btn-sm" data-rejeitar-curso="${idSeguro}">Rejeitar</button>
    `
    : `
      <button type="button" class="btn btn-secundario btn-sm" data-editar-catalogo="${idSeguro}">Editar</button>
      <button type="button" class="btn btn-perigo btn-sm" data-excluir-catalogo="${idSeguro}">Excluir</button>
    `;

  return `
    <article class="catalogo-admin-card ${pendente ? 'catalogo-admin-card--pendente' : ''}" id="${pendente ? 'pend' : 'cat'}-${idSeguro}">
      <div class="catalogo-admin-card__info">
        <div class="catalogo-admin-card__nome">${escaparHtml(curso.nome)}</div>
        <div class="catalogo-admin-card__meta">
          ${escaparHtml(seloOrigem)} · ${escaparHtml(curso.categoria)}${curso.instituicao_padrao ? ` · ${escaparHtml(curso.instituicao_padrao)}` : ''}
        </div>
        <div class="catalogo-admin-card__materias">
          Matérias: ${materiasTexto || 'Nenhuma matéria informada'}
        </div>
      </div>
      <div class="acoes-linha">${acoesHtml}</div>
    </article>`;
}

function atualizarListaCatalogoVazia(listaId, mensagemVazia) {
  const lista = document.getElementById(listaId);
  if (lista && !lista.querySelector('.catalogo-admin-card')) {
    lista.innerHTML = `<div class="estado-vazio"><p>${escaparHtml(mensagemVazia)}</p></div>`;
  }
}

async function carregarListaCatalogoAdmin({ pendentes }) {
  const token = ++reqCatalogoToken;
  const listaId = pendentes ? 'lista-pendentes' : 'lista-catalogo-aprovados';
  const mensagemVazia = pendentes
    ? 'Nenhum curso aguardando aprovação.'
    : 'Nenhum curso publicado no catálogo ainda.';

  const lista = document.getElementById(listaId);
  lista.innerHTML = '<div class="carregando"><div class="spinner"></div> Carregando...</div>';

  try {
    const { supabase } = contexto;
    const query = supabase
      .from('catalogo_cursos')
      .select('id, nome, categoria, instituicao_padrao, origem, materias, criado_em')
      .eq('aprovado', !pendentes);

    if (pendentes) {
      query.order('criado_em', { ascending: true });
    } else {
      query.order('origem', { ascending: false }).order('nome', { ascending: true });
    }

    const { data, error } = await query;
    if (error) throw error;
    if (token !== reqCatalogoToken) return;

    const itens = data || [];
    if (!pendentes) {
      catalogoPublicados = itens;
    }

    if (!itens.length) {
      lista.innerHTML = `<div class="estado-vazio"><p>${mensagemVazia}</p></div>`;
      return;
    }

    lista.innerHTML = itens.map(c => renderizarCardCatalogoAdmin(c, { pendente: pendentes })).join('');
  } catch (err) {
    if (token !== reqCatalogoToken) return;
    const msg = `Erro ao carregar catálogo: ${traduzirErroSupabase(err)}`;
    mostrarAlerta('alerta-admin', msg);
    renderizarEstadoErro(lista, msg, {
      aoTentar: () => carregarListaCatalogoAdmin({ pendentes })
    });
  }
}

async function concluirModeracaoPendente(id, mensagem) {
  document.getElementById(`pend-${id}`)?.remove();
  atualizarListaCatalogoVazia('lista-pendentes', 'Nenhum curso aguardando aprovação.');
  mostrarAlerta('alerta-admin', mensagem, 'sucesso');
  await carregarVisaoGeral();
}

async function aprovarCurso(id, botao) {
  await comCarregamento(botao, 'Aprovando...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase
        .from('catalogo_cursos')
        .update({ aprovado: true })
        .eq('id', id);

      if (error) throw error;

      await concluirModeracaoPendente(id, 'Curso aprovado e publicado no catálogo!');
    } catch (err) {
      mostrarAlerta('alerta-admin', `Erro ao aprovar curso: ${traduzirErroSupabase(err)}`);
    }
  });
}

async function rejeitarCurso(id, botao) {
  const confirmado = await confirmarAcao({
    titulo: 'Rejeitar envio',
    mensagem: 'Deseja rejeitar e excluir este curso pendente do catálogo?',
    textoConfirmar: 'Rejeitar'
  });

  if (!confirmado) return;

  await comCarregamento(botao, 'Removendo...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase
        .from('catalogo_cursos')
        .delete()
        .eq('id', id);

      if (error) throw error;

      await concluirModeracaoPendente(id, 'Envio rejeitado e removido.');
    } catch (err) {
      mostrarAlerta('alerta-admin', `Erro ao rejeitar curso: ${traduzirErroSupabase(err)}`);
    }
  });
}

function criarBlocoEditorMateria({ nome = '', assuntos = [] } = {}) {
  const bloco = document.createElement('div');
  bloco.className = 'editor-materia-bloco';
  bloco.innerHTML = `
    <div class="editor-materia-bloco__topo">
      <input type="text" class="editor-materia-nome" aria-label="Nome da matéria" placeholder="Nome da matéria *" maxlength="200" value="${escaparHtml(nome)}" />
      <button type="button" class="btn btn-perigo btn-sm" data-remover-bloco-materia>Remover</button>
    </div>
    <textarea class="editor-materia-assuntos" rows="3" aria-label="Assuntos da matéria (um por linha)" placeholder="Assuntos (um por linha)">${escaparHtml((assuntos || []).join('\n'))}</textarea>
  `;
  return bloco;
}

function abrirEditarCatalogo(id) {
  const curso = catalogoPublicados.find(c => c.id === id);
  if (!curso) return;

  catalogoEditandoId = id;
  limparAlerta('alerta-edit-cat');

  document.getElementById('cat-edit-nome').value = curso.nome || '';
  document.getElementById('cat-edit-categoria').value = curso.categoria || 'Técnico';
  document.getElementById('cat-edit-inst').value = curso.instituicao_padrao || '';
  document.getElementById('cat-edit-origem').value = curso.origem || 'sistema';

  const container = document.getElementById('cat-editor-materias');
  container.innerHTML = '';

  const materias = Array.isArray(curso.materias) && curso.materias.length
    ? curso.materias
    : [{ nome: '', assuntos: [] }];

  for (const materia of materias) {
    container.appendChild(criarBlocoEditorMateria(materia));
  }

  abrirModal('modal-editar-catalogo');
}

function lerMateriasDoEditor() {
  const blocos = [...document.querySelectorAll('#cat-editor-materias .editor-materia-bloco')];
  const materias = [];

  for (const bloco of blocos) {
    const nome = bloco.querySelector('.editor-materia-nome')?.value.trim() || '';
    const textoAssuntos = bloco.querySelector('.editor-materia-assuntos')?.value || '';
    const assuntos = textoAssuntos
      .split(/\r?\n/)
      .map(linha => linha.trim())
      .filter(Boolean);

    if (!nome && !assuntos.length) {
      continue;
    }

    if (!nome) {
      return { erro: 'Informe o nome de todas as matérias que possuem assuntos.' };
    }

    if (nome.length > 200) {
      return { erro: 'O nome de cada matéria deve ter no máximo 200 caracteres.' };
    }

    if (assuntos.length > 100) {
      return { erro: `A matéria "${nome}" excede o limite de 100 assuntos.` };
    }

    if (assuntos.some(a => a.length > 200)) {
      return { erro: 'Cada assunto deve ter no máximo 200 caracteres.' };
    }

    materias.push({ nome, assuntos });
  }

  if (!materias.length) {
    return { erro: 'Adicione pelo menos uma matéria ao curso.' };
  }

  if (materias.length > 50) {
    return { erro: 'Um curso pode ter no máximo 50 matérias.' };
  }

  return { materias };
}

async function salvarEdicaoCatalogo(event) {
  event.preventDefault();
  limparAlerta('alerta-edit-cat');
  if (!catalogoEditandoId) return;

  const nome = document.getElementById('cat-edit-nome').value.trim();
  const categoria = document.getElementById('cat-edit-categoria').value.trim();
  const instituicao = document.getElementById('cat-edit-inst').value.trim();
  const origem = document.getElementById('cat-edit-origem').value;

  if (!nome) {
    mostrarAlerta('alerta-edit-cat', 'O nome do curso é obrigatório.');
    return;
  }

  if (!categoria) {
    mostrarAlerta('alerta-edit-cat', 'A categoria é obrigatória.');
    return;
  }

  const resultadoMaterias = lerMateriasDoEditor();
  if (resultadoMaterias.erro) {
    mostrarAlerta('alerta-edit-cat', resultadoMaterias.erro);
    return;
  }

  const botao = event.submitter || document.getElementById('btn-salvar-catalogo');
  await comCarregamento(botao, 'Salvando...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase
        .from('catalogo_cursos')
        .update({
          nome,
          categoria,
          instituicao_padrao: instituicao || null,
          origem,
          materias: resultadoMaterias.materias
        })
        .eq('id', catalogoEditandoId);

      if (error) throw error;

      fecharModal('modal-editar-catalogo');
      mostrarAlerta('alerta-admin', 'Curso do catálogo atualizado com sucesso.', 'sucesso');
      await Promise.all([
        carregarListaCatalogoAdmin({ pendentes: false }),
        carregarVisaoGeral()
      ]);
    } catch (err) {
      mostrarAlerta('alerta-edit-cat', traduzirErroSupabase(err, 'Erro ao atualizar curso do catálogo.'));
    }
  });
}

async function excluirCatalogoPublicado(id, botao) {
  const curso = catalogoPublicados.find(c => c.id === id);
  const nome = curso ? curso.nome : 'este curso';

  const confirmado = await confirmarAcao({
    titulo: 'Excluir do catálogo',
    mensagem: `Deseja excluir "${nome}" do catálogo publicado?`,
    descricao: 'Os alunos que já adicionaram este curso não perderão seus dados.',
    textoConfirmar: 'Excluir'
  });

  if (!confirmado) return;

  await comCarregamento(botao, 'Excluindo...', async () => {
    try {
      const { supabase } = contexto;
      const { error } = await supabase
        .from('catalogo_cursos')
        .delete()
        .eq('id', id);

      if (error) throw error;

      catalogoPublicados = catalogoPublicados.filter(c => c.id !== id);
      document.getElementById(`cat-${id}`)?.remove();
      atualizarListaCatalogoVazia('lista-catalogo-aprovados', 'Nenhum curso publicado no catálogo ainda.');

      mostrarAlerta('alerta-admin', `Curso "${nome}" excluído do catálogo.`, 'sucesso');
      await carregarVisaoGeral();
    } catch (err) {
      mostrarAlerta('alerta-admin', `Erro ao excluir curso: ${traduzirErroSupabase(err)}`);
    }
  });
}

function registrarEventos() {
  document.querySelectorAll('[data-secao]').forEach(card => {
    card.addEventListener('click', () => mostrarSecao(card.dataset.secao));
  });

  for (const [chave, cfg] of Object.entries(CONFIG_PAGINACAO)) {
    document.getElementById(cfg.btnAnteriorId)?.addEventListener('click', () => {
      const pagina = estadoPaginacao[chave].pagina;
      if (pagina > 1) carregarListaPaginada(chave, pagina - 1);
    });
    document.getElementById(cfg.btnProximoId)?.addEventListener('click', () => {
      const { pagina, totalPaginas } = estadoPaginacao[chave];
      if (pagina < totalPaginas) carregarListaPaginada(chave, pagina + 1);
    });
  }

  document.getElementById('tabela-body')?.addEventListener('click', event => {
    const btnVer = event.target.closest('[data-ver-aluno]');
    if (btnVer) {
      verAluno(btnVer.dataset.verAluno);
      return;
    }

    const btnRemover = event.target.closest('[data-remover-aluno]');
    if (btnRemover) {
      removerAluno(btnRemover.dataset.removerAluno);
    }
  });

  document.getElementById('btn-remover-aluno-detalhe')?.addEventListener('click', () => {
    if (alunoDetalhe) removerAluno(alunoDetalhe.id, alunoDetalhe.nome);
  });

  document.getElementById('btn-fechar-detalhe')?.addEventListener('click', fecharDetalhe);

  document.getElementById('lista-pendentes')?.addEventListener('click', event => {
    const btnAprovar = event.target.closest('[data-aprovar-curso]');
    if (btnAprovar) {
      aprovarCurso(btnAprovar.dataset.aprovarCurso, btnAprovar);
      return;
    }

    const btnRejeitar = event.target.closest('[data-rejeitar-curso]');
    if (btnRejeitar) {
      rejeitarCurso(btnRejeitar.dataset.rejeitarCurso, btnRejeitar);
    }
  });

  document.getElementById('lista-catalogo-aprovados')?.addEventListener('click', event => {
    const btnEditar = event.target.closest('[data-editar-catalogo]');
    if (btnEditar) {
      abrirEditarCatalogo(btnEditar.dataset.editarCatalogo);
      return;
    }

    const btnExcluir = event.target.closest('[data-excluir-catalogo]');
    if (btnExcluir) {
      excluirCatalogoPublicado(btnExcluir.dataset.excluirCatalogo, btnExcluir);
    }
  });

  document.getElementById('btn-cat-add-materia')?.addEventListener('click', () => {
    const container = document.getElementById('cat-editor-materias');
    const bloco = criarBlocoEditorMateria();
    container.appendChild(bloco);
    bloco.querySelector('.editor-materia-nome')?.focus();
  });

  document.getElementById('cat-editor-materias')?.addEventListener('click', event => {
    const btnRemover = event.target.closest('[data-remover-bloco-materia]');
    if (btnRemover) {
      btnRemover.closest('.editor-materia-bloco')?.remove();
    }
  });

  document.getElementById('form-editar-catalogo')?.addEventListener('submit', salvarEdicaoCatalogo);
}

iniciarAdmin();
