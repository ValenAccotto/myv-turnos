/** @format */

import "dotenv/config";
import express from "express";
import cors from "cors";
import indexRoutes from "./routes/index.routes.js";

const app = express();

const origenesPermitidos = (
  process.env.CORS_ORIGIN ||
  process.env.FRONTEND_URL ||
  ""
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

// Middlewares
app.use(
  cors(
    origenesPermitidos.length > 0
      ? { origin: origenesPermitidos, credentials: true }
      : undefined,
  ),
);
app.use(express.json());

app.get("/", (req, res) => {
  res.send("API de Consultorio M&V funcionando correctamente.");
});

// Usar rutas
app.use("/", indexRoutes);

export default app;
