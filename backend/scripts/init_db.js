/** @format */

import "dotenv/config";
import mysql from "mysql2/promise";

const validarNombreDb = (nombre) => {
  if (!/^[a-zA-Z0-9_]+$/.test(nombre)) {
    throw new Error(
      `Nombre de base de datos inválido en DB_NAME: '${nombre}'. Usá solo letras, números y guiones bajos.`,
    );
  }
  return nombre;
};

async function initDB() {
  const host = process.env.DB_HOST || "localhost";
  const port = Number(process.env.DB_PORT) || 3306;
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASSWORD ?? process.env.DB_PASS ?? "";
  const dbName = validarNombreDb(process.env.DB_NAME?.trim() || "consultorio_myv");

  console.log(`Conectando a MySQL en ${host}:${port} con usuario '${user}'...`);

  let connection;
  try {
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
    });

    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    );
    console.log(`Base de datos '${dbName}' verificada/creada correctamente.`);
  } finally {
    if (connection) await connection.end();
  }

  try {
    const { default: sequelize } = await import("../config/database.js");
    const {
      sincronizarModelos,
      EstadoTurno,
      MetodoPago,
      ConfiguracionAgenda,
    } = await import("../models/index.model.js");
    const { ESTADOS } = await import("../constants/EstadosTurno.js");

    await sequelize.authenticate();
    console.log("Conexión Sequelize establecida correctamente.");

    const ok = await sincronizarModelos();
    if (!ok) {
      throw new Error("Falló la sincronización de modelos de Sequelize.");
    }

    // Asegurar estados de turno base con los IDs canónicos del sistema
    const estadosBase = [
      { id_estado: ESTADOS.PROGRAMADO, estado: "Programado" },
      { id_estado: ESTADOS.ATENDIDO, estado: "Atendido" },
      { id_estado: ESTADOS.CANCELADO, estado: "Cancelado" },
      { id_estado: ESTADOS.INASISTENTE, estado: "Inasistente" },
    ];
    for (const est of estadosBase) {
      await EstadoTurno.findOrCreate({
        where: { estado: est.estado },
        defaults: est,
      });
    }

    // Asegurar métodos de pago base
    const metodosBase = [
      { id: 1, nombre: "Efectivo" },
      { id: 2, nombre: "Transferencia" },
      { id: 3, nombre: "Tarjeta" },
      { id: 4, nombre: "Otro" },
    ];
    for (const m of metodosBase) {
      await MetodoPago.findOrCreate({
        where: { id: m.id },
        defaults: m,
      });
    }

    // Asegurar configuración inicial de agenda
    await ConfiguracionAgenda.findOrCreate({
      where: { id: 1 },
      defaults: {
        id: 1,
        hora_inicio: "08:00:00",
        hora_fin: "20:00:00",
        duracion_modulo_minutos: 30,
        dias_laborales: [1, 2, 3, 4, 5, 6],
        ocupacion_baja_max: 50,
        ocupacion_media_max: 80,
      },
    });

    console.log(`¡Base de datos '${dbName}' inicializada con éxito!`);
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error("Error al inicializar la base de datos:", error.message);
    process.exit(1);
  }
}

initDB();
