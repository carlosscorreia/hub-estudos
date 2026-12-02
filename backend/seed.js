require('dotenv').config();
const { criarSupabaseAdmin } = require('./config/supabase');

const CURSOS_INICIAIS = [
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
      { nome: 'Banco de Dados', assuntos: ['SQL Básico', 'PostgreSQL', 'Modelagem', 'Normalização'] },
      { nome: 'POO com Java', assuntos: ['Classes', 'Herança', 'Polimorfismo', 'Interfaces'] },
      { nome: 'Desenvolvimento Web', assuntos: ['HTML/CSS', 'JavaScript', 'APIs REST'] }
    ]
  }
];

async function garantirAdmin(supabaseAdmin, email, senha) {
  const emailNormalizado = email.trim().toLowerCase();

  const { data: perfilExistente, error: buscaPerfilError } = await supabaseAdmin
    .from('perfis')
    .select('id')
    .eq('email', emailNormalizado)
    .maybeSingle();

  if (buscaPerfilError) {
    throw new Error(`Erro ao consultar perfil do administrador: ${buscaPerfilError.message}`);
  }

  let userId = perfilExistente?.id;

  if (!userId) {
    const { data: criado, error: criaError } = await supabaseAdmin.auth.admin.createUser({
      email: emailNormalizado,
      password: senha,
      email_confirm: true,
      user_metadata: { nome: 'Administrador' }
    });

    if (criaError) {
      throw new Error(`Erro ao criar usuário administrador: ${criaError.message}`);
    }
    userId = criado.user.id;
  } else {
    const { error: atualizaAuthError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: senha,
      email_confirm: true
    });

    if (atualizaAuthError) {
      throw new Error(`Erro ao atualizar senha do administrador: ${atualizaAuthError.message}`);
    }
  }

  const { error: perfilError } = await supabaseAdmin
    .from('perfis')
    .upsert(
      {
        id: userId,
        nome: 'Administrador',
        email: emailNormalizado,
        role: 'admin'
      },
      { onConflict: 'id' }
    );

  if (perfilError) {
    throw new Error(`Erro ao definir papel de administrador: ${perfilError.message}`);
  }
}

async function popularCatalogo(supabaseAdmin) {
  const { error: deleteError } = await supabaseAdmin
    .from('catalogo_cursos')
    .delete()
    .eq('origem', 'sistema');

  if (deleteError) {
    throw new Error(`Erro ao limpar catálogo do sistema: ${deleteError.message}`);
  }

  const { error: insertError } = await supabaseAdmin
    .from('catalogo_cursos')
    .insert(CURSOS_INICIAIS);

  if (insertError) {
    throw new Error(`Erro ao inserir cursos iniciais no catálogo: ${insertError.message}`);
  }
}

async function seed() {
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error('Execução do seed bloqueada em produção. Use --force se for intencional.');
    process.exit(1);
  }

  const adminEmail = process.env.ADMIN_SEED_EMAIL || 'admin@hubEstudos.com';
  const adminSenha = process.env.ADMIN_SEED_PASSWORD;
  if (!adminSenha || adminSenha.length < 6) {
    console.error('Defina ADMIN_SEED_PASSWORD (mínimo 6 caracteres) no .env antes de executar o seed.');
    process.exit(1);
  }

  try {
    const supabaseAdmin = criarSupabaseAdmin();
    await garantirAdmin(supabaseAdmin, adminEmail, adminSenha);
    await popularCatalogo(supabaseAdmin);

    console.log(`Administrador configurado: ${adminEmail.trim().toLowerCase()}`);
    console.log(`${CURSOS_INICIAIS.length} cursos iniciais configurados no catálogo.`);
    console.log('Seed concluído com sucesso.');
  } catch (err) {
    console.error('Erro ao executar seed:', err.message);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  seed();
}

module.exports = { CURSOS_INICIAIS, seed };
