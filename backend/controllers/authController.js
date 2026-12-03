const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Aluno = require('../models/Aluno');

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/auth/register
async function register(req, res) {
  try {
    const { nome, email, senha } = req.body;

    if (typeof nome !== 'string' || typeof email !== 'string' || typeof senha !== 'string') {
      return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios' });
    }

    const nomeLimpo = nome.trim();
    const emailLimpo = email.trim().toLowerCase();

    if (!nomeLimpo || !emailLimpo || !senha) {
      return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios' });
    }

    if (nomeLimpo.length < 2) {
      return res.status(400).json({ erro: 'Nome deve ter pelo menos 2 caracteres' });
    }

    if (nomeLimpo.length > 100) {
      return res.status(400).json({ erro: 'Nome deve ter no máximo 100 caracteres' });
    }

    if (!REGEX_EMAIL.test(emailLimpo)) {
      return res.status(400).json({ erro: 'Formato de e-mail inválido' });
    }

    if (senha.length < 6) {
      return res.status(400).json({ erro: 'Senha deve ter pelo menos 6 caracteres' });
    }

    if (senha.length > 72) {
      return res.status(400).json({ erro: 'Senha muito longa' });
    }

    const jaExiste = await Aluno.buscarPorEmail(emailLimpo);
    if (jaExiste) {
      return res.status(400).json({ erro: 'Este e-mail já está cadastrado' });
    }

    const senhaHash = await bcrypt.hash(senha, 10);
    const aluno = await Aluno.criar({
      nome: nomeLimpo,
      email: emailLimpo,
      senha: senhaHash
    });

    return res.status(201).json({
      sucesso: true,
      dados: { mensagem: 'Cadastro realizado com sucesso', id: aluno.id }
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ erro: 'Este e-mail já está cadastrado' });
    }
    console.error('Erro no register:', err.message);
    return res.status(500).json({ erro: 'Erro interno ao cadastrar' });
  }
}

// POST /api/auth/login
async function login(req, res) {
  try {
    const { email, senha } = req.body;

    if (typeof email !== 'string' || typeof senha !== 'string' || !email.trim() || !senha) {
      return res.status(400).json({ erro: 'E-mail e senha são obrigatórios' });
    }

    const emailLimpo = email.trim().toLowerCase();
    if (!REGEX_EMAIL.test(emailLimpo)) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos' });
    }

    const aluno = await Aluno.buscarPorEmail(emailLimpo);
    if (!aluno) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos' });
    }

    const senhaCorreta = await bcrypt.compare(senha, aluno.senha);
    if (!senhaCorreta) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos' });
    }

    const token = jwt.sign(
      { id: aluno.id, role: aluno.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      sucesso: true,
      token,
      aluno: {
        id: aluno.id,
        nome: aluno.nome,
        email: aluno.email,
        role: aluno.role
      }
    });
  } catch (err) {
    console.error('Erro no login:', err.message);
    return res.status(500).json({ erro: 'Erro interno ao fazer login' });
  }
}

module.exports = { register, login };
