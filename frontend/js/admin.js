import {
  chamarApiAdmin,
  comCarregamento,
  configurarModais,
  confirmarAcao,
  logout,
  mostrarAlerta,
  obterSessaoEPerfil,
  tratarErro
} from './api.js';
import {
  badgePrioridade,
  badgeStatus,
  calcularProgresso,
  escaparHtml,
  formatarData
} from './utils.js';

const LIMITE_ALUNOS = 20;
const LIMITE_CURSOS = 20;
const LIMITE_CONCLUIDOS = 30;

let contexto = null;
let paginaAlunos = 1;
let totalPaginasAlunos = 1;
let paginaCursos = 1;
let totalPaginasCursos = 1;
let paginaConcluidos = 1;
let totalPaginasConcluidos = 1;
let alunoDetalheId = null;
let secaoAtiva = null;
let alunosPagina = [];

async function iniciarAdmin() {
  configurarModais();

  try {
    contexto = await obterSessaoEPerfil({
      exigirAdmin: true,
      caminhoLogin: '../index.html'
    });
    if (!contexto) return;

    document.getElementById('nome-admin').textContent = contexto.perfil.nome || 'Administrador';
    registrarEventos();
    await carregarDashboard();
  } catch (err) {
    mostrarAlerta('alerta-admin', tratarErro(err, 'Erro ao carregar painel administrativo.'));
  }
}

function mostrarSecao(id) {
  const botoes = ['alunos', 'cursos', 'concluidos', 'pendentes'];

  if (secaoAtiva === id) {
    document.getElementById(`secao-${id}`).hidden = true;
    const card = document.getElementById(`card-${id}`);
    card?.classList.remove('ativo');
    card?.setAttribute('aria-expanded', 'false');
    secaoAtiva = null;
    return;
  }

  for (const s of botoes) {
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

  if (id === 'alunos') carregarAlunos(1);
  if (id === 'cursos') carregarTodosCursos(1);
  if (id === 'concluidos') carregarConcluidos(1);
  if (id === 'pendentes') carregarPendentes();
}

async function carregarDashboard() {
  const { supabase } = contexto;

  try {
    const [alunosRes, cursosRes, concluidosRes, pendentesRes] = await Promise.all([
      supabase.from('perfis').select('id', { count: 'exact', head: true }).eq('role', 'aluno'),
      supabase.from('cursos').select('id', { count: 'exact', head: true }),
      supabase.from('assuntos').select('id', { count: 'exact', head: true }).eq('status', 'concluído'),
      supabase.from('catalogo_cursos').select('id', { count: 'exact', head: true }).eq('aprovado', false)
    ]);

    for (const res of [alunosRes, cursosRes, concluidosRes, pendentesRes]) {
      if (res.error) throw res.error;
    }

    document.getElementById('stat-alunos').textContent = alunosRes.count ?? 0;
    document.getElementById('stat-cursos').textContent = cursosRes.count ?? 0;
    document.getElementById('stat-concluidos').textContent = concluidosRes.count ?? 0;
    document.getElementById('stat-pendentes').textContent = pendentesRes.count ?? 0;
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao carregar visão geral: ${tratarErro(err)}`);
  }
}

async function carregarAlunos(pagina) {
  paginaAlunos = pagina;
  const corpo = document.getElementById('tabela-body');
  corpo.innerHTML = '<tr><td colspan="5" class="tabela-vazia"><div class="spinner"></div></td></tr>';

  try {
    const { supabase } = contexto;
    const inicio = (pagina - 1) * LIMITE_ALUNOS;
    const fim = inicio + LIMITE_ALUNOS - 1;

    const { data: dados, count, error } = await supabase
      .from('perfis')
      .select('id, nome, email, criado_em, cursos(id)', { count: 'exact' })
      .eq('role', 'aluno')
      .order('criado_em', { ascending: false })
      .range(inicio, fim);

    if (error) throw error;

    alunosPagina = dados || [];
    const total = count ?? 0;
    totalPaginasAlunos = Math.max(1, Math.ceil(total / LIMITE_ALUNOS));

    document.getElementById('pag-info').textContent =
      `Página ${pagina} de ${totalPaginasAlunos} · ${total} alunos`;
    document.getElementById('btn-anterior').disabled = pagina <= 1;
    document.getElementById('btn-proximo').disabled = pagina >= totalPaginasAlunos;

    if (!alunosPagina.length) {
      corpo.innerHTML = '<tr><td colspan="5" class="tabela-vazia">Nenhum aluno cadastrado.</td></tr>';
      return;
    }

    corpo.innerHTML = alunosPagina.map(a => {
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
    }).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao listar alunos: ${tratarErro(err)}`);
  }
}

async function verAluno(id) {
  const detalhe = document.getElementById('aluno-detalhe');
  detalhe.classList.add('visivel');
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

    alunoDetalheId = { id: aluno.id, nome: aluno.nome };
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
    mostrarAlerta('alerta-admin', `Erro ao carregar aluno: ${tratarErro(err)}`);
  }
}

function fecharDetalhe() {
  document.getElementById('aluno-detalhe').classList.remove('visivel');
  alunoDetalheId = null;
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
    await Promise.all([carregarAlunos(paginaAlunos), carregarDashboard()]);
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao remover aluno: ${tratarErro(err)}`);
  }
}

async function carregarTodosCursos(pagina) {
  paginaCursos = pagina;
  const corpo = document.getElementById('tabela-cursos');
  corpo.innerHTML = '<tr><td colspan="4" class="tabela-vazia"><div class="spinner"></div></td></tr>';

  try {
    const { supabase } = contexto;
    const inicio = (pagina - 1) * LIMITE_CURSOS;
    const fim = inicio + LIMITE_CURSOS - 1;

    const { data: cursos, count, error } = await supabase
      .from('cursos')
      .select('id, nome, status, aluno:perfis(nome, email), materias(assuntos(status))', { count: 'exact' })
      .order('criado_em', { ascending: false })
      .range(inicio, fim);

    if (error) throw error;

    const lista = cursos || [];
    const total = count ?? 0;
    totalPaginasCursos = Math.max(1, Math.ceil(total / LIMITE_CURSOS));

    document.getElementById('pag-cursos-info').textContent =
      `Página ${pagina} de ${totalPaginasCursos} · ${total} cursos`;
    document.getElementById('btn-cursos-anterior').disabled = pagina <= 1;
    document.getElementById('btn-cursos-proximo').disabled = pagina >= totalPaginasCursos;

    if (!lista.length) {
      corpo.innerHTML = '<tr><td colspan="4" class="tabela-vazia">Nenhum curso cadastrado.</td></tr>';
      return;
    }

    corpo.innerHTML = lista.map(c => {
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
    }).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao listar cursos: ${tratarErro(err)}`);
  }
}

async function carregarConcluidos(pagina) {
  paginaConcluidos = pagina;
  const corpo = document.getElementById('tabela-concluidos');
  corpo.innerHTML = '<tr><td colspan="5" class="tabela-vazia"><div class="spinner"></div></td></tr>';

  try {
    const { supabase } = contexto;
    const inicio = (pagina - 1) * LIMITE_CONCLUIDOS;
    const fim = inicio + LIMITE_CONCLUIDOS - 1;

    const { data: lista, count, error } = await supabase
      .from('assuntos')
      .select('id, titulo, prioridade, materia:materias(nome, curso:cursos(nome, aluno:perfis(nome, email)))', { count: 'exact' })
      .eq('status', 'concluído')
      .order('criado_em', { ascending: false })
      .range(inicio, fim);

    if (error) throw error;

    const itens = lista || [];
    const total = count ?? 0;
    totalPaginasConcluidos = Math.max(1, Math.ceil(total / LIMITE_CONCLUIDOS));

    document.getElementById('pag-concluidos-info').textContent =
      `Página ${pagina} de ${totalPaginasConcluidos} · ${total} assuntos`;
    document.getElementById('btn-concluidos-anterior').disabled = pagina <= 1;
    document.getElementById('btn-concluidos-proximo').disabled = pagina >= totalPaginasConcluidos;

    if (!itens.length) {
      corpo.innerHTML = '<tr><td colspan="5" class="tabela-vazia">Nenhum assunto concluído ainda.</td></tr>';
      return;
    }

    corpo.innerHTML = itens.map(a => `
      <tr>
        <td class="celula-destaque">${escaparHtml(a.titulo)}</td>
        <td class="celula-secundaria">${escaparHtml(a.materia?.nome || '—')}</td>
        <td class="celula-secundaria">${escaparHtml(a.materia?.curso?.nome || '—')}</td>
        <td>
          <div class="celula-destaque">${escaparHtml(a.materia?.curso?.aluno?.nome || '—')}</div>
          <div class="celula-sub">${escaparHtml(a.materia?.curso?.aluno?.email || '')}</div>
        </td>
        <td>${badgePrioridade(a.prioridade)}</td>
      </tr>`).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao listar assuntos: ${tratarErro(err)}`);
  }
}

function renderizarPendentesVazio(lista) {
  lista.innerHTML = '<div class="comunidade-vazio">Nenhum curso aguardando aprovação.</div>';
}

async function carregarPendentes() {
  const lista = document.getElementById('lista-pendentes');
  lista.innerHTML = '<div class="carregando"><div class="spinner"></div> Carregando...</div>';

  try {
    const { supabase } = contexto;
    const { data: pendentes, error } = await supabase
      .from('catalogo_cursos')
      .select('id, nome, categoria, instituicao_padrao, materias, criado_em')
      .eq('aprovado', false)
      .order('criado_em', { ascending: true });

    if (error) throw error;

    if (!pendentes?.length) {
      renderizarPendentesVazio(lista);
      return;
    }

    lista.innerHTML = pendentes.map(c => {
      const idSeguro = escaparHtml(c.id);
      const materiasTexto = (c.materias || [])
        .map(m => `${escaparHtml(m.nome)} (${(m.assuntos || []).length} assuntos)`)
        .join(' · ');

      return `
        <article class="pendente-card" id="pend-${idSeguro}">
          <div class="pendente-card__info">
            <div class="pendente-card__nome">${escaparHtml(c.nome)}</div>
            <div class="pendente-card__meta">
              ${escaparHtml(c.categoria)}${c.instituicao_padrao ? ` · ${escaparHtml(c.instituicao_padrao)}` : ''}
            </div>
            <div class="pendente-card__materias">
              Matérias: ${materiasTexto || 'Nenhuma matéria informada'}
            </div>
          </div>
          <div class="acoes-linha">
            <button type="button" class="btn btn-primario btn-sm" data-aprovar-curso="${idSeguro}">
              Aprovar
            </button>
            <button type="button" class="btn btn-perigo btn-sm" data-rejeitar-curso="${idSeguro}">
              Rejeitar
            </button>
          </div>
        </article>`;
    }).join('');
  } catch (err) {
    mostrarAlerta('alerta-admin', `Erro ao carregar pendentes: ${tratarErro(err)}`);
  }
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

      document.getElementById(`pend-${id}`)?.remove();
      const lista = document.getElementById('lista-pendentes');
      if (lista && !lista.querySelector('.pendente-card')) {
        renderizarPendentesVazio(lista);
      }

      mostrarAlerta('alerta-admin', 'Curso aprovado e publicado no catálogo!', 'sucesso');
      await carregarDashboard();
    } catch (err) {
      mostrarAlerta('alerta-admin', `Erro ao aprovar curso: ${tratarErro(err)}`);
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

      document.getElementById(`pend-${id}`)?.remove();
      const lista = document.getElementById('lista-pendentes');
      if (lista && !lista.querySelector('.pendente-card')) {
        renderizarPendentesVazio(lista);
      }

      mostrarAlerta('alerta-admin', 'Envio rejeitado e removido.', 'sucesso');
      await carregarDashboard();
    } catch (err) {
      mostrarAlerta('alerta-admin', `Erro ao rejeitar curso: ${tratarErro(err)}`);
    }
  });
}

function registrarEventos() {
  document.getElementById('btn-logout-admin')?.addEventListener('click', () => logout('../index.html'));

  document.querySelectorAll('[data-secao]').forEach(card => {
    card.addEventListener('click', () => mostrarSecao(card.dataset.secao));
  });

  document.getElementById('btn-anterior')?.addEventListener('click', () => {
    if (paginaAlunos > 1) carregarAlunos(paginaAlunos - 1);
  });
  document.getElementById('btn-proximo')?.addEventListener('click', () => {
    if (paginaAlunos < totalPaginasAlunos) carregarAlunos(paginaAlunos + 1);
  });

  document.getElementById('btn-cursos-anterior')?.addEventListener('click', () => {
    if (paginaCursos > 1) carregarTodosCursos(paginaCursos - 1);
  });
  document.getElementById('btn-cursos-proximo')?.addEventListener('click', () => {
    if (paginaCursos < totalPaginasCursos) carregarTodosCursos(paginaCursos + 1);
  });

  document.getElementById('btn-concluidos-anterior')?.addEventListener('click', () => {
    if (paginaConcluidos > 1) carregarConcluidos(paginaConcluidos - 1);
  });
  document.getElementById('btn-concluidos-proximo')?.addEventListener('click', () => {
    if (paginaConcluidos < totalPaginasConcluidos) carregarConcluidos(paginaConcluidos + 1);
  });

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
    if (alunoDetalheId) removerAluno(alunoDetalheId.id, alunoDetalheId.nome);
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
}

iniciarAdmin();
