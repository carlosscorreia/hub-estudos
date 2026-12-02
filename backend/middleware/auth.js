/**
 * Valida o token Bearer do Supabase e confirma que o usuário autenticado é admin.
 */
function criarMiddlewareAdmin(supabaseAdmin) {
  return async function verificarAdmin(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ erro: 'Token não fornecido.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ erro: 'Token inválido.' });
    }

    try {
      const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
      if (authError || !authData?.user) {
        return res.status(401).json({ erro: 'Sessão inválida ou expirada.' });
      }

      const { data: perfil, error: perfilError } = await supabaseAdmin
        .from('perfis')
        .select('id, role')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (perfilError) {
        console.error('Erro ao verificar perfil admin:', perfilError.message);
        return res.status(500).json({ erro: 'Erro ao validar permissões.' });
      }

      if (!perfil || perfil.role !== 'admin') {
        return res.status(403).json({ erro: 'Acesso restrito ao administrador.' });
      }

      req.admin = { id: authData.user.id, email: authData.user.email };
      return next();
    } catch (err) {
      console.error('Erro no middleware admin:', err.message);
      return res.status(500).json({ erro: 'Erro interno ao validar autenticação.' });
    }
  };
}

module.exports = { criarMiddlewareAdmin };
