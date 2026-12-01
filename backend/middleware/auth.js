const jwt = require('jsonwebtoken');

// Verifica se o token existe e é válido
function verificarToken(req, res, next) {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ erro: 'Token não fornecido' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.aluno = payload; // { id, role } disponível em toda rota protegida
    next();
  } catch (err) {
    return res.status(401).json({ erro: 'Token inválido ou expirado' });
  }
}

// Verifica se o usuário logado é admin
function verificarAdmin(req, res, next) {
  verificarToken(req, res, () => {
    if (req.aluno.role !== 'admin') {
      return res.status(403).json({ erro: 'Acesso restrito ao administrador' });
    }
    next();
  });
}

module.exports = { verificarToken, verificarAdmin };