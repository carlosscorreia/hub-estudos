require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const conectarBanco = require('./config/db');
const Aluno = require('./models/Aluno');
const Catalogo = require('./models/Catalogo');

const cursosSENAI = [
  {
    nome: 'Técnico em Informática',
    categoria: 'Técnico',
    instituicao_padrao: 'SENAI',
    origem: 'sistema',
    aprovado: true,
    materias: [
      { nome: 'Redes', assuntos: ['Modelo OSI', 'TCP/IP', 'Sub-redes'] },
      { nome: 'Sistemas Operacionais', assuntos: ['Linux', 'Windows Server', 'Virtualização'] }
    ]
  },
  {
    nome: 'Desenvolvimento Web',
    categoria: 'Técnico',
    instituicao_padrao: 'SENAI',
    origem: 'sistema',
    aprovado: true,
    materias: [
      { nome: 'HTML e CSS', assuntos: ['Semântica HTML5', 'Flexbox', 'Grid', 'Responsividade'] },
      { nome: 'JavaScript', assuntos: ['DOM', 'Fetch API', 'ES6+'] },
      { nome: 'Backend', assuntos: ['Node.js', 'Express', 'REST API'] }
    ]
  },
  {
    nome: 'Redes de Computadores',
    categoria: 'Técnico',
    instituicao_padrao: 'SENAI',
    origem: 'sistema',
    aprovado: true,
    materias: [
      { nome: 'Fundamentos', assuntos: ['Cabeamento', 'Switches', 'Roteadores'] },
      { nome: 'Segurança', assuntos: ['Firewall', 'VPN', 'Criptografia'] }
    ]
  },
  {
    nome: 'Técnico em Desenvolvimento de Sistemas',
    categoria: 'Técnico',
    instituicao_padrao: 'SENAI',
    origem: 'sistema',
    aprovado: true,
    materias: [
      { nome: 'Banco de Dados', assuntos: ['SQL Básico', 'MongoDB', 'Modelagem', 'Normalização'] },
      { nome: 'POO com Java', assuntos: ['Classes', 'Herança', 'Polimorfismo', 'Interfaces'] },
      { nome: 'Desenvolvimento Web', assuntos: ['HTML/CSS', 'JavaScript', 'React básico'] }
    ]
  }
];

async function seed() {
  await conectarBanco();

  // Limpar dados anteriores
  await Catalogo.deleteMany({});
  await Aluno.deleteMany({ role: 'admin' });
  console.log('🗑️  Dados anteriores removidos');

  // Inserir cursos
  await Catalogo.insertMany(cursosSENAI);
  console.log('📚 4 cursos SENAI inseridos no catálogo');

  // Criar admin
  const senhaHash = await bcrypt.hash('admin123', 10);
  await Aluno.create({
    nome: 'Administrador',
    email: 'admin@hubEstudos.com',
    senha: senhaHash,
    role: 'admin'
  });
  console.log('👤 Admin criado — email: admin@hubEstudos.com | senha: admin123');

  await mongoose.disconnect();
  console.log('✅ Seed concluído!');
}

seed();