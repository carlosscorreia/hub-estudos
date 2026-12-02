const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_URL_HTTP = /^https?:\/\/.+/i;
const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAPA_CLASSE_STATUS = {
  'concluído': 'concluido',
  'concluída': 'concluido',
  'em andamento': 'andamento',
  'não iniciado': 'nao-iniciado',
  'não iniciada': 'nao-iniciado'
};

const MAPA_CLASSE_PRIORIDADE = {
  alta: 'alta',
  'média': 'media',
  baixa: 'baixa'
};

const MAPA_ERROS_CODIGO = {
  '22P02': 'Identificador ou valor informado em formato inválido.',
  '23505': 'Já existe um registro com esses dados.',
  '23514': 'Os dados informados não atendem às regras de validação.',
  '42501': 'Você não tem permissão para realizar esta operação.',
  PGRST116: 'Registro não encontrado.',
  P0002: 'Curso do catálogo não encontrado ou indisponível.'
};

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

export function dataLocalHojeIso(data = new Date()) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function validarUuid(id) {
  return typeof id === 'string' && REGEX_UUID.test(id.trim());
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

export function sanitizarNomeArquivo(texto, fallback = 'aluno') {
  const limpo = String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return limpo || fallback;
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
  const sufixo = MAPA_CLASSE_STATUS[status] || 'nao-iniciado';
  return `<span class="badge badge-${sufixo}">${escaparHtml(status)}</span>`;
}

export function badgePrioridade(prioridade) {
  return `<span class="badge badge-${MAPA_CLASSE_PRIORIDADE[prioridade] || 'media'}">${escaparHtml(prioridade)}</span>`;
}

export function dotStatus(status) {
  const sufixo = MAPA_CLASSE_STATUS[status] || 'nao-iniciado';
  return `<span class="status-dot status-dot--${sufixo}" aria-hidden="true"></span>`;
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
    linhas.push('============================================================');
    linhas.push(`CURSO: ${curso.nome}`);
    linhas.push(`Instituição: ${curso.instituicao || 'não informada'}`);
    if (curso.data_inicio) linhas.push(`Início: ${formatarData(curso.data_inicio)}`);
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
  const codigo = String(err?.code || '');
  if (MAPA_ERROS_CODIGO[codigo]) return MAPA_ERROS_CODIGO[codigo];

  const msgOriginal = String(err?.message || '').trim();
  const msg = msgOriginal.toLowerCase();
  if (!msg) return fallback;

  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão.';
  }
  if (['TypeError', 'ReferenceError', 'SyntaxError'].includes(err?.name)) {
    return fallback;
  }
  if (msg.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (msg.includes('user already registered')) return 'Este e-mail já está cadastrado.';
  if (msg.includes('password should be at least')) return 'A senha deve ter pelo menos 6 caracteres.';
  if (msg.includes('different from the old password') || msg.includes('same_password')) {
    return 'A nova senha deve ser diferente da senha atual.';
  }
  if (msg.includes('auth session missing') || msg.includes('session_not_found')) {
    return 'Sessão de recuperação inválida ou expirada. Solicite um novo link.';
  }
  if ((msg.includes('token') || msg.includes('otp')) && (msg.includes('expired') || msg.includes('invalid'))) {
    return 'O link de verificação é inválido ou expirou. Solicite um novo.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  if (/violates|invalid input syntax|permission denied|jwt|pgrst/i.test(msg)) {
    return fallback;
  }

  return msgOriginal || fallback;
}
