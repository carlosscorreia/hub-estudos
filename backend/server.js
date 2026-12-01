require("dotenv").config();
const express = require("express");
const cors = require("cors");
const conectarBanco = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const alunoRoutes = require("./routes/alunoRoutes");
const catalogoRoutes = require("./routes/catalogoRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { verificarToken, verificarAdmin } = require("./middleware/auth");

const app = express();

app.set('trust proxy', 1);

const origens = [
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "http://localhost:3000",
  "https://hub-estudo.vercel.app", // vc vai usar quando gerar link vercel
];

// Middlewares globais


app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || origens.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Origem nao permitida pelo CORS"));
      }
    },
    credentials: true,
  }),
);
app.use(express.json());

// Rotas
app.use("/api/auth", authRoutes);
app.use("/api/alunos", verificarToken, alunoRoutes);
app.use("/api/catalogo", catalogoRoutes);
app.use("/api/admin", verificarAdmin, adminRoutes);

// cheque de saúde
app.get("/health", (req, res) => {
  res.json({ status: "ok", mensagem: "Hub de Estudos rodando!" });
});

// 404
app.use((req, res) => {
  res.status(404).json({ erro: "Rota não encontrada" });
});

// Erro interno
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ erro: "Erro interno do servidor" });
});

const PORT = process.env.PORT || 3000;

conectarBanco().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando na porta ${PORT}`);
  });
});
