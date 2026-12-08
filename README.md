# M&V Turnos — Sistema de Gestión Odontológica

Aplicación web fullstack para la gestión integral de un consultorio odontológico: agenda interactiva, turnos, historia básica de pacientes, obras sociales, nomenclador de prácticas, caja/balance y seguridad con bloqueo rápido por PIN.

---

## Funcionalidades principales

- **Agenda interactiva (Día / Semana / Mes):** Visualización de turnos, disponibilidad horaria, bloqueos/restricciones de agenda y calendario de feriados.
- **Gestión de turnos:** Alta, reprogramación, atención clínica con registro de prácticas y obras sociales, cancelación con motivo, control de inasistencias e historial de estados.
- **Pacientes y coberturas:** Ficha completa de pacientes con búsqueda reactiva y asociación múltiple de obras sociales y números de afiliado.
- **Caja y Balance:** Registro de cobros totales o parciales por método de pago (criterio de lo percibido), seguimiento de saldos pendientes / turnos atendidos sin cobro y gestión de egresos por categoría.
- **Configuración del consultorio:** Administración de obras sociales, catálogo de prácticas odontológicas, categorías de gastos y horarios/días laborales de atención.
- **Seguridad y acceso:** Autenticación con JWT (`Access` + `Refresh Token`), bloqueo rápido de pantalla por PIN de 4 dígitos, recuperación de contraseña por código de 6 dígitos y tema claro/oscuro.

---

## Stack tecnológico y requisitos previos

### Requisitos del sistema
- **Node.js:** `v20.x` o superior (desarrollado y probado con `v24.15.0`)
- **npm:** `v10.x` o superior (probado con `v11.12.1`)
- **MySQL:** `8.0` o superior (con soporte para columnas `JSON`)

### Tecnologías principales
- **Backend (`/backend`):**
  - Node.js + Express `^5.2.1`
  - Sequelize `^6.37.8` + `mysql2` `^3.24.4`
  - Seguridad y validación: `jsonwebtoken` `^9.0.3`, `bcryptjs` `^3.0.3`, `zod` `^4.6.5`, `express-rate-limit` `^8.7.3`, `cors` `^2.8.6`
  - Correo transaccional: `nodemailer` `^10.1.2`
  - Testing: `jest` `^30.5.2`, `supertest` `^7.3.0`, `sqlite3` `^6.0.1`
- **Frontend (`/frontend`):**
  - React `^19.2.8` + React Router DOM `^7.18.4`
  - Vite `^8.2.0` + Tailwind CSS `^4.3.3` (`@tailwindcss/vite`)
  - Calendario: FullCalendar (`@fullcalendar/react` `^7.1.1`, `daygrid` / `timegrid` / `interaction` `^6.1.21`)
  - HTTP y UI: `axios` `^1.20.0`, `lucide-react` `^1.52.0`, `react-hot-toast` `^2.6.1`, `zod` `^4.6.5`, `vite-plugin-pwa` `^2.0.0`

---

## Guía de instalación y ejecución en local

### 1. Clonar el repositorio
```bash
git clone <URL_DEL_REPOSITORIO>
cd consultorioMyV
git checkout refactor/agenda-ui
```

### 2. Crear la base de datos en MySQL (opcional si tu usuario tiene permisos)
Podés crear la base de datos manualmente desde tu cliente MySQL o dejar que `npm run db:init` la cree automáticamente:
```sql
CREATE DATABASE IF NOT EXISTS consultorio_myv
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 3. Configurar variables de entorno

#### Backend (`backend/.env`)
Copiá el archivo de ejemplo y completá tus credenciales locales:
```bash
cp backend/.env.example backend/.env
```
*(En PowerShell/Windows podés usar `copy backend\.env.example backend\.env`)*

Variables obligatorias en `backend/.env`:
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_DIALECT=mysql`
- `JWT_SECRET` y `JWT_REFRESH_SECRET` (podés generar una clave segura con: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`)

> **Nota sobre correo SMTP (`EMAIL_USER` / `EMAIL_PASS`):** Son **opcionales** en entorno local. Si no se configuran, la recuperación de contraseña funciona igualmente mostrando el código de 6 dígitos en la consola del servidor backend.

#### Frontend (`frontend/.env`)
Opcionalmente copiá el ejemplo si necesitás apuntar a una URL distinta al proxy local:
```bash
cp frontend/.env.example frontend/.env
```
Por defecto define `VITE_API_URL=http://localhost:3000/api` (y `VITE_PROXY_TARGET=http://localhost:3000`).

### 4. Instalar dependencias
En dos terminales o secuencialmente:
```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 5. Inicializar tablas y cargar datos de prueba (Seeds)
Desde la carpeta `backend/`:
```bash
# Crea la base de datos (si no existe), sincroniza tablas y catálogos base
npm run db:init

# Precarga usuario titular demo, obras sociales, prácticas, 14 pacientes ficticios, turnos, cobros y gastos
npm run db:seed
```
También podés ejecutar ambos pasos juntos con:
```bash
npm run db:setup
```
> Los scripts son **idempotentes**: se pueden ejecutar más de una vez sin duplicar registros.

### 6. Levantar la aplicación
En dos terminales separadas:

**Terminal 1 — Backend:**
```bash
cd backend
npm run dev
```
Servidor disponible en: `http://localhost:3000`

**Terminal 2 — Frontend:**
```bash
cd frontend
npm run dev
```
Aplicación disponible en: `http://localhost:5173`

---

## Credencial de acceso de prueba (Seed)

M&V Turnos es un sistema **unipersonal** (diseñado para un único profesional titular y una sola sesión activa). Al ejecutar `npm run db:seed`, se genera la siguiente cuenta única lista para usar:

| Email | Usuario | Contraseña | PIN de acceso |
| :--- | :--- | :--- | :--- |
| `admin@mvturnos.local` | `admin` | `Admin1234!` | `1234` |

---

## Scripts disponibles

### En `/backend`
- `npm run dev`: Inicia el servidor con recarga automática (`nodemon`).
- `npm start`: Inicia el servidor en modo producción (`node server.js`).
- `npm run db:init`: Crea la base de datos (si no existe), sincroniza las tablas e inserta catálogos base (`estado_turno`, `metodos_pago`, `configuracion_agenda`).
- `npm run db:seed`: Carga datos de demostración completos e idempotentes.
- `npm run db:setup`: Ejecuta `db:init` seguido de `db:seed`.
- `npm test`: Ejecuta la suite de tests unitarios/contrato con Jest en memoria (`SQLite`).

### En `/frontend`
- `npm run dev`: Inicia el servidor de desarrollo Vite (`--host`, accesible en red local).
- `npm run build`: Genera el bundle de producción en `frontend/dist/`.
- `npm run lint`: Ejecuta ESLint sobre el proyecto.
- `npm run preview`: Previsualiza el build de producción localmente.
