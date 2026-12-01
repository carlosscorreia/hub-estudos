const rateLimit = require('express-rate-limit');

// Máximo 10 tentativas de login por IP a cada 15 minutos
const limiterLogin = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde 15 minutos e tente novamente.' }
});

// Máximo 5 cadastros por IP a cada hora
const limiterRegister = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hora
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Limite de cadastros atingido. Tente novamente em 1 hora.' }
});

module.exports = { limiterLogin, limiterRegister };