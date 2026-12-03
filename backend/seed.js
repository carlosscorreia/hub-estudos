require('dotenv').config();
const bcrypt = require('bcryptjs');
const { supabase, conectarBanco } = require('./config/db');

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
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error('Execução do seed bloqueada em produção. Use --force se for intencional.');
    process.exit(1);
  }

  const adminEmail = (process.env.ADMIN_SEED_EMAIL || 'admin@hubEstudos.com').trim().toLowerCase();
  const adminSenha = process.env.ADMIN_SEED_PASSWORD;
  if (!adminSenha) {
    console.error('Defina ADMIN_SEED_PASSWORD no .env antes de executar o seed.');
    process.exit(1);
  }

  try {
    await conectarBanco();

    const { error: errDelCat } = await supabase.from('catalogo').delete().eq('origem', 'sistema');
    if (errDelCat) throw errDelCat;

    const { error: errDelAdmin } = await supabase.from('alunos').delete().eq('role', 'admin');
    if (errDelAdmin) throw errDelAdmin;

    console.log('Dados anteriores de sistema e admin removidos.');

    const { error: errCat } = await supabase.from('catalogo').insert(cursosSENAI);
    if (errCat) throw errCat;
    console.log('4 cursos SENAI inseridos no catálogo.');

    const senhaHash = await bcrypt.hash(adminSenha, 10);
    const { error: errAdmin } = await supabase.from('alunos').insert({
      nome: 'Administrador',
      email: adminEmail,
      senha: senhaHash,
      role: 'admin'
    });
    if (errAdmin) throw errAdmin;

    console.log(`Admin criado para o e-mail: ${adminEmail}`);
    console.log('Seed concluído com sucesso.');
  } catch (err) {
    console.error('Erro ao executar seed:', err.message);
    process.exitCode = 1;
  }
}

seed();
