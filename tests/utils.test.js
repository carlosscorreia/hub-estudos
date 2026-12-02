import test from 'node:test';
import assert from 'node:assert/strict';
import {
  badgeStatus,
  calcularProgresso,
  dataLocalHojeIso,
  dotStatus,
  escaparHtml,
  formatarData,
  gerarTextoRelatorio,
  ordenarPorOrdemECriacao,
  proximoStatusAssunto,
  sanitizarNomeArquivo,
  traduzirErroSupabase,
  validarEmail,
  validarMetaHoras,
  validarNotaFinal,
  validarUrlHttp,
  validarUuid
} from '../frontend/js/utils.js';

test('escaparHtml neutraliza caracteres especiais', () => {
  assert.equal(
    escaparHtml('<script>alert("xss" & \'teste\')</script>'),
    '&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;teste&#39;)&lt;/script&gt;'
  );
  assert.equal(escaparHtml(null), '');
});

test('calcularProgresso retorna percentual arredondado ou zero sem assuntos', () => {
  assert.equal(calcularProgresso({ materias: [] }), 0);
  assert.equal(
    calcularProgresso({
      materias: [
        { assuntos: [{ status: 'concluído' }, { status: 'em andamento' }] },
        { assuntos: [{ status: 'concluído' }] }
      ]
    }),
    67
  );
});

test('formatarData e dataLocalHojeIso formatam datas corretamente', () => {
  assert.equal(formatarData(''), '—');
  assert.equal(formatarData('2026-04-09'), '09/04/2026');
  assert.equal(dataLocalHojeIso(new Date(2026, 11, 2, 23, 30, 0)), '2026-12-02');
});

test('validações de e-mail, UUID, URL, meta semanal, nota final e nome de arquivo', () => {
  assert.equal(validarEmail('aluno@exemplo.com'), true);
  assert.equal(validarEmail('invalido'), false);

  assert.equal(validarUuid('11111111-1111-1111-1111-111111111111'), true);
  assert.equal(validarUuid('nao-e-uuid'), false);

  assert.equal(validarUrlHttp(''), true);
  assert.equal(validarUrlHttp('https://linkedin.com/in/teste'), true);
  assert.equal(validarUrlHttp('javascript:alert(1)'), false);

  assert.deepEqual(validarMetaHoras(''), { valido: true, valor: null });
  assert.deepEqual(validarMetaHoras('12'), { valido: true, valor: 12 });
  assert.equal(validarMetaHoras('0').valido, false);
  assert.equal(validarMetaHoras('169').valido, false);
  assert.equal(validarMetaHoras('10.5').valido, false);

  assert.deepEqual(validarNotaFinal(''), { valido: true, valor: null });
  assert.deepEqual(validarNotaFinal('8.75'), { valido: true, valor: 8.75 });
  assert.equal(validarNotaFinal('10.5').valido, false);
  assert.equal(validarNotaFinal('-1').valido, false);

  assert.equal(sanitizarNomeArquivo('João / Silva: Teste!'), 'joao-silva-teste');
  assert.equal(sanitizarNomeArquivo('   '), 'aluno');
});

test('ordenarPorOrdemECriacao, proximoStatusAssunto e helpers visuais de status', () => {
  const ordenados = ordenarPorOrdemECriacao([
    { id: 'b', ordem: 2, criado_em: '2026-01-01' },
    { id: 'a', ordem: 1, criado_em: '2026-01-02' },
    { id: 'c', ordem: 1, criado_em: '2026-01-01' }
  ]);
  assert.deepEqual(ordenados.map(i => i.id), ['c', 'a', 'b']);

  assert.equal(proximoStatusAssunto('não iniciado'), 'em andamento');
  assert.equal(proximoStatusAssunto('em andamento'), 'concluído');
  assert.equal(proximoStatusAssunto('concluído'), 'não iniciado');

  assert.match(badgeStatus('concluída'), /badge-concluido/);
  assert.match(dotStatus('não iniciada'), /status-dot--nao-iniciado/);
});

test('gerarTextoRelatorio monta resumo completo do progresso', () => {
  const texto = gerarTextoRelatorio(
    { nome: 'Ana', email: 'ana@exemplo.com', meta_horas_semana: 8 },
    [
      {
        nome: 'Desenvolvimento Web',
        instituicao: 'SENAI',
        data_inicio: '2026-02-01',
        status: 'em andamento',
        nota_final: 9.5,
        materias: [
          {
            nome: 'HTML',
            status: 'concluída',
            assuntos: [
              { titulo: 'Semântica', status: 'concluído', prioridade: 'alta', anotacao: 'Revisado' }
            ]
          }
        ]
      }
    ],
    '01/12/2026'
  );

  assert.match(texto, /Aluno: Ana/);
  assert.match(texto, /Meta semanal: 8h/);
  assert.match(texto, /CURSO: Desenvolvimento Web/);
  assert.match(texto, /Nota final: 9\.5/);
  assert.match(texto, /Progresso geral: 100%/);
});

test('traduzirErroSupabase converte erros Auth e códigos Postgres/PostgREST para PT-BR', () => {
  assert.equal(traduzirErroSupabase({ message: 'Invalid login credentials' }), 'E-mail ou senha incorretos.');
  assert.equal(traduzirErroSupabase({ message: 'User already registered' }), 'Este e-mail já está cadastrado.');
  assert.equal(traduzirErroSupabase({ message: 'New password should be different from the old password.' }), 'A nova senha deve ser diferente da senha atual.');
  assert.equal(traduzirErroSupabase({ message: 'Email link is invalid or has expired otp' }), 'O link de verificação é inválido ou expirou. Solicite um novo.');
  assert.equal(traduzirErroSupabase({ code: '22P02' }), 'Identificador ou valor informado em formato inválido.');
  assert.equal(traduzirErroSupabase({ code: '42501' }), 'Você não tem permissão para realizar esta operação.');
  assert.equal(traduzirErroSupabase({ code: 'P0002' }), 'Curso do catálogo não encontrado ou indisponível.');
  assert.equal(
    traduzirErroSupabase(new TypeError('Failed to fetch')),
    'Não foi possível conectar ao servidor. Verifique sua conexão.'
  );
  assert.equal(
    traduzirErroSupabase(new TypeError('Cannot read properties of null'), 'Falha interna.'),
    'Falha interna.'
  );
  assert.equal(
    traduzirErroSupabase({ message: 'new row violates row-level security policy' }, 'Erro ao salvar.'),
    'Erro ao salvar.'
  );
});
