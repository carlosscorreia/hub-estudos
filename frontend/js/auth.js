import {
  comCarregamento,
  limparAlerta,
  mostrarAlerta,
  obterSupabase,
  tratarErro
} from './api.js';
import { supabaseConfigurado } from './config.js';
import { validarEmail } from './utils.js';

const formLogin = document.getElementById('form-login');
const formCadastro = document.getElementById('form-cadastro');
const tabLogin = document.getElementById('tab-login');
const tabCadastro = document.getElementById('tab-cadastro');

function alternarAba(aba) {
  const ehCadastro = aba === 'cadastro';
  formLogin.hidden = ehCadastro;
  formCadastro.hidden = !ehCadastro;

  tabLogin.classList.toggle('ativo', !ehCadastro);
  tabCadastro.classList.toggle('ativo', ehCadastro);
  tabLogin.setAttribute('aria-selected', String(!ehCadastro));
  tabCadastro.setAttribute('aria-selected', String(ehCadastro));

  limparAlerta('alerta-login');
  limparAlerta('alerta-cadastro');
}

async function redirecionarSeAutenticado() {
  if (!supabaseConfigurado()) return;

  try {
    const supabase = obterSupabase();
    const { data } = await supabase.auth.getSession();
    const sessao = data?.session;
    if (!sessao) return;

    const { data: perfil } = await supabase
      .from('perfis')
      .select('role')
      .eq('id', sessao.user.id)
      .maybeSingle();

    if (!perfil) return;
    window.location.href = perfil.role === 'admin' ? 'admin/index.html' : 'dashboard.html';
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

      const { data: perfil, error: perfilError } = await supabase
        .from('perfis')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();

      if (perfilError || !perfil) {
        throw new Error('Perfil não encontrado para esta conta.');
      }

      window.location.href = perfil.role === 'admin' ? 'admin/index.html' : 'dashboard.html';
    } catch (err) {
      mostrarAlerta('alerta-login', tratarErro(err, 'Não foi possível fazer login.'));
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

  if (senha.length < 6) {
    mostrarAlerta('alerta-cadastro', 'A senha precisa ter pelo menos 6 caracteres.');
    return;
  }

  if (senha.length > 72) {
    mostrarAlerta('alerta-cadastro', 'A senha deve ter no máximo 72 caracteres.');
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
      alternarAba('login');
      document.getElementById('login-email').value = email;
      mostrarAlerta(
        'alerta-login',
        'Conta criada! Verifique seu e-mail para confirmar o acesso e entrar.',
        'sucesso'
      );
    } catch (err) {
      mostrarAlerta('alerta-cadastro', tratarErro(err, 'Erro ao criar conta.'));
    }
  });
}

tabLogin.addEventListener('click', () => alternarAba('login'));
tabCadastro.addEventListener('click', () => alternarAba('cadastro'));
formLogin.addEventListener('submit', aoEntrar);
formCadastro.addEventListener('submit', aoCadastrar);

redirecionarSeAutenticado();
