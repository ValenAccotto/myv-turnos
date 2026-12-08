/** @format */

import { Sequelize } from "sequelize";
import "dotenv/config.js";

const isTest = process.env.NODE_ENV === "test";

export const sequelize = isTest
  ? new Sequelize("sqlite::memory:", { logging: false })
  : new Sequelize(
      process.env.DB_NAME || "consultorio_myv",
      process.env.DB_USER || "root",
      process.env.DB_PASSWORD ?? process.env.DB_PASS ?? "",
      {
        host: process.env.DB_HOST || "localhost",
        port: Number(process.env.DB_PORT) || 3306,
        dialect: process.env.DB_DIALECT || "mysql",
        logging: false,
        define: {
          timestamps: false,
        },
      },
    );

export default sequelize;
