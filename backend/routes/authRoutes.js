const express = require('express');
const router = express.Router();
const { register, login } = require('../controllers/authController');
const { limiterLogin, limiterRegister } = require('../middleware/rateLimiter');

router.post('/register', limiterRegister, register);
router.post('/login', limiterLogin, login);

module.exports = router;


