const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_URL_HTTP = /^https?:\/\/.+/i;

export function escaparHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function calcularProgresso(curso) {
  const materias = Array.isArray(curso?.materias) ? curso.materias : [];
  const assuntos = materias.flatMap(m => (Array.isArray(m.assuntos) ? m.assuntos : []));
  if (!assuntos.length) return 0;
  const concluidos = assuntos.filter(a => a.status === 'concluído').length;
  return Math.round((concluidos / assuntos.length) * 100);
}

export function formatarData(iso) {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
  }
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? String(iso) : data.toLocaleDateString('pt-BR');
}

export function validarEmail(email) {
  return typeof email === 'string' && REGEX_EMAIL.test(email.trim());
}

export function validarUrlHttp(url) {
  if (!url) return true;
  return typeof url === 'string' && REGEX_URL_HTTP.test(url.trim());
}

export function validarMetaHoras(valor) {
  if (valor === '' || valor === null || valor === undefined) {
    return { valido: true, valor: null };
  }
  const horas = Number(valor);
  if (!Number.isInteger(horas) || horas < 1 || horas > 168) {
    return { valido: false, erro: 'A meta semanal deve ser um número inteiro entre 1 e 168.' };
  }
  return { valido: true, valor: horas };
}

export function validarNotaFinal(valor) {
  if (valor === '' || valor === null || valor === undefined) {
    return { valido: true, valor: null };
  }
  const nota = Number(valor);
  if (Number.isNaN(nota) || nota < 0 || nota > 10) {
    return { valido: false, erro: 'A nota final deve ficar entre 0 e 10.' };
  }
  return { valido: true, valor: Math.round(nota * 100) / 100 };
}

export function ordenarPorOrdemECriacao(itens) {
  return [...(itens || [])].sort((a, b) => {
    const diffOrdem = (a.ordem ?? 0) - (b.ordem ?? 0);
    if (diffOrdem !== 0) return diffOrdem;
    return String(a.criado_em || '').localeCompare(String(b.criado_em || ''));
  });
}

export function proximoStatusAssunto(statusAtual) {
  if (statusAtual === 'não iniciado') return 'em andamento';
  if (statusAtual === 'em andamento') return 'concluído';
  return 'não iniciado';
}

export function badgeStatus(status) {
  const mapa = {
    'concluído': 'concluido',
    'concluída': 'concluido',
    'em andamento': 'andamento',
    'não iniciado': 'nao-iniciado',
    'não iniciada': 'nao-iniciado'
  };
  return `<span class="badge badge-${mapa[status] || 'nao-iniciado'}">${escaparHtml(status)}</span>`;
}

export function badgePrioridade(prioridade) {
  const mapa = {
    alta: 'alta',
    'média': 'media',
    baixa: 'baixa'
  };
  return `<span class="badge badge-${mapa[prioridade] || 'media'}">${escaparHtml(prioridade)}</span>`;
}

export function dotStatus(status) {
  const mapa = {
    'concluído': 'concluido',
    'concluída': 'concluido',
    'em andamento': 'andamento',
    'não iniciado': 'nao-iniciado',
    'não iniciada': 'nao-iniciado'
  };
  return `<span class="status-dot status-dot--${mapa[status] || 'nao-iniciado'}" aria-hidden="true"></span>`;
}

export function gerarTextoRelatorio(perfil, cursos, dataGeracao = new Date().toLocaleDateString('pt-BR')) {
  const linhas = [
    'HUB DE ESTUDOS — Relatório de Progresso',
    `Aluno: ${perfil.nome}`,
    `E-mail: ${perfil.email}`,
    `Gerado em: ${dataGeracao}`
  ];

  if (perfil.meta_horas_semana) {
    linhas.push(`Meta semanal: ${perfil.meta_horas_semana}h`);
  }
  linhas.push('');

  for (const curso of cursos) {
    const pct = calcularProgresso(curso);
    const dataInicio = curso.data_inicio || curso.dataInicio;
    linhas.push('============================================================');
    linhas.push(`CURSO: ${curso.nome}`);
    linhas.push(`Instituição: ${curso.instituicao || 'não informada'}`);
    if (dataInicio) linhas.push(`Início: ${formatarData(dataInicio)}`);
    if (curso.previsao) linhas.push(`Previsão: ${formatarData(curso.previsao)}`);
    if (curso.nota_final !== null && curso.nota_final !== undefined) {
      linhas.push(`Nota final: ${curso.nota_final}`);
    }
    linhas.push(`Status: ${curso.status} | Progresso: ${pct}%`);
    linhas.push('');

    for (const mat of curso.materias || []) {
      const marcaMat = mat.status === 'concluída' ? 'X' : mat.status === 'em andamento' ? '.' : ' ';
      linhas.push(`  [${marcaMat}] ${mat.nome}`);
      for (const ass of mat.assuntos || []) {
        const marcaAss = ass.status === 'concluído' ? 'X' : ass.status === 'em andamento' ? '.' : ' ';
        linhas.push(`      [${marcaAss}] ${ass.titulo} (${ass.prioridade})`);
        if (ass.anotacao) linhas.push(`          > ${ass.anotacao}`);
      }
    }
    linhas.push('');
  }

  const todosAssuntos = cursos.flatMap(c => (c.materias || []).flatMap(m => m.assuntos || []));
  const concluidos = todosAssuntos.filter(a => a.status === 'concluído').length;
  const progressoGeral = todosAssuntos.length ? Math.round((concluidos / todosAssuntos.length) * 100) : 0;

  linhas.push('============================================================');
  linhas.push('RESUMO GERAL');
  linhas.push(`Total de cursos: ${cursos.length}`);
  linhas.push(`Total de assuntos: ${todosAssuntos.length}`);
  linhas.push(`Assuntos concluídos: ${concluidos}`);
  linhas.push(`Progresso geral: ${progressoGeral}%`);

  return linhas.join('\n');
}

export function traduzirErroSupabase(err, fallback = 'Ocorreu um erro inesperado.') {
  const msg = String(err?.message || '').toLowerCase();
  if (!msg) return fallback;
  if (msg.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (msg.includes('user already registered')) return 'Este e-mail já está cadastrado.';
  if (msg.includes('password should be at least')) return 'A senha deve ter pelo menos 6 caracteres.';
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão.';
  }
  return err.message || fallback;
}
