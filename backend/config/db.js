const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Erro: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function conectarBanco() {
  try {
    const { error } = await supabase.from('alunos').select('id').limit(1);
    if (error) throw error;
    console.log('Supabase conectado!');
  } catch (err) {
    console.error('Erro ao conectar no Supabase:', err.message);
    process.exit(1);
  }
  console.log('Supabase conectado!');
}

module.exports = { supabase, conectarBanco };
