-- ==========================================================
-- SCRIPT SQL DE REFERENCIA: consultorio_myv
-- NOTA: Para inicializar tablas y cargar datos demo completos
-- (incluyendo hashes bcrypt de contraseña y PIN y fechas actuales),
-- ejecutá desde `/backend`:
--   npm run db:init
--   npm run db:seed
-- ==========================================================

USE consultorio_myv;

INSERT INTO obra_social (id_obra_social, nombre, activo) VALUES
(1, 'Particular', TRUE),
(2, 'OSDE', TRUE),
(3, 'Swiss Medical', TRUE),
(4, 'Apross', TRUE),
(5, 'PAMI', TRUE),
(6, 'Galeno', TRUE),
(7, 'Medifé', TRUE),
(8, 'Sancor Salud', TRUE)
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre);

INSERT INTO categoria_gasto (id_categoria_gasto, nombre, descripcion, activo) VALUES
(1, 'Insumos Odontológicos', 'Resinas, guantes, anestesias, baberos, agujas y materiales clínicos', TRUE),
(2, 'Servicios Públicos', 'Luz, agua, gas, internet y telefonía fija del consultorio', TRUE),
(3, 'Alquiler y Expensas', 'Costo mensual de locación del inmueble y gastos comunes', TRUE),
(4, 'Laboratorio Dental', 'Fabricación de prótesis, coronas, pernos y modelos', TRUE),
(5, 'Mantenimiento y Equipamiento', 'Reparación de compresores, autoclave, instrumental rotatorio y sillón', TRUE),
(6, 'Limpieza y Desinfección', 'Detergentes enzimáticos, residuos patógenos y artículos de higiene', TRUE),
(7, 'Marketing y Publicidad', 'Gestión de redes sociales, diseño web y material gráfico', TRUE)
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre);
