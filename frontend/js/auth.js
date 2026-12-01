const container   = document.getElementById('container');
const btnRegister = document.getElementById('btn-register');
const btnLogin    = document.getElementById('btn-login');

// Redireciona se já estiver logado
(function () {
  const token = localStorage.getItem('hubToken');
  const role  = localStorage.getItem('hubRole');
  if (token) {
    window.location.href = role === 'admin' ? 'admin/index.html' : 'dashboard.html';
  }
})();

// Alternância de painel
btnRegister.onclick = () => container.classList.add('active');
btnLogin.onclick    = () => container.classList.remove('active');

// Enter dentro de um formulário dispara apenas a ação daquele formulário
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.closest('.sign-up')) fazerCadastro();
  else if (e.target.closest('.sign-in')) fazerLogin();
});

// ─── Alerta inline ────────────────────────────────────────
function exibirAlerta(id, msg, tipo = 'erro') {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.className   = `form-alerta form-alerta--${tipo} visivel`;
  if (tipo === 'sucesso') setTimeout(() => el.classList.remove('visivel'), 3000);
}

// ─── Login ────────────────────────────────────────────────
async function fazerLogin() {
  const email = document.getElementById('login-email').value.trim();
  const senha = document.getElementById('login-senha').value;
  const btn   = document.querySelector('.sign-in .btn-form');

  if (!email || !senha) {
    exibirAlerta('alerta-login', 'Preencha e-mail e senha.');
    return;
  }

  btn.disabled    = true;
  btn.textContent = 'Entrando...';

  try {
    const dados = await apiFetch('/api/auth/login', 'POST', { email, senha });

    localStorage.setItem('hubToken', dados.token);
    localStorage.setItem('hubNome',  dados.aluno.nome);
    localStorage.setItem('hubRole',  dados.aluno.role);

    window.location.href = dados.aluno.role === 'admin'
      ? 'admin/index.html'
      : 'dashboard.html';
  } catch (err) {
    exibirAlerta('alerta-login', err.message);
    btn.disabled    = false;
    btn.textContent = 'Entrar';
  }
}

// ─── Cadastro ─────────────────────────────────────────────
async function fazerCadastro() {
  const nome  = document.getElementById('cad-nome').value.trim();
  const email = document.getElementById('cad-email').value.trim();
  const senha = document.getElementById('cad-senha').value;
  const btn   = document.querySelector('.sign-up .btn-form');

  if (!nome || !email || !senha) {
    exibirAlerta('alerta-cadastro', 'Preencha todos os campos.');
    return;
  }

  if (nome.length < 2) {
    exibirAlerta('alerta-cadastro', 'O nome deve ter pelo menos 2 caracteres.');
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    exibirAlerta('alerta-cadastro', 'Informe um e-mail válido.');
    return;
  }

  if (senha.length < 6) {
    exibirAlerta('alerta-cadastro', 'A senha precisa ter pelo menos 6 caracteres.');
    return;
  }

  btn.disabled    = true;
  btn.textContent = 'Cadastrando...';

  try {
    await apiFetch('/api/auth/register', 'POST', { nome, email, senha });
    exibirAlerta('alerta-cadastro', 'Conta criada! Faça login.', 'sucesso');

    setTimeout(() => {
      container.classList.remove('active');
      document.getElementById('login-email').value = email;
    }, 1500);
  } catch (err) {
    exibirAlerta('alerta-cadastro', err.message);
  } finally {
    btn.disabled    = false;
    btn.textContent = 'Cadastrar';
  }
}