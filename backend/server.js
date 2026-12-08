/** @format */

import "dotenv/config";
import app from "./index.js";
import sequelize from "./config/database.js";
import { sincronizarModelos } from "./models/index.model.js";

const PORT = process.env.PORT || 3000;

const validarEntorno = () => {
  const requeridas = ["DB_NAME", "DB_USER", "JWT_SECRET"];
  const faltantes = requeridas.filter((key) => !process.env[key]?.trim());

  if (faltantes.length > 0) {
    console.error(
      `[CONFIG] Faltan variables de entorno obligatorias en backend/.env: ${faltantes.join(", ")}.`,
    );
    console.error(
      "[CONFIG] Copiá backend/.env.example como backend/.env y completá los valores requeridos.",
    );
    process.exit(1);
  }
};

const bootstrap = async () => {
  try {
    validarEntorno();

    await sequelize.authenticate();
    console.log("Conexión a la base de datos establecida correctamente.");

    await sincronizarModelos();

    app.listen(PORT, () => {
      console.log(`Servidor corriendo en el puerto ${PORT}`);
    });
  } catch (error) {
    console.error("No se pudo conectar o sincronizar la base de datos:", error);
    process.exit(1);
  }
};

bootstrap();
