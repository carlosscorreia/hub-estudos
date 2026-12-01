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

    const nomeLimpo  = nome.trim();
    const emailLimpo = email.trim().toLowerCase();

    if (!nomeLimpo || !emailLimpo || !senha) {
      return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios' });
    }

    if (nomeLimpo.length < 2) {
      return res.status(400).json({ erro: 'Nome deve ter pelo menos 2 caracteres' });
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

    const jaExiste = await Aluno.findOne({ email: emailLimpo });
    if (jaExiste) {
      return res.status(400).json({ erro: 'Este e-mail já está cadastrado' });
    }

    const senhaHash = await bcrypt.hash(senha, 10);
    const aluno = await Aluno.create({
      nome: nomeLimpo,
      email: emailLimpo,
      senha: senhaHash
    });

    return res.status(201).json({
      sucesso: true,
      dados: { mensagem: 'Cadastro realizado com sucesso', id: aluno._id }
    });
  } catch (err) {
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

    const aluno = await Aluno.findOne({ email: emailLimpo }).select('+senha');
    if (!aluno)
      return res.status(401).json({ erro: 'E-mail ou senha incorretos' });

    const senhaCorreta = await bcrypt.compare(senha, aluno.senha);
    if (!senhaCorreta)
      return res.status(401).json({ erro: 'E-mail ou senha incorretos' });

    const token = jwt.sign(
      { id: aluno._id, role: aluno.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      sucesso: true,
      token,
      aluno: {
        id: aluno._id,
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