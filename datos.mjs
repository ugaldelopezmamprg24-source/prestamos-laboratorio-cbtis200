/* ============================================================
   datos.mjs · Persistencia SQLite de préstamos y movimientos.
   ============================================================ */

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const CARPETA_DATOS = path.join(import.meta.dirname, 'datos');
mkdirSync(CARPETA_DATOS, { recursive: true });

const db = new DatabaseSync(path.join(CARPETA_DATOS, 'prestamos.sqlite'));

db.exec(`
    CREATE TABLE IF NOT EXISTS prestamos (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        material TEXT NOT NULL CHECK (length(material) BETWEEN 2 AND 60),
        alumno   TEXT NOT NULL CHECK (length(alumno) BETWEEN 2 AND 60),
        estado   TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'devuelto')),
        cantidad INTEGER CHECK (cantidad BETWEEN 1 AND 999),
        fecha_devolucion_prevista TEXT,
        observaciones TEXT CHECK (observaciones IS NULL OR length(observaciones) <= 500)
    );
    CREATE TABLE IF NOT EXISTS historial (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        prestamo_id    INTEGER NOT NULL,
        tipo           TEXT NOT NULL CHECK (tipo IN ('prestamo_registrado', 'devolucion', 'reactivado', 'eliminado')),
        material       TEXT NOT NULL,
        alumno         TEXT NOT NULL,
        estado         TEXT NOT NULL,
        fecha          TEXT NOT NULL,
        cantidad       INTEGER CHECK (cantidad BETWEEN 1 AND 999),
        fecha_devolucion_prevista TEXT,
        observaciones  TEXT
    );
`);

const columnasPrestamos = db.prepare('PRAGMA table_info(prestamos)').all();
const migracionesPrestamos = [
    ['creado_en', 'TEXT'],
    ['cantidad', 'INTEGER CHECK (cantidad BETWEEN 1 AND 999)'],
    ['fecha_devolucion_prevista', 'TEXT'],
    ['observaciones', 'TEXT CHECK (observaciones IS NULL OR length(observaciones) <= 500)']
];
for (const [nombre, tipo] of migracionesPrestamos) {
    if (!columnasPrestamos.some((columna) => columna.name === nombre)) {
        db.exec(`ALTER TABLE prestamos ADD COLUMN ${nombre} ${tipo}`);
    }
}

const columnasHistorial = db.prepare('PRAGMA table_info(historial)').all();
for (const [nombre, tipo] of [
    ['cantidad', 'INTEGER CHECK (cantidad BETWEEN 1 AND 999)'],
    ['fecha_devolucion_prevista', 'TEXT'],
    ['observaciones', 'TEXT']
]) {
    if (!columnasHistorial.some((columna) => columna.name === nombre)) {
        db.exec(`ALTER TABLE historial ADD COLUMN ${nombre} ${tipo}`);
    }
}

const CAMPOS_PRESTAMO = 'id, material, alumno, estado, creado_en, cantidad, fecha_devolucion_prevista, observaciones';
const CAMPOS_HISTORIAL = 'id, prestamo_id, tipo, material, alumno, estado, fecha, cantidad, fecha_devolucion_prevista, observaciones';
const consultaListar = db.prepare(`SELECT ${CAMPOS_PRESTAMO} FROM prestamos ORDER BY id DESC`);
const consultaInsertar = db.prepare(`
    INSERT INTO prestamos (material, alumno, creado_en, cantidad, fecha_devolucion_prevista, observaciones)
    VALUES (?, ?, ?, ?, ?, ?)
`);
const consultaPorId = db.prepare(`SELECT ${CAMPOS_PRESTAMO} FROM prestamos WHERE id = ?`);
const consultaCambiarEstado = db.prepare('UPDATE prestamos SET estado = ? WHERE id = ?');
const consultaEliminar = db.prepare('DELETE FROM prestamos WHERE id = ?');
const consultaHistorial = db.prepare(`SELECT ${CAMPOS_HISTORIAL} FROM historial ORDER BY id DESC`);
const consultaInsertarMovimiento = db.prepare(`
    INSERT INTO historial (prestamo_id, tipo, material, alumno, estado, fecha, cantidad, fecha_devolucion_prevista, observaciones)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const consultaPorIdMovimiento = db.prepare(`SELECT ${CAMPOS_HISTORIAL} FROM historial WHERE id = ?`);

function guardarMovimiento(prestamo, tipo) {
    const resultado = consultaInsertarMovimiento.run(
        prestamo.id,
        tipo,
        prestamo.material,
        prestamo.alumno,
        prestamo.estado,
        new Date().toISOString(),
        prestamo.cantidad,
        prestamo.fecha_devolucion_prevista,
        prestamo.observaciones
    );
    return consultaPorIdMovimiento.get(resultado.lastInsertRowid);
}

export function listarPrestamos() {
    return consultaListar.all();
}

export function listarHistorial() {
    return consultaHistorial.all();
}

export function agregarPrestamo(material, alumno, cantidad, fechaDevolucionPrevista, observaciones) {
    db.exec('BEGIN');
    try {
        const resultado = consultaInsertar.run(
            material,
            alumno,
            new Date().toISOString(),
            cantidad,
            fechaDevolucionPrevista,
            observaciones
        );
        const prestamo = consultaPorId.get(resultado.lastInsertRowid);
        guardarMovimiento(prestamo, 'prestamo_registrado');
        db.exec('COMMIT');
        return prestamo;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

export function cambiarEstado(id, estado) {
    const existente = consultaPorId.get(id);
    if (!existente) {
        return null;
    }
    if (existente.estado === estado) {
        return existente;
    }

    db.exec('BEGIN');
    try {
        consultaCambiarEstado.run(estado, id);
        const actualizado = consultaPorId.get(id);
        guardarMovimiento(actualizado, estado === 'devuelto' ? 'devolucion' : 'reactivado');
        db.exec('COMMIT');
        return actualizado;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

export function eliminarPrestamo(id) {
    const existente = consultaPorId.get(id);
    if (!existente) {
        return false;
    }

    db.exec('BEGIN');
    try {
        guardarMovimiento(existente, 'eliminado');
        consultaEliminar.run(id);
        db.exec('COMMIT');
        return true;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}
