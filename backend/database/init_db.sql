-- ==========================================================
-- SCRIPT SQL DE REFERENCIA: consultorio_myv
-- NOTA: El flujo oficial de inicialización utiliza Sequelize
-- mediante: `npm run db:init` y `npm run db:seed` en `/backend`.
-- ==========================================================

CREATE DATABASE IF NOT EXISTS consultorio_myv
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE consultorio_myv;

INSERT INTO estado_turno (id_estado, estado) VALUES
(1, 'Programado'),
(2, 'Atendido'),
(3, 'Cancelado'),
(4, 'Inasistente')
ON DUPLICATE KEY UPDATE estado = VALUES(estado);

INSERT INTO metodos_pago (id, nombre) VALUES
(1, 'Efectivo'),
(2, 'Transferencia'),
(3, 'Tarjeta'),
(4, 'Otro')
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre);
