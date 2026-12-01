const eAmbienteLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const BASE_URL = eAmbienteLocal
  ? 'http://localhost:3000'
  : 'https://hub-estudo-api.onrender.com';

function getToken() {
  return localStorage.getItem('hubToken');
}

function protegerRota() {
  if (!getToken()) { window.location.href = 'index.html'; return false; }
  return true;
}

function protegerRotaAdmin() {
  const token = getToken();
  const role  = localStorage.getItem('hubRole');
  if (!token || role !== 'admin') { window.location.href = '../index.html'; return false; }
  return true;
}

async function apiFetch(rota, metodo = 'GET', body = null) {
  const opcoes = {
    method:  metodo,
    headers: { 'Content-Type': 'application/json' }
  };

  const token = getToken();
  if (token) opcoes.headers['Authorization'] = `Bearer ${token}`;
  if (body)  opcoes.body = JSON.stringify(body);

  const resposta = await fetch(`${BASE_URL}${rota}`, opcoes);

  if (resposta.status === 401) {
    localStorage.removeItem('hubToken');
    localStorage.removeItem('hubNome');
    localStorage.removeItem('hubRole');
    const eAdmin = window.location.pathname.includes('/admin/');
    window.location.href = eAdmin ? '../index.html' : 'index.html';
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro || 'Erro desconhecido');
  return dados;
}

// ─── UI helpers ───────────────────────────────────────────
function mostrarAlerta(elementoId, mensagem, tipo = 'erro') {
  const el = document.getElementById(elementoId);
  if (!el) return;
  el.textContent = mensagem;
  el.className   = `alerta alerta-${tipo} visivel`;
  setTimeout(() => el.classList.remove('visivel'), 4000);
}

function abrirModal(id)  { document.getElementById(id).classList.add('ativo');    }
function fecharModal(id) { document.getElementById(id).classList.remove('ativo'); }

document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) e.target.classList.remove('ativo');
});

// ─── Cálculos ────────────────────────────────────────────
function calcularProgresso(curso) {
  const assuntos = curso.materias.flatMap(m => m.assuntos);
  if (!assuntos.length) return 0;
  return Math.round(assuntos.filter(a => a.status === 'concluído').length / assuntos.length * 100);
}

function escaparHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ─── Badges ──────────────────────────────────────────────
function badgeStatus(status) {
  const mapa = {
    'concluído':    'concluido',
    'concluída':    'concluido',
    'em andamento': 'andamento',
    'não iniciado': 'nao-iniciado',
    'não iniciada': 'nao-iniciado'
  };
  return `<span class="badge badge-${mapa[status] || 'nao-iniciado'}">${escaparHtml(status)}</span>`;
}

function badgePrioridade(p) {
  const mapa = {
    'alta':  'alta',
    'média': 'media',
    'baixa': 'baixa'
  };
  return `<span class="badge badge-${mapa[p] || 'media'}">${escaparHtml(p)}</span>`;
}

function dotStatus(status) {
  const mapa = {
    'concluído':    'concluido',
    'concluída':    'concluido',
    'em andamento': 'andamento',
    'não iniciado': 'nao-iniciado',
    'não iniciada': 'nao-iniciado'
  };
  return `<span class="status-dot status-dot--${mapa[status] || 'nao-iniciado'}"></span>`;
}

function formatarData(iso) {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
  }
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? String(iso) : data.toLocaleDateString('pt-BR');
}

function escapar(str) {
  return (str || '').replace(/'/g, "\\'");
}

// ─── Exportar progresso como texto ───────────────────────
function exportarProgresso(aluno) {
  const linhas = [];
  const data   = new Date().toLocaleDateString('pt-BR');

  linhas.push(`HUB DE ESTUDOS — Relatório de Progresso`);
  linhas.push(`Aluno: ${aluno.nome}`);
  linhas.push(`E-mail: ${aluno.email}`);
  linhas.push(`Gerado em: ${data}`);
  linhas.push('');

  for (const curso of aluno.cursos) {
    const pct = calcularProgresso(curso);
    linhas.push(`============================================================`);
    linhas.push(`CURSO: ${curso.nome}`);
    linhas.push(`Instituição: ${curso.instituicao || 'não informada'}`);
    if (curso.dataInicio) linhas.push(`Início: ${formatarData(curso.dataInicio)}`);
    if (curso.previsao)   linhas.push(`Previsão: ${formatarData(curso.previsao)}`);
    linhas.push(`Status: ${curso.status} | Progresso: ${pct}%`);
    linhas.push('');

    for (const mat of curso.materias) {
      linhas.push(`  [ ${mat.status === 'concluída' ? 'X' : mat.status === 'em andamento' ? '.' : ' '} ] ${mat.nome}`);
      for (const ass of mat.assuntos) {
        const icone = ass.status === 'concluído' ? 'X' : ass.status === 'em andamento' ? '.' : ' ';
        linhas.push(`      [${icone}] ${ass.titulo} (${ass.prioridade})`);
        if (ass.anotacao) linhas.push(`          > ${ass.anotacao}`);
      }
    }
    linhas.push('');
  }

  // Estatísticas finais
  const totalAssuntos  = aluno.cursos.flatMap(c => c.materias.flatMap(m => m.assuntos)).length;
  const assConc        = aluno.cursos.flatMap(c => c.materias.flatMap(m => m.assuntos)).filter(a => a.status === 'concluído').length;
  linhas.push(`============================================================`);
  linhas.push(`RESUMO GERAL`);
  linhas.push(`Total de cursos: ${aluno.cursos.length}`);
  linhas.push(`Total de assuntos: ${totalAssuntos}`);
  linhas.push(`Assuntos concluídos: ${assConc}`);
  linhas.push(`Progresso geral: ${totalAssuntos ? Math.round(assConc / totalAssuntos * 100) : 0}%`);

  // Download como .txt
  const blob = new Blob([linhas.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `hub-estudos-${aluno.nome.replace(/\s+/g, '-').toLowerCase()}-${data.replace(/\//g, '-')}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}