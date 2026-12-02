import { obterSessaoEPerfil } from './api.js';
import { atualizarNomeHeader, renderizarHeader } from './header.js';
import {
  abrirModal,
  comCarregamento,
  configurarModais,
  confirmarAcao,
  exportarProgresso,
  fecharModal,
  limparAlerta,
  mostrarAlerta,
  renderizarEstadoErro
} from './ui.js';
import {
  badgeStatus,
  calcularProgresso,
  dataLocalHojeIso,
  escaparHtml,
  formatarData,
  traduzirErroSupabase,
  validarMetaHoras,
  validarUrlHttp
} from './utils.js';

const ORDEM_STATUS = { 'em andamento': 0, 'não iniciado': 1, 'concluído': 2 };

let contexto = null;
let cursosAluno = [];
let ordenacaoAtual = 'nome';
let termoBusca = '';

async function iniciarDashboard() {
  configurarModais();
  renderizarHeader({ paginaAtiva: 'dashboard' });

  try {
    contexto = await obterSessaoEPerfil();
    if (!contexto) return;

    atualizarNomeHeader(contexto.perfil.nome);
    registrarEventos();
    await carregarDadosDashboard({ atualizarPerfil: false });
  } catch (err) {
    const msg = traduzirErroSupabase(err, 'Não foi possível carregar seus dados.');
    mostrarAlerta('alerta-dash', msg);
    renderizarEstadoErro(document.getElementById('lista-cursos'), msg, {
      aoTentar: () => window.location.reload()
    });
  }
}

async function carregarDadosDashboard({ atualizarPerfil = false } = {}) {
  const { supabase, perfil } = contexto;

  try {
    const consultaCursos = supabase
      .from('cursos')
      .select('id, nome, instituicao, data_inicio, previsao, status, origem, nota_final, certificado_url, criado_em, materias(id, nome, status, assuntos(id, titulo, status, prioridade, anotacao))')
      .eq('aluno_id', perfil.id)
      .order('criado_em', { ascending: false });

    if (atualizarPerfil) {
      const [{ data: perfilAtualizado, error: perfilError }, { data: cursos, error: cursosError }] =
        await Promise.all([
          supabase
            .from('perfis')
            .select('id, nome, email, role, linkedin, meta_horas_semana, bio, criado_em')
            .eq('id', perfil.id)
            .single(),
          consultaCursos
        ]);

      if (perfilError) throw perfilError;
      if (cursosError) throw cursosError;
      contexto.perfil = perfilAtualizado;
      cursosAluno = cursos || [];
    } else {
      const { data: cursos, error: cursosError } = await consultaCursos;
      if (cursosError) throw cursosError;
      cursosAluno = cursos || [];
    }

    renderizarBoasVindas();
    renderizarEstatisticas();
    aplicarFiltroEOrdem();
    preencherFormPerfil();
  } catch (err) {
    const msg = `Erro ao carregar dados: ${traduzirErroSupabase(err)}`;
    mostrarAlerta('alerta-dash', msg);
    renderizarEstadoErro(document.getElementById('lista-cursos'), msg, {
      aoTentar: () => carregarDadosDashboard({ atualizarPerfil: true })
    });
  }
}

function renderizarBoasVindas() {
  const { perfil } = contexto;
  const total = cursosAluno.length;

  document.getElementById('nome-aluno').textContent = `Olá, ${perfil.nome}!`;

  let subtitulo = total === 0
    ? 'Você ainda não tem cursos. Adicione um para começar.'
    : `Você tem ${total} curso${total > 1 ? 's' : ''} cadastrado${total > 1 ? 's' : ''}.`;

  if (perfil.meta_horas_semana) {
    subtitulo += ` Meta semanal: ${perfil.meta_horas_semana}h.`;
  }

  document.getElementById('subtitulo-bv').textContent = subtitulo;

  const resumoEl = document.getElementById('perfil-resumo');
  const itensResumo = [];
  if (perfil.bio) {
    itensResumo.push(`<span>${escaparHtml(perfil.bio)}</span>`);
  }
  if (perfil.linkedin && validarUrlHttp(perfil.linkedin)) {
    itensResumo.push(
      `<a href="${escaparHtml(perfil.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>`
    );
  }

  resumoEl.innerHTML = itensResumo.join('');
  resumoEl.hidden = itensResumo.length === 0;
}

function renderizarEstatisticas() {
  const statsSection = document.getElementById('cards-stats');
  if (!cursosAluno.length) {
    statsSection.hidden = true;
    return;
  }

  statsSection.hidden = false;
  let emAndamento = 0;
  let concluidosCurso = 0;
  let totalAssuntos = 0;
  let assuntosConcluidos = 0;

  for (const curso of cursosAluno) {
    if (curso.status === 'em andamento') emAndamento++;
    if (curso.status === 'concluído') concluidosCurso++;

    for (const materia of curso.materias || []) {
      for (const assunto of materia.assuntos || []) {
        totalAssuntos++;
        if (assunto.status === 'concluído') assuntosConcluidos++;
      }
    }
  }

  const pctGeral = totalAssuntos ? Math.round((assuntosConcluidos / totalAssuntos) * 100) : 0;
  document.getElementById('stat-em-andamento').textContent = emAndamento;
  document.getElementById('stat-concluidos-curso').textContent = concluidosCurso;
  document.getElementById('stat-ass-concluidos').textContent = assuntosConcluidos;
  document.getElementById('stat-progresso-geral').textContent = `${pctGeral}%`;
}

function aplicarFiltroEOrdem() {
  let filtrados = [...cursosAluno];

  if (termoBusca) {
    filtrados = filtrados.filter(c =>
      c.nome.toLowerCase().includes(termoBusca) ||
      (c.instituicao || '').toLowerCase().includes(termoBusca)
    );
  }

  if (ordenacaoAtual === 'progresso') {
    filtrados.sort((a, b) => calcularProgresso(b) - calcularProgresso(a));
  } else if (ordenacaoAtual === 'status') {
    filtrados.sort((a, b) => (ORDEM_STATUS[a.status] ?? 9) - (ORDEM_STATUS[b.status] ?? 9));
  } else {
    filtrados.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  renderizarCursos(filtrados);
}

function renderizarCursos(cursos) {
  const lista = document.getElementById('lista-cursos');

  if (cursosAluno.length === 0) {
    lista.innerHTML = `
      <div class="estado-vazio">
        <p>Você ainda não adicionou nenhum curso.</p>
        <button type="button" class="btn btn-primario" data-abrir-novo-curso>
          + Adicionar curso
        </button>
      </div>`;
    return;
  }

  if (cursos.length === 0 && termoBusca) {
    lista.innerHTML = `
      <div class="estado-vazio">
        <p>Nenhum curso encontrado para "<strong>${escaparHtml(termoBusca)}</strong>".</p>
      </div>`;
    return;
  }

  lista.innerHTML = cursos.map(curso => {
    const pct = calcularProgresso(curso);
    const idSeguro = escaparHtml(curso.id);
    const detalhes = [
      escaparHtml(curso.instituicao || 'Instituição não informada'),
      curso.data_inicio ? `Início: ${escaparHtml(formatarData(curso.data_inicio))}` : '',
      curso.previsao ? `Término: ${escaparHtml(formatarData(curso.previsao))}` : ''
    ].filter(Boolean).join(' &middot; ');

    return `
      <article class="curso-card">
        <div class="curso-card__header">
          <a href="curso.html?cursoId=${idSeguro}" class="curso-card__nome">${escaparHtml(curso.nome)}</a>
          ${badgeStatus(curso.status)}
        </div>
        <p class="curso-card__inst">${detalhes}</p>
        <div class="progresso">
          <div class="progresso__info">
            <span>Progresso</span>
            <span>${pct}%</span>
          </div>
          <div class="progresso__barra" role="progressbar" aria-label="Progresso de ${escaparHtml(curso.nome)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="progresso__fill" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="curso-card__footer">
          <a href="curso.html?cursoId=${idSeguro}" class="btn btn-primario btn-sm">Abrir</a>
          <button type="button" class="btn btn-secundario btn-sm" data-remover-curso="${idSeguro}">
            Remover
          </button>
        </div>
      </article>`;
  }).join('');
}

function preencherFormPerfil() {
  const { perfil } = contexto;
  document.getElementById('perf-linkedin').value = perfil.linkedin || '';
  document.getElementById('perf-horas').value = perfil.meta_horas_semana || '';
  document.getElementById('perf-bio').value = perfil.bio || '';
}

function abrirModalNovoCurso() {
  limparAlerta('alerta-novo-curso');
  document.getElementById('form-novo-curso')?.reset();
  abrirModal('modal-curso-personalizado');
}

async function salvarPerfil(event) {
  event.preventDefault();
  limparAlerta('alerta-perfil');

  const linkedin = document.getElementById('perf-linkedin').value.trim();
  const horasValor = document.getElementById('perf-horas').value.trim();
  const bio = document.getElementById('perf-bio').value.trim();

  if (!validarUrlHttp(linkedin)) {
    mostrarAlerta('alerta-perfil', 'Informe uma URL válida para o LinkedIn (começando com http:// ou https://).');
    return;
  }

  const validacaoHoras = validarMetaHoras(horasValor);
  if (!validacaoHoras.valido) {
    mostrarAlerta('alerta-perfil', validacaoHoras.erro);
    return;
  }

  const botao = event.submitter || document.getElementById('btn-salvar-perfil');
  await comCarregamento(botao, 'Salvando...', async () => {
    try {
      const { supabase, perfil } = contexto;
      const { error } = await supabase
        .from('perfis')
        .update({
          linkedin: linkedin || null,
          meta_horas_semana: validacaoHoras.valor,
          bio: bio || null
        })
        .eq('id', perfil.id);

      if (error) throw error;

      fecharModal('modal-perfil');
      mostrarAlerta('alerta-dash', 'Perfil atualizado com sucesso.', 'sucesso');
      await carregarDadosDashboard({ atualizarPerfil: true });
    } catch (err) {
      mostrarAlerta('alerta-perfil', traduzirErroSupabase(err, 'Erro ao atualizar perfil.'));
    }
  });
}

async function criarCursoPersonalizado(event) {
  event.preventDefault();
  limparAlerta('alerta-novo-curso');

  const nome = document.getElementById('nc-nome').value.trim();
  const instituicao = document.getElementById('nc-inst').value.trim();
  const dataInicio = document.getElementById('nc-inicio').value;
  const previsao = document.getElementById('nc-prev').value;

  if (!nome) {
    mostrarAlerta('alerta-novo-curso', 'O nome do curso é obrigatório.');
    return;
  }

  if (dataInicio && previsao && previsao < dataInicio) {
    mostrarAlerta('alerta-novo-curso', 'A previsão de conclusão não pode ser anterior ao início.');
    return;
  }

  const botao = event.submitter || document.getElementById('btn-criar-curso');
  await comCarregamento(botao, 'Criando...', async () => {
    try {
      const { supabase, perfil } = contexto;
      const { error } = await supabase.from('cursos').insert({
        aluno_id: perfil.id,
        nome,
        instituicao: instituicao || null,
        data_inicio: dataInicio || dataLocalHojeIso(),
        previsao: previsao || null,
        origem: 'personalizado',
        status: 'não iniciado'
      });

      if (error) throw error;

      event.target.reset();
      fecharModal('modal-curso-personalizado');
      mostrarAlerta('alerta-dash', 'Curso criado com sucesso.', 'sucesso');
      await carregarDadosDashboard();
    } catch (err) {
      mostrarAlerta('alerta-novo-curso', traduzirErroSupabase(err, 'Erro ao criar curso.'));
    }
  });
}

async function removerCurso(cursoId) {
  const curso = cursosAluno.find(c => c.id === cursoId);
  const nome = curso ? curso.nome : 'este curso';

  const confirmado = await confirmarAcao({
    titulo: 'Remover curso',
    mensagem: `Deseja remover o curso "${nome}"?`,
    descricao: 'Todas as matérias, assuntos e anotações deste curso serão excluídos.',
    textoConfirmar: 'Remover'
  });

  if (!confirmado) return;

  try {
    const { supabase } = contexto;
    const { error } = await supabase.from('cursos').delete().eq('id', cursoId);
    if (error) throw error;

    mostrarAlerta('alerta-dash', `Curso "${nome}" removido.`, 'sucesso');
    await carregarDadosDashboard();
  } catch (err) {
    mostrarAlerta('alerta-dash', traduzirErroSupabase(err, 'Erro ao remover curso.'));
  }
}

function registrarEventos() {
  document.getElementById('btn-editar-perfil')?.addEventListener('click', () => {
    limparAlerta('alerta-perfil');
    preencherFormPerfil();
    abrirModal('modal-perfil');
  });

  document.getElementById('btn-novo-curso')?.addEventListener('click', abrirModalNovoCurso);

  document.getElementById('btn-exportar')?.addEventListener('click', () => {
    exportarProgresso(contexto.perfil, cursosAluno);
  });

  document.getElementById('input-busca-cursos')?.addEventListener('input', event => {
    termoBusca = event.target.value.toLowerCase().trim();
    aplicarFiltroEOrdem();
  });

  document.querySelectorAll('.btn-ordem').forEach(btn => {
    btn.addEventListener('click', () => {
      ordenacaoAtual = btn.dataset.ordem;
      document.querySelectorAll('.btn-ordem').forEach(b => b.classList.remove('ativo'));
      btn.classList.add('ativo');
      aplicarFiltroEOrdem();
    });
  });

  document.getElementById('lista-cursos')?.addEventListener('click', event => {
    const btnRemover = event.target.closest('[data-remover-curso]');
    if (btnRemover) {
      removerCurso(btnRemover.dataset.removerCurso);
      return;
    }

    if (event.target.closest('[data-abrir-novo-curso]')) {
      abrirModalNovoCurso();
    }
  });

  document.getElementById('form-perfil')?.addEventListener('submit', salvarPerfil);
  document.getElementById('form-novo-curso')?.addEventListener('submit', criarCursoPersonalizado);
}

iniciarDashboard();
