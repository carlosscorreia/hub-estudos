import { obterSupabase } from './api.js';
import { supabaseConfigurado } from './config.js';
import { comCarregamento, limparAlerta, mostrarAlerta } from './ui.js';
import { traduzirErroSupabase, validarEmail } from './utils.js';

const authTabs = document.getElementById('auth-tabs');
const formLogin = document.getElementById('form-login');
const formCadastro = document.getElementById('form-cadastro');
const formRecuperar = document.getElementById('form-recuperar');
const formNovaSenha = document.getElementById('form-nova-senha');
const tabLogin = document.getElementById('tab-login');
const tabCadastro = document.getElementById('tab-cadastro');

let emRecuperacaoSenha =
  window.location.hash.includes('type=recovery') ||
  new URLSearchParams(window.location.search).get('type') === 'recovery';

function limparAlertasAuth() {
  limparAlerta('alerta-login');
  limparAlerta('alerta-cadastro');
  limparAlerta('alerta-recuperar');
  limparAlerta('alerta-nova-senha');
}

function alternarModo(modo, { focarCampo = true } = {}) {
  const mostrarAbas = modo === 'login' || modo === 'cadastro';
  authTabs.hidden = !mostrarAbas;

  formLogin.hidden = modo !== 'login';
  formCadastro.hidden = modo !== 'cadastro';
  formRecuperar.hidden = modo !== 'recuperar';
  formNovaSenha.hidden = modo !== 'nova-senha';

  const ehCadastro = modo === 'cadastro';
  tabLogin.classList.toggle('ativo', !ehCadastro);
  tabCadastro.classList.toggle('ativo', ehCadastro);
  tabLogin.setAttribute('aria-selected', String(!ehCadastro));
  tabCadastro.setAttribute('aria-selected', String(ehCadastro));
  tabLogin.setAttribute('tabindex', ehCadastro ? '-1' : '0');
  tabCadastro.setAttribute('tabindex', ehCadastro ? '0' : '-1');

  limparAlertasAuth();

  if (!focarCampo) return;

  const alvoFoco = {
    login: 'login-email',
    cadastro: 'cad-nome',
    recuperar: 'rec-email',
    'nova-senha': 'nova-senha'
  }[modo];
  document.getElementById(alvoFoco)?.focus();
}

function validarSenha(senha) {
  if (senha.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (senha.length > 72) return 'A senha deve ter no máximo 72 caracteres.';
  return null;
}

async function obterDestinoPorPerfil(supabase, userId) {
  const { data: perfil, error } = await supabase
    .from('perfis')
    .select('role')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  if (!perfil) return null;
  return perfil.role === 'admin' ? 'admin/index.html' : 'dashboard.html';
}

function tratarErroRetornoUrl() {
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const searchParams = new URLSearchParams(window.location.search);
  const erro = hashParams.get('error') || searchParams.get('error');
  if (!erro) return;

  const codigo = hashParams.get('error_code') || searchParams.get('error_code') || '';
  const desc = hashParams.get('error_description') || searchParams.get('error_description') || '';
  const mensagem = traduzirErroSupabase(
    { message: `${codigo} ${desc}`.trim() },
    'Não foi possível validar o link de acesso. Solicite um novo.'
  );

  mostrarAlerta('alerta-login', mensagem);
  window.history.replaceState(null, '', window.location.pathname);
}

function registrarMonitoramentoAuth() {
  if (!supabaseConfigurado()) return;

  try {
    const supabase = obterSupabase();
    supabase.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') {
        emRecuperacaoSenha = true;
        alternarModo('nova-senha');
      }
    });
  } catch {
    // Mantém tela inicial sem interromper interação caso o cliente não inicialize
  }
}

async function redirecionarSeAutenticado() {
  if (!supabaseConfigurado()) return;

  if (emRecuperacaoSenha) {
    alternarModo('nova-senha');
    return;
  }

  try {
    const supabase = obterSupabase();
    const { data } = await supabase.auth.getSession();
    const sessao = data?.session;
    if (!sessao || emRecuperacaoSenha) return;

    const destino = await obterDestinoPorPerfil(supabase, sessao.user.id);
    if (!destino || emRecuperacaoSenha) return;
    window.location.href = destino;
  } catch {
    // Mantém na tela de login caso a sessão ainda não esteja disponível
  }
}

async function aoEntrar(event) {
  event.preventDefault();
  limparAlerta('alerta-login');

  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const senha = document.getElementById('login-senha').value;
  const botao = document.getElementById('btn-entrar');

  if (!email || !senha) {
    mostrarAlerta('alerta-login', 'Preencha e-mail e senha.');
    return;
  }

  if (!validarEmail(email)) {
    mostrarAlerta('alerta-login', 'Informe um e-mail válido.');
    return;
  }

  await comCarregamento(botao, 'Entrando...', async () => {
    try {
      const supabase = obterSupabase();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
      if (error) throw error;

      const destino = await obterDestinoPorPerfil(supabase, data.user.id);
      if (!destino) {
        throw new Error('Perfil não encontrado para esta conta.');
      }

      window.location.href = destino;
    } catch (err) {
      mostrarAlerta('alerta-login', traduzirErroSupabase(err, 'Não foi possível fazer login.'));
    }
  });
}

async function aoCadastrar(event) {
  event.preventDefault();
  limparAlerta('alerta-cadastro');

  const nome = document.getElementById('cad-nome').value.trim();
  const email = document.getElementById('cad-email').value.trim().toLowerCase();
  const senha = document.getElementById('cad-senha').value;
  const botao = document.getElementById('btn-cadastrar');

  if (!nome || !email || !senha) {
    mostrarAlerta('alerta-cadastro', 'Preencha todos os campos.');
    return;
  }

  if (nome.length < 2) {
    mostrarAlerta('alerta-cadastro', 'O nome deve ter pelo menos 2 caracteres.');
    return;
  }

  if (!validarEmail(email)) {
    mostrarAlerta('alerta-cadastro', 'Informe um e-mail válido.');
    return;
  }

  const erroSenha = validarSenha(senha);
  if (erroSenha) {
    mostrarAlerta('alerta-cadastro', erroSenha);
    return;
  }

  await comCarregamento(botao, 'Cadastrando...', async () => {
    try {
      const supabase = obterSupabase();
      const { data, error } = await supabase.auth.signUp({
        email,
        password: senha,
        options: {
          data: { nome }
        }
      });

      if (error) throw error;

      // Quando confirmação de e-mail está ativa e o e-mail já existe, o Supabase retorna identities vazio
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        mostrarAlerta('alerta-cadastro', 'Este e-mail já está cadastrado.');
        return;
      }

      if (data.session) {
        window.location.href = 'dashboard.html';
        return;
      }

      formCadastro.reset();
      alternarModo('login', { focarCampo: false });
      document.getElementById('login-email').value = email;
      document.getElementById('login-senha').focus();
      mostrarAlerta(
        'alerta-login',
        'Conta criada! Verifique seu e-mail para confirmar o acesso e entrar.',
        'sucesso'
      );
    } catch (err) {
      mostrarAlerta('alerta-cadastro', traduzirErroSupabase(err, 'Erro ao criar conta.'));
    }
  });
}

async function aoSolicitarRecuperacao(event) {
  event.preventDefault();
  limparAlerta('alerta-recuperar');

  const email = document.getElementById('rec-email').value.trim().toLowerCase();
  const botao = document.getElementById('btn-enviar-recuperacao');

  if (!email) {
    mostrarAlerta('alerta-recuperar', 'Informe seu e-mail.');
    return;
  }

  if (!validarEmail(email)) {
    mostrarAlerta('alerta-recuperar', 'Informe um e-mail válido.');
    return;
  }

  await comCarregamento(botao, 'Enviando...', async () => {
    try {
      const supabase = obterSupabase();
      const redirectTo = new URL('index.html', window.location.href).href;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;

      formRecuperar.reset();
      mostrarAlerta(
        'alerta-recuperar',
        'Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.',
        'sucesso'
      );
    } catch (err) {
      mostrarAlerta('alerta-recuperar', traduzirErroSupabase(err, 'Não foi possível enviar o link de recuperação.'));
    }
  });
}

async function aoSalvarNovaSenha(event) {
  event.preventDefault();
  limparAlerta('alerta-nova-senha');

  const novaSenha = document.getElementById('nova-senha').value;
  const confirmacao = document.getElementById('nova-senha-confirma').value;
  const botao = document.getElementById('btn-salvar-nova-senha');

  if (!novaSenha || !confirmacao) {
    mostrarAlerta('alerta-nova-senha', 'Preencha e confirme a nova senha.');
    return;
  }

  const erroSenha = validarSenha(novaSenha);
  if (erroSenha) {
    mostrarAlerta('alerta-nova-senha', erroSenha);
    return;
  }

  if (novaSenha !== confirmacao) {
    mostrarAlerta('alerta-nova-senha', 'As senhas informadas não coincidem.');
    return;
  }

  await comCarregamento(botao, 'Salvando...', async () => {
    try {
      const supabase = obterSupabase();
      const { error } = await supabase.auth.updateUser({ password: novaSenha });
      if (error) throw error;

      emRecuperacaoSenha = false;
      formNovaSenha.reset();
      await supabase.auth.signOut();

      if (window.location.hash || window.location.search) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      alternarModo('login', { focarCampo: false });
      mostrarAlerta('alerta-login', 'Senha redefinida com sucesso! Entre com sua nova senha.', 'sucesso');
      document.getElementById('login-email').focus();
    } catch (err) {
      mostrarAlerta('alerta-nova-senha', traduzirErroSupabase(err, 'Não foi possível atualizar a senha.'));
    }
  });
}

tabLogin.addEventListener('click', () => alternarModo('login', { focarCampo: false }));
tabCadastro.addEventListener('click', () => alternarModo('cadastro', { focarCampo: false }));

authTabs.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const proximoModo = document.activeElement === tabLogin ? 'cadastro' : 'login';
  alternarModo(proximoModo, { focarCampo: false });
  (proximoModo === 'cadastro' ? tabCadastro : tabLogin).focus();
});

document.getElementById('btn-esqueci-senha')?.addEventListener('click', () => {
  const emailAtual = document.getElementById('login-email').value.trim();
  alternarModo('recuperar');
  if (emailAtual) {
    document.getElementById('rec-email').value = emailAtual;
  }
});

document.getElementById('btn-voltar-login')?.addEventListener('click', () => {
  alternarModo('login');
});

formLogin.addEventListener('submit', aoEntrar);
formCadastro.addEventListener('submit', aoCadastrar);
formRecuperar.addEventListener('submit', aoSolicitarRecuperacao);
formNovaSenha.addEventListener('submit', aoSalvarNovaSenha);

tratarErroRetornoUrl();
registrarMonitoramentoAuth();
redirecionarSeAutenticado();
