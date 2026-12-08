/** @format */

import "dotenv/config";
import bcrypt from "bcryptjs";
import { Op } from "sequelize";
import sequelize from "../config/database.js";
import { ESTADOS } from "../constants/EstadosTurno.js";
import {
  sincronizarModelos,
  Usuario,
  ObraSocial,
  EstadoTurno,
  MetodoPago,
  ConfiguracionAgenda,
  RestriccionAgenda,
  Paciente,
  PacienteObraSocial,
  Practica,
  Turno,
  PracticaTurno,
  HistorialEstadoTurno,
  SolicitudCobro,
  Cobro,
  CategoriaGasto,
  Gasto,
} from "../models/index.model.js";

/**
 * Calcula una fecha relativa al lunes de la semana actual (en horario local)
 * evitando domingos (si cae domingo, corre +1 día), para que la agenda siempre
 * muestre turnos recientes y próximos sin importar cuándo se ejecute el seed.
 */
const fechaRelativaSemana = (offsetDias, horas = 9, minutos = 0) => {
  const hoy = new Date();
  const diaSemana = hoy.getDay(); // 0=dom, 1=lun ... 6=sab
  const diffALunes = diaSemana === 0 ? -6 : 1 - diaSemana;

  const base = new Date(
    hoy.getFullYear(),
    hoy.getMonth(),
    hoy.getDate() + diffALunes + offsetDias,
    horas,
    minutos,
    0,
    0,
  );
  if (base.getDay() === 0) {
    base.setDate(base.getDate() + 1);
  }
  return base;
};

const sumarMinutos = (fecha, mins) => new Date(fecha.getTime() + mins * 60000);

const formatearSoloFecha = (fecha) => {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const fechaMesActual = (diaDelMes, hora = 10, minuto = 0) => {
  const hoy = new Date();
  const ultimoDiaMes = new Date(
    hoy.getFullYear(),
    hoy.getMonth() + 1,
    0,
  ).getDate();
  const diaSeguro = Math.min(diaDelMes, Math.max(1, hoy.getDate()), ultimoDiaMes);
  return new Date(hoy.getFullYear(), hoy.getMonth(), diaSeguro, hora, minuto, 0);
};

async function cargarDatos() {
  console.log("==================================================");
  console.log("   INICIANDO CARGA DE DATOS DEMO (IDEMPOTENTE)    ");
  console.log("==================================================");

  try {
    // 1. Sincronizar modelos y estructura
    console.log("\n[1/11] Verificando tablas y sincronizando...");
    await sequelize.authenticate();
    const syncOk = await sincronizarModelos();
    if (!syncOk) {
      throw new Error("No se pudieron sincronizar los modelos de Sequelize.");
    }

    // 2. Estados de turno base
    console.log("\n[2/11] Verificando estados de turno...");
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

    const estados = await EstadoTurno.findAll();
    const estadoMap = {};
    estados.forEach((e) => {
      estadoMap[e.estado] = e.id_estado;
    });

    const idProgramado = estadoMap["Programado"] || ESTADOS.PROGRAMADO;
    const idAtendido = estadoMap["Atendido"] || ESTADOS.ATENDIDO;
    const idCancelado = estadoMap["Cancelado"] || ESTADOS.CANCELADO;
    const idInasistente = estadoMap["Inasistente"] || ESTADOS.INASISTENTE;

    console.log("   Estados listos:", {
      Programado: idProgramado,
      Atendido: idAtendido,
      Cancelado: idCancelado,
      Inasistente: idInasistente,
    });

    // 3. Métodos de pago y configuración inicial de agenda
    console.log("\n[3/11] Verificando métodos de pago y configuración de agenda...");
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

    // 4. Usuario único del sistema (sistema unipersonal, contraseña y PIN hasheados con bcrypt)
    console.log("\n[4/11] Verificando usuario único del sistema...");
    const adminEmail =
      process.env.ADMIN_RECOVERY_EMAIL?.trim() || "admin@mvturnos.local";
    const adminPassword =
      process.env.ADMIN_DEFAULT_PASSWORD?.trim() || "Admin1234!";
    const adminPin = process.env.ADMIN_DEFAULT_PIN?.trim() || "1234";

    // Limpiar usuarios adicionales heredados de versiones anteriores del seed
    const usuariosSobrantes = await Usuario.destroy({
      where: {
        [Op.or]: [
          { email: "odontologo@mvturnos.local" },
          { nombre_usuario: "odontologo" },
          { nombre_usuario: "dra_valeria" },
        ],
      },
    });
    if (usuariosSobrantes > 0) {
      console.log(
        `   - Se eliminaron ${usuariosSobrantes} usuario(s) sobrante(s) de corridas anteriores.`,
      );
    }

    const salt = await bcrypt.genSalt(10);
    const hashAdminPass = await bcrypt.hash(adminPassword, salt);
    const hashPinDefault = await bcrypt.hash(adminPin, salt);

    const usuarioExistente =
      (await Usuario.findOne({ where: { nombre_usuario: "admin" } })) ||
      (await Usuario.findOne({ order: [["id_usuario", "ASC"]] }));

    if (!usuarioExistente) {
      await Usuario.create({
        nombre_usuario: "admin",
        email: adminEmail,
        contraseña: hashAdminPass,
        pin: hashPinDefault,
        rol: "admin",
      });
      console.log(`   + Usuario único creado: admin (${adminEmail})`);
    } else {
      let actualizado = false;
      if (!usuarioExistente.email) {
        usuarioExistente.email = adminEmail;
        actualizado = true;
      }
      if (!usuarioExistente.pin) {
        usuarioExistente.pin = hashPinDefault;
        actualizado = true;
      }
      if (actualizado) await usuarioExistente.save();
      console.log(
        `   = Usuario único ya existente: ${usuarioExistente.nombre_usuario} (${usuarioExistente.email})`,
      );
    }

    // 5. Obras Sociales
    console.log("\n[5/11] Cargando obras sociales...");
    const nombresOS = [
      "Particular",
      "OSDE",
      "Swiss Medical",
      "Apross",
      "PAMI",
      "Galeno",
      "Medifé",
      "Sancor Salud",
    ];

    const osMap = {};
    for (const nombre of nombresOS) {
      const [registro] = await ObraSocial.findOrCreate({
        where: { nombre },
        defaults: { nombre, activo: true },
      });
      osMap[nombre] = registro;
    }
    console.log(`   Total obras sociales listas: ${Object.keys(osMap).length}`);

    // 6. Categorías de Gasto
    console.log("\n[6/11] Cargando categorías de gasto...");
    const categoriasData = [
      {
        nombre: "Insumos Odontológicos",
        descripcion:
          "Resinas, guantes, anestesias, baberos, agujas y materiales clínicos",
      },
      {
        nombre: "Servicios Públicos",
        descripcion: "Luz, agua, gas, internet y telefonía fija del consultorio",
      },
      {
        nombre: "Alquiler y Expensas",
        descripcion: "Costo mensual de locación del inmueble y gastos comunes",
      },
      {
        nombre: "Laboratorio Dental",
        descripcion: "Fabricación de prótesis, coronas, pernos y modelos",
      },
      {
        nombre: "Mantenimiento y Equipamiento",
        descripcion:
          "Reparación de compresores, autoclave, instrumental rotatorio y sillón",
      },
      {
        nombre: "Limpieza y Desinfección",
        descripcion:
          "Detergentes enzimáticos, residuos patógenos y artículos de higiene",
      },
      {
        nombre: "Marketing y Publicidad",
        descripcion: "Gestión de redes sociales, diseño web y material gráfico",
      },
    ];

    const categoriasCreadas = {};
    for (const cat of categoriasData) {
      const [registro] = await CategoriaGasto.findOrCreate({
        where: { nombre: cat.nombre },
        defaults: { ...cat, activo: true },
      });
      categoriasCreadas[cat.nombre] = registro;
    }
    console.log(
      `   Total categorías de gasto listas: ${Object.keys(categoriasCreadas).length}`,
    );

    // 7. Catálogo de Prácticas Odontológicas
    console.log("\n[7/11] Cargando catálogo de prácticas odontológicas...");
    const practicasData = [
      {
        codigo_nomenclador: "01.01",
        nombre_nomenclador: "Consulta Odontológica General",
        nombre_referencia: "Examen bucal y diagnóstico inicial",
        especialidad: "Odontología General",
        precio_referencia: 15000.0,
      },
      {
        codigo_nomenclador: "01.04",
        nombre_nomenclador: "Consulta de Urgencia",
        nombre_referencia: "Atención por dolor agudo o traumatismo",
        especialidad: "Urgencias",
        precio_referencia: 20000.0,
      },
      {
        codigo_nomenclador: "02.01",
        nombre_nomenclador: "Limpieza y Tartrectomía",
        nombre_referencia: "Limpieza con ultrasonido y pulido",
        especialidad: "Periodoncia",
        precio_referencia: 25000.0,
      },
      {
        codigo_nomenclador: "02.02",
        nombre_nomenclador: "Tratamiento Periodontal por Sector",
        nombre_referencia: "Raspaje y alisado radicular",
        especialidad: "Periodoncia",
        precio_referencia: 38000.0,
      },
      {
        codigo_nomenclador: "03.01",
        nombre_nomenclador: "Restauración con Resina Simple",
        nombre_referencia: "Arreglo de caries simple 1 superficie",
        especialidad: "Operatoria Dental",
        precio_referencia: 28000.0,
      },
      {
        codigo_nomenclador: "03.02",
        nombre_nomenclador: "Restauración con Resina Compuesta",
        nombre_referencia: "Arreglo de caries compuesta 2 o más caras",
        especialidad: "Operatoria Dental",
        precio_referencia: 35000.0,
      },
      {
        codigo_nomenclador: "03.05",
        nombre_nomenclador: "Reconstrucción Estética de Ángulo",
        nombre_referencia: "Reconstrucción de pieza anterior fracturada",
        especialidad: "Operatoria Dental",
        precio_referencia: 42000.0,
      },
      {
        codigo_nomenclador: "05.01",
        nombre_nomenclador: "Extracción Simple",
        nombre_referencia: "Extracción dentaria unirradicular / multirradicular",
        especialidad: "Cirugía",
        precio_referencia: 30000.0,
      },
      {
        codigo_nomenclador: "05.02",
        nombre_nomenclador: "Extracción Quirúrgica / Tercer Molar",
        nombre_referencia: "Cirugía de muela de juicio retenida",
        especialidad: "Cirugía",
        precio_referencia: 60000.0,
      },
      {
        codigo_nomenclador: "07.01",
        nombre_nomenclador: "Radiografía Periapical",
        nombre_referencia: "Radiografía diagnóstica intraoral",
        especialidad: "Radiología",
        precio_referencia: 8000.0,
      },
      {
        codigo_nomenclador: "08.01",
        nombre_nomenclador: "Tratamiento de Conducto Unirradicular",
        nombre_referencia: "Endodoncia en diente anterior o premolar simple",
        especialidad: "Endodoncia",
        precio_referencia: 55000.0,
      },
      {
        codigo_nomenclador: "08.02",
        nombre_nomenclador: "Tratamiento de Conducto Multirradicular",
        nombre_referencia: "Endodoncia en molar",
        especialidad: "Endodoncia",
        precio_referencia: 75000.0,
      },
      {
        codigo_nomenclador: "10.01",
        nombre_nomenclador: "Corona de Porcelana sobre Zirconio",
        nombre_referencia: "Prótesis fija unitaria estética",
        especialidad: "Prótesis Fija",
        precio_referencia: 180000.0,
      },
      {
        codigo_nomenclador: "11.01",
        nombre_nomenclador: "Blanqueamiento Dental en Consultorio",
        nombre_referencia: "Aclaramiento dental clínico",
        especialidad: "Estética Dental",
        precio_referencia: 95000.0,
      },
      {
        codigo_nomenclador: "13.01",
        nombre_nomenclador: "Placa Miorrelajante de Descanso",
        nombre_referencia: "Placa rígida termoestampada para bruxismo",
        especialidad: "Oclusión",
        precio_referencia: 65000.0,
      },
    ];

    const practicasMap = {};
    for (const p of practicasData) {
      const [registro] = await Practica.findOrCreate({
        where: { codigo_nomenclador: p.codigo_nomenclador },
        defaults: { ...p, activo: true },
      });
      practicasMap[p.codigo_nomenclador] = registro;
    }
    console.log(
      `   Total prácticas odontológicas listas: ${Object.keys(practicasMap).length}`,
    );

    // 8. Pacientes Ficticios (14 registros completos)
    console.log("\n[8/11] Cargando pacientes ficticios...");
    const pacientesData = [
      {
        nombre: "Juan",
        apellido: "Pérez",
        dni: "38450101",
        fecha_nacimiento: "1995-04-12",
        telefono: "3514001001",
        domicilio: "Av. Colón 1234, Córdoba",
        obras_sociales: [{ nombreOS: "OSDE", nro: "OSDE-987654321" }],
      },
      {
        nombre: "María",
        apellido: "González",
        dni: "40123902",
        fecha_nacimiento: "1997-09-25",
        telefono: "3514001002",
        domicilio: "Bv. San Juan 567, Córdoba",
        obras_sociales: [{ nombreOS: "Swiss Medical", nro: "SM-44556677" }],
      },
      {
        nombre: "Lucas",
        apellido: "Rodríguez",
        dni: "35678203",
        fecha_nacimiento: "1991-01-18",
        telefono: "3514001003",
        domicilio: "Chacabuco 890, Córdoba",
        obras_sociales: [{ nombreOS: "Apross", nro: "APR-11223344" }],
      },
      {
        nombre: "Lucía",
        apellido: "Martínez",
        dni: "42567804",
        fecha_nacimiento: "2000-06-30",
        telefono: "3514001004",
        domicilio: "Estrada 432, Córdoba",
        obras_sociales: [], // Particular sin obra social
      },
      {
        nombre: "Carlos",
        apellido: "Benítez",
        dni: "31234505",
        fecha_nacimiento: "1985-11-05",
        telefono: "3514001005",
        domicilio: "Av. General Paz 789, Córdoba",
        obras_sociales: [{ nombreOS: "Galeno", nro: "GAL-55667788" }],
      },
      {
        nombre: "Sofía",
        apellido: "Morales",
        dni: "44321906",
        fecha_nacimiento: "2002-03-14",
        telefono: "3514001006",
        domicilio: "Obispo Trejo 321, Córdoba",
        obras_sociales: [{ nombreOS: "Medifé", nro: "MED-99881122" }],
      },
      {
        nombre: "Martín",
        apellido: "Gómez",
        dni: "28999807",
        fecha_nacimiento: "1982-08-20",
        telefono: "3514001007",
        domicilio: "Duarte Quirós 1450, Córdoba",
        obras_sociales: [{ nombreOS: "PAMI", nro: "PAMI-00129845" }],
      },
      {
        nombre: "Valentina",
        apellido: "Rossi",
        dni: "39876508",
        fecha_nacimiento: "1996-12-03",
        telefono: "3514001008",
        domicilio: "San Lorenzo 250, Córdoba",
        obras_sociales: [{ nombreOS: "Sancor Salud", nro: "SS-77665544" }],
      },
      {
        nombre: "Diego",
        apellido: "Fernández",
        dni: "33445509",
        fecha_nacimiento: "1988-05-19",
        telefono: "3514001009",
        domicilio: "Laprida 610, Córdoba",
        obras_sociales: [
          { nombreOS: "OSDE", nro: "OSDE-33112244" },
          { nombreOS: "Apross", nro: "APR-99001122" },
        ],
      },
      {
        nombre: "Camila",
        apellido: "Torres",
        dni: "41887710",
        fecha_nacimiento: "1999-02-08",
        telefono: "3514001010",
        domicilio: "Rondeau 185, Córdoba",
        obras_sociales: [{ nombreOS: "Swiss Medical", nro: "SM-88776655" }],
      },
      {
        nombre: "Tomás",
        apellido: "Álvarez",
        dni: "36990011",
        fecha_nacimiento: "1992-07-22",
        telefono: "3514001011",
        domicilio: "Belgrano 940, Córdoba",
        obras_sociales: [], // Particular
      },
      {
        nombre: "Paula",
        apellido: "Herrera",
        dni: "43112212",
        fecha_nacimiento: "2001-10-11",
        telefono: "3514001012",
        domicilio: "Independencia 715, Córdoba",
        obras_sociales: [{ nombreOS: "Particular", nro: "PART-0012" }],
      },
      {
        nombre: "Nicolás",
        apellido: "Romero",
        dni: "34556613",
        fecha_nacimiento: "1989-03-27",
        telefono: "3514001013",
        domicilio: "Vélez Sarsfield 1120, Córdoba",
        obras_sociales: [{ nombreOS: "Apross", nro: "APR-55443322" }],
      },
      {
        nombre: "Julieta",
        apellido: "Castro",
        dni: "37223314",
        fecha_nacimiento: "1993-11-16",
        telefono: "3514001014",
        domicilio: "Buenos Aires 480, Córdoba",
        obras_sociales: [{ nombreOS: "OSDE", nro: "OSDE-66554433" }],
      },
    ];

    const pacientesCreados = [];
    for (const p of pacientesData) {
      let paciente = await Paciente.findOne({ where: { telefono: p.telefono } });
      if (!paciente && p.dni) {
        paciente = await Paciente.findOne({ where: { dni: p.dni } });
      }

      if (!paciente) {
        paciente = await Paciente.create({
          nombre: p.nombre,
          apellido: p.apellido,
          dni: p.dni,
          fecha_nacimiento: p.fecha_nacimiento,
          telefono: p.telefono,
          domicilio: p.domicilio,
          activo: true,
        });
        console.log(`   + Paciente creado: ${p.nombre} ${p.apellido}`);
      }

      for (const osItem of p.obras_sociales) {
        const osReg = osMap[osItem.nombreOS];
        if (!osReg) continue;
        await PacienteObraSocial.findOrCreate({
          where: {
            id_paciente: paciente.id_paciente,
            id_obra_social: osReg.id_obra_social,
          },
          defaults: {
            id_paciente: paciente.id_paciente,
            id_obra_social: osReg.id_obra_social,
            nro_afiliado: osItem.nro,
          },
        });
      }
      pacientesCreados.push(paciente);
    }
    console.log(`   Total pacientes listos: ${pacientesCreados.length}`);

    // 9. Restricción / bloqueo de agenda de ejemplo (próxima semana, sin pisar turnos)
    console.log("\n[9/11] Verificando restricción de agenda de ejemplo...");
    const fechaBloqueo = formatearSoloFecha(fechaRelativaSemana(12, 18, 0));
    await RestriccionAgenda.findOrCreate({
      where: {
        motivo: "Capacitación / Congreso",
        fecha_inicio: fechaBloqueo,
        fecha_fin: fechaBloqueo,
      },
      defaults: {
        motivo: "Capacitación / Congreso",
        todo_el_dia: false,
        fecha_inicio: fechaBloqueo,
        fecha_fin: fechaBloqueo,
        hora_inicio: "18:00:00",
        hora_fin: "20:00:00",
      },
    });

    // 10. Turnos variados (atendidos, cancelados, inasistentes y programados) + Solicitudes y Cobros
    console.log("\n[10/11] Cargando turnos, prácticas, solicitudes de cobro y cobros...");
    const turnosSeed = [
      {
        pacienteIdx: 0,
        estadoId: idAtendido,
        estadoNombre: "Atendido",
        inicio: fechaRelativaSemana(-7, 9, 0),
        duracionMin: 45,
        precio_final: 15000.0,
        notas_consulta:
          "[SEED] Primera consulta y diagnóstico inicial. Se indica control en 6 meses.",
        practicas: [{ codigo: "01.01", nombreOS: "OSDE" }],
        solicitud: {
          monto_total: 15000.0,
          observaciones: "Consulta general abonada en el acto",
          cobros: [{ monto: 15000.0, metodoId: 1, obs: "Pago total en efectivo" }],
        },
      },
      {
        pacienteIdx: 1,
        estadoId: idAtendido,
        estadoNombre: "Atendido",
        inicio: fechaRelativaSemana(-6, 10, 0),
        duracionMin: 60,
        precio_final: 35000.0,
        notas_consulta:
          "[SEED] Restauración estética con resina compuesta en pieza 16.",
        practicas: [{ codigo: "03.02", nombreOS: "Swiss Medical" }],
        solicitud: {
          monto_total: 35000.0,
          observaciones: "Restauración pieza 16",
          cobros: [{ monto: 35000.0, metodoId: 2, obs: "Transferencia bancaria" }],
        },
      },
      {
        pacienteIdx: 2,
        estadoId: idAtendido,
        estadoNombre: "Atendido",
        inicio: fechaRelativaSemana(-4, 14, 0),
        duracionMin: 75,
        precio_final: 75000.0,
        notas_consulta:
          "[SEED] Tratamiento de conducto multirradicular en molar 46 sin complicaciones.",
        practicas: [{ codigo: "08.02", nombreOS: "Apross" }],
        solicitud: {
          monto_total: 75000.0,
          observaciones: "Endodoncia en cuotas acordadas",
          cobros: [{ monto: 25000.0, metodoId: 2, obs: "Entrega inicial 1/3" }],
        },
      },
      {
        pacienteIdx: 3,
        estadoId: idCancelado,
        estadoNombre: "Cancelado",
        inicio: fechaRelativaSemana(-3, 11, 0),
        duracionMin: 45,
        precio_final: 0.0,
        notas_consulta:
          "[SEED] Cancelado con 24hs de anticipación por viaje laboral del paciente.",
        practicas: [{ codigo: "02.01", nombreOS: "Particular" }],
      },
      {
        pacienteIdx: 4,
        estadoId: idInasistente,
        estadoNombre: "Inasistente",
        inicio: fechaRelativaSemana(-2, 9, 30),
        duracionMin: 45,
        precio_final: 0.0,
        notas_consulta:
          "[SEED] Paciente no se presentó ni respondió recordatorio telefónico.",
        practicas: [{ codigo: "05.01", nombreOS: "Galeno" }],
      },
      {
        pacienteIdx: 13,
        estadoId: idInasistente,
        estadoNombre: "Inasistente",
        inicio: fechaRelativaSemana(-5, 17, 0),
        duracionMin: 30,
        precio_final: 0.0,
        notas_consulta: "[SEED] Ausente sin aviso previo en control general.",
        practicas: [{ codigo: "01.01", nombreOS: "OSDE" }],
      },
      {
        pacienteIdx: 8,
        estadoId: idAtendido,
        estadoNombre: "Atendido",
        inicio: fechaRelativaSemana(0, 16, 0),
        duracionMin: 60,
        precio_final: 180000.0,
        notas_consulta:
          "[SEED] Tallado y prueba de corona de porcelana sobre zirconio.",
        practicas: [{ codigo: "10.01", nombreOS: "OSDE" }],
        solicitud: {
          monto_total: 180000.0,
          observaciones: "Prótesis fija en 3 entregas",
          cobros: [
            { monto: 60000.0, metodoId: 2, obs: "Entrega 1 - Transferencia" },
            { monto: 60000.0, metodoId: 3, obs: "Entrega 2 - Tarjeta" },
          ],
        },
      },
      {
        pacienteIdx: 9,
        estadoId: idAtendido,
        estadoNombre: "Atendido",
        inicio: fechaRelativaSemana(1, 9, 0),
        duracionMin: 45,
        precio_final: 95000.0,
        notas_consulta:
          "[SEED] Sesión clínica de blanqueamiento dental completada.",
        practicas: [{ codigo: "11.01", nombreOS: "Swiss Medical" }],
        solicitud: {
          monto_total: 95000.0,
          observaciones: "Pendiente de pago total al retirar placa",
          cobros: [],
        },
      },
      {
        pacienteIdx: 10,
        estadoId: idAtendido,
        estadoNombre: "Atendido",
        inicio: fechaRelativaSemana(2, 10, 30),
        duracionMin: 45,
        precio_final: 28000.0,
        notas_consulta:
          "[SEED] Restauración simple en premolar 24. Pendiente de generar cobro.",
        practicas: [{ codigo: "03.01", nombreOS: "Particular" }],
        // Sin SolicitudCobro para que aparezca en "Turnos atendidos sin cobro"
      },
      {
        pacienteIdx: 5,
        estadoId: idProgramado,
        estadoNombre: "Programado",
        inicio: fechaRelativaSemana(3, 15, 0),
        duracionMin: 45,
        precio_final: 33000.0,
        notas_consulta:
          "[SEED] Limpieza semestral con ultrasonido y radiografía periapical.",
        practicas: [
          { codigo: "02.01", nombreOS: "Medifé" },
          { codigo: "07.01", nombreOS: "Medifé" },
        ],
      },
      {
        pacienteIdx: 6,
        estadoId: idProgramado,
        estadoNombre: "Programado",
        inicio: fechaRelativaSemana(4, 11, 0),
        duracionMin: 60,
        precio_final: 60000.0,
        notas_consulta:
          "[SEED] Extracción quirúrgica pieza 38 con derivación previa.",
        practicas: [{ codigo: "05.02", nombreOS: "PAMI" }],
      },
      {
        pacienteIdx: 11,
        estadoId: idCancelado,
        estadoNombre: "Cancelado",
        inicio: fechaRelativaSemana(5, 10, 0),
        duracionMin: 30,
        precio_final: 0.0,
        notas_consulta:
          "[SEED] Cancelado a pedido del paciente por superposición horaria.",
        practicas: [{ codigo: "01.04", nombreOS: "Particular" }],
      },
      {
        pacienteIdx: 7,
        estadoId: idProgramado,
        estadoNombre: "Programado",
        inicio: fechaRelativaSemana(7, 9, 30),
        duracionMin: 60,
        precio_final: 65000.0,
        notas_consulta:
          "[SEED] Toma de impresiones para placa miorrelajante de descanso.",
        practicas: [{ codigo: "13.01", nombreOS: "Sancor Salud" }],
      },
      {
        pacienteIdx: 12,
        estadoId: idProgramado,
        estadoNombre: "Programado",
        inicio: fechaRelativaSemana(9, 16, 30),
        duracionMin: 60,
        precio_final: 38000.0,
        notas_consulta:
          "[SEED] Tratamiento periodontal por sector cuadrante inferior.",
        practicas: [{ codigo: "02.02", nombreOS: "Apross" }],
      },
    ];

    let turnosInsertados = 0;
    for (const t of turnosSeed) {
      const paciente = pacientesCreados[t.pacienteIdx];
      if (!paciente) continue;

      let turno = await Turno.findOne({
        where: {
          id_paciente: paciente.id_paciente,
          notas_consulta: t.notas_consulta,
        },
      });

      if (!turno) {
        const fechaFin = sumarMinutos(t.inicio, t.duracionMin);
        turno = await Turno.create({
          id_paciente: paciente.id_paciente,
          id_estado: t.estadoId,
          fecha_hora_inicio: t.inicio,
          fecha_hora_fin: fechaFin,
          precio_final: t.precio_final,
          notas_consulta: t.notas_consulta,
          activo: true,
        });
        turnosInsertados++;

        // Historial de estado
        await HistorialEstadoTurno.create({
          id_turno: turno.id_turno,
          id_estado: t.estadoId,
          fecha_hora_cambio: t.inicio,
          descripcion: `Estado registrado: ${t.estadoNombre}`,
        });

        // Prácticas asociadas al turno
        for (const pr of t.practicas) {
          const practicaReg = practicasMap[pr.codigo];
          const osReg = pr.nombreOS ? osMap[pr.nombreOS] : null;
          if (practicaReg) {
            await PracticaTurno.findOrCreate({
              where: {
                id_turno: turno.id_turno,
                id_practica: practicaReg.id_practica,
                id_obra_social: osReg ? osReg.id_obra_social : null,
              },
              defaults: {
                id_turno: turno.id_turno,
                id_practica: practicaReg.id_practica,
                id_obra_social: osReg ? osReg.id_obra_social : null,
              },
            });
          }
        }

        // Solicitud de cobro y cobros asociados (modelo actual SolicitudCobro + Cobro)
        if (t.solicitud && t.estadoId === idAtendido) {
          const sumaCobros = t.solicitud.cobros.reduce(
            (acc, c) => acc + Number(c.monto),
            0,
          );
          let estadoSolicitud = "pendiente";
          if (sumaCobros >= t.solicitud.monto_total - 0.009) {
            estadoSolicitud = "saldado";
          } else if (sumaCobros > 0) {
            estadoSolicitud = "parcial";
          }

          const solicitud = await SolicitudCobro.create({
            turno_id: turno.id_turno,
            paciente_id: paciente.id_paciente,
            monto_total: t.solicitud.monto_total,
            estado: estadoSolicitud,
            observaciones: t.solicitud.observaciones,
            created_at: t.inicio,
            updated_at: t.inicio,
          });

          for (const c of t.solicitud.cobros) {
            await Cobro.create({
              solicitud_cobro_id: solicitud.id,
              monto: c.monto,
              metodo_pago_id: c.metodoId,
              fecha_cobro: t.inicio,
              observaciones: c.obs,
              created_at: t.inicio,
            });
          }
        }
      }
    }

    // Solicitud de cobro directa sin turno (ejemplo de seña/entrega parcial en Caja)
    const pacienteSena = pacientesCreados[0];
    if (pacienteSena) {
      const existeSena = await SolicitudCobro.findOne({
        where: {
          turno_id: null,
          paciente_id: pacienteSena.id_paciente,
          observaciones: "Seña tratamiento protésico",
        },
      });
      if (!existeSena) {
        const fechaSena = fechaMesActual(4, 11, 30);
        const solSena = await SolicitudCobro.create({
          turno_id: null,
          paciente_id: pacienteSena.id_paciente,
          monto_total: 45000.0,
          estado: "parcial",
          observaciones: "Seña tratamiento protésico",
          created_at: fechaSena,
          updated_at: fechaSena,
        });
        await Cobro.create({
          solicitud_cobro_id: solSena.id,
          monto: 20000.0,
          metodo_pago_id: 1,
          fecha_cobro: fechaSena,
          observaciones: "Entrega parcial en efectivo",
          created_at: fechaSena,
        });
      }
    }

    console.log(
      `   Turnos verificados/cargados: ${turnosSeed.length} (${turnosInsertados} nuevos)`,
    );

    // 11. Gastos operativos del mes actual
    console.log("\n[11/11] Cargando gastos operativos del mes actual...");
    const gastosData = [
      {
        categoria: "Alquiler y Expensas",
        monto: 185000.0,
        concepto: "Alquiler mensual del consultorio y expensas",
        fecha_gasto: fechaMesActual(1, 10, 0),
        metodo_pago: "Transferencia",
      },
      {
        categoria: "Servicios Públicos",
        monto: 34500.0,
        concepto: "Servicio de energía eléctrica e internet",
        fecha_gasto: fechaMesActual(3, 14, 30),
        metodo_pago: "Transferencia",
      },
      {
        categoria: "Insumos Odontológicos",
        monto: 125000.0,
        concepto: "Resinas compuestas, anestesia local y guantes descartables",
        fecha_gasto: fechaMesActual(4, 11, 20),
        metodo_pago: "Tarjeta",
      },
      {
        categoria: "Laboratorio Dental",
        monto: 90000.0,
        concepto: "Confección de corona cerámica sobre zirconio",
        fecha_gasto: fechaMesActual(6, 16, 0),
        metodo_pago: "Transferencia",
      },
      {
        categoria: "Mantenimiento y Equipamiento",
        monto: 45000.0,
        concepto: "Revisión preventiva de compresor y cambio de filtros",
        fecha_gasto: fechaMesActual(8, 9, 15),
        metodo_pago: "Efectivo",
      },
      {
        categoria: "Limpieza y Desinfección",
        monto: 22000.0,
        concepto: "Detergente enzimático y retiro de residuos patógenos",
        fecha_gasto: fechaMesActual(9, 13, 0),
        metodo_pago: "Efectivo",
      },
    ];

    let gastosInsertados = 0;
    for (const g of gastosData) {
      const cat = categoriasCreadas[g.categoria];
      if (!cat) continue;

      const [, creado] = await Gasto.findOrCreate({
        where: {
          id_categoria_gasto: cat.id_categoria_gasto,
          concepto: g.concepto,
        },
        defaults: {
          id_categoria_gasto: cat.id_categoria_gasto,
          monto: g.monto,
          concepto: g.concepto,
          fecha_gasto: g.fecha_gasto,
          metodo_pago: g.metodo_pago,
          activo: true,
        },
      });
      if (creado) gastosInsertados++;
    }
    console.log(`   Gastos cargados: ${gastosInsertados} nuevos.`);

    // Resumen final
    console.log("\n--------------------------------------------------");
    console.log("Resumen actual de registros en la base de datos:");
    console.log(`   - Usuarios:              ${await Usuario.count()}`);
    console.log(`   - Obras Sociales:        ${await ObraSocial.count()}`);
    console.log(`   - Categorías de Gasto:   ${await CategoriaGasto.count()}`);
    console.log(`   - Prácticas:             ${await Practica.count()}`);
    console.log(`   - Pacientes:             ${await Paciente.count()}`);
    console.log(`   - Turnos:                ${await Turno.count()}`);
    console.log(`   - Prácticas en Turnos:   ${await PracticaTurno.count()}`);
    console.log(`   - Solicitudes de Cobro:  ${await SolicitudCobro.count()}`);
    console.log(`   - Cobros registrados:    ${await Cobro.count()}`);
    console.log(`   - Gastos:                ${await Gasto.count()}`);
    console.log("--------------------------------------------------");
    console.log("Credencial única demo para iniciar sesión:");
    console.log(`   - Email:         ${adminEmail}`);
    console.log(`   - Contraseña:    ${adminPassword}`);
    console.log(`   - PIN de acceso: ${adminPin}`);
    console.log("==================================================\n");

    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Error durante la carga de datos:", error);
    process.exit(1);
  }
}

cargarDatos();
