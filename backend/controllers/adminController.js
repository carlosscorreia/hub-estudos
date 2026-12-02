const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validarUuid(id) {
  return typeof id === 'string' && REGEX_UUID.test(id);
}

/**
 * Remove um aluno do Supabase Auth (e por cascata do banco) usando service_role.
 */
function criarAdminController(supabaseAdmin) {
  async function deletarAluno(req, res) {
    const { id } = req.params;

    if (!validarUuid(id)) {
      return res.status(400).json({ erro: 'ID de aluno inválido.' });
    }

    if (req.admin?.id === id) {
      return res.status(403).json({ erro: 'Não é possível remover a própria conta de administrador.' });
    }

    try {
      const { data: perfil, error: buscaError } = await supabaseAdmin
        .from('perfis')
        .select('id, nome, role')
        .eq('id', id)
        .maybeSingle();

      if (buscaError) {
        console.error('Erro ao buscar aluno:', buscaError.message);
        return res.status(500).json({ erro: 'Erro ao buscar aluno.' });
      }

      if (!perfil) {
        return res.status(404).json({ erro: 'Aluno não encontrado.' });
      }

      if (perfil.role === 'admin') {
        return res.status(403).json({ erro: 'Não é possível remover uma conta de administrador.' });
      }

      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(id);
      if (deleteError) {
        console.error('Erro ao remover usuário no Auth:', deleteError.message);
        return res.status(500).json({ erro: 'Não foi possível remover o aluno.' });
      }

      return res.json({
        sucesso: true,
        mensagem: `Aluno "${perfil.nome}" removido com sucesso.`
      });
    } catch (err) {
      console.error('Erro inesperado ao remover aluno:', err.message);
      return res.status(500).json({ erro: 'Erro interno ao remover aluno.' });
    }
  }

  return { deletarAluno };
}

module.exports = { validarUuid, criarAdminController };
