/* ============================================================
   api.mjs · Préstamos del laboratorio
   Actividad 10 · Reglas de la API: qué se puede pedir y qué datos se aceptan.
   servidor.mjs solo llama a este archivo cuando YA hay sesión.
   ============================================================ */

// ===== SECCIÓN 1 · MÓDULOS =====
// Las funciones que guardan y consultan los préstamos viven en datos.mjs.
import { listarPrestamos, listarHistorial, agregarPrestamo, cambiarEstado, eliminarPrestamo } from './datos.mjs';

// ===== SECCIÓN 2 · REGLAS =====
// RF02: material y alumno con 2 a 60 caracteres, sin contar los espacios externos.
const MINIMO = 2;
const MAXIMO = 60;
// NUEVO (A12) · RF04: los únicos estados permitidos (los mismos del CHECK de la tabla).
const ESTADOS = ['pendiente', 'devuelto'];

// ===== SECCIÓN 3 · FUNCIONES =====
// Responde con JSON: código de estado + el objeto convertido a texto.
// Regresa el código para que servidor.mjs lo escriba en la bitácora.
export function enviarJSON(respuesta, codigo, datos) {
    respuesta.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
    respuesta.end(JSON.stringify(datos));
    return codigo;
}

// Lee el cuerpo de la petición (lo que envió fetch) y lo convierte en objeto.
// Si el texto no es JSON válido, regresa un objeto vacío.
export async function leerJSON(peticion) {
    let texto = '';
    for await (const pedazo of peticion) {
        texto += pedazo;
    }
    try {
        return JSON.parse(texto) ?? {};
    } catch {
        return {};
    }
}

// Recorta los espacios. Si el valor no es texto (número, vacío…), regresa ''.
function limpiar(valor) {
    return typeof valor === 'string' ? valor.trim() : '';
}

// La MISMA regla que usa app.js, pero ahora la revisa el servidor (RNF02).
function textoValido(texto) {
    return texto.length >= MINIMO && texto.length <= MAXIMO;
}

function fechaValida(fecha) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        return false;
    }
    const valor = new Date(`${fecha}T00:00:00.000Z`);
    return !Number.isNaN(valor.getTime()) && valor.toISOString().slice(0, 10) === fecha;
}

// NUEVO (A12) · Lee el id de rutas como /api/prestamos/3.
// Regresa el número (3) o 0 si la ruta no trae un id válido.
function leerId(ruta) {
    const partes = ruta.split('/');                 // ['', 'api', 'prestamos', '3']
    if (partes.length !== 4 || partes[2] !== 'prestamos') {
        return 0;
    }
    const id = Number(partes[3]);                   // '3' (texto) → 3 (número)
    return Number.isInteger(id) && id > 0 ? id : 0;
}

// ===== SECCIÓN 4 · ATENDER LA API =====
// servidor.mjs llama a esta función con cada petición que empieza con /api/
export async function atenderApi(peticion, respuesta, ruta) {

    // --- 4.1 CONSULTAR: GET /api/prestamos (200) ---
    if (ruta === '/api/prestamos' && peticion.method === 'GET') {
        return enviarJSON(respuesta, 200, { prestamos: listarPrestamos() });
    }

    if (ruta === '/api/historial' && peticion.method === 'GET') {
        return enviarJSON(respuesta, 200, { movimientos: listarHistorial() });
    }

    // --- 4.2 REGISTRAR: POST /api/prestamos ---
    if (ruta === '/api/prestamos' && peticion.method === 'POST') {
        const datos = await leerJSON(peticion);
        const material = limpiar(datos.material);
        const alumno = limpiar(datos.alumno);
        const cantidad = datos.cantidad === undefined || datos.cantidad === '' ? 1 : Number(datos.cantidad);
        const fechaDevolucionPrevista = limpiar(datos.fecha_devolucion_prevista);
        const observaciones = limpiar(datos.observaciones);

        // --- 4.3 VALIDAR en el servidor (400) ---
        if (!textoValido(material) || !textoValido(alumno)) {
            return enviarJSON(respuesta, 400, {
                error: 'El servidor rechazó el préstamo: material y alumno deben tener de 2 a 60 caracteres.'
            });
        }

        if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 999) {
            return enviarJSON(respuesta, 400, { error: 'La cantidad debe ser un número entero entre 1 y 999.' });
        }
        if ((fechaDevolucionPrevista && !fechaValida(fechaDevolucionPrevista)) ||
            (datos.fecha_devolucion_prevista !== undefined && typeof datos.fecha_devolucion_prevista !== 'string') ||
            (datos.observaciones !== undefined && typeof datos.observaciones !== 'string') ||
            observaciones.length > 500) {
            return enviarJSON(respuesta, 400, {
                error: 'Revisa la fecha prevista de devolución y que las observaciones no superen 500 caracteres.'
            });
        }

        // --- 4.4 GUARDAR y confirmar (201) ---
        try {
            const prestamo = agregarPrestamo(
                material,
                alumno,
                cantidad,
                fechaDevolucionPrevista || null,
                observaciones || null
            );
            return enviarJSON(respuesta, 201, { prestamo: prestamo });
        } catch {
            // Actividad 11: la base de datos también tiene reglas (CHECK) y puede rechazar el dato.
            return enviarJSON(respuesta, 400, { error: 'La base de datos rechazó el préstamo.' });
        }
    }

    // --- 4.6 ACTUALIZAR: PATCH /api/prestamos/3 (A12) ---
    const id = leerId(ruta);
    if (id > 0 && peticion.method === 'PATCH') {
        const datos = await leerJSON(peticion);

        // Validar el estado en el servidor (400)
        if (!ESTADOS.includes(datos.estado)) {
            return enviarJSON(respuesta, 400, { error: 'El estado debe ser pendiente o devuelto.' });
        }

        // Cambiar SOLO ese registro; si no existe → 404
        const prestamo = cambiarEstado(id, datos.estado);
        if (prestamo === null) {
            return enviarJSON(respuesta, 404, { error: `No existe el préstamo ${id}.` });
        }
        return enviarJSON(respuesta, 200, { prestamo: prestamo });
    }

    // --- 4.7 ELIMINAR: DELETE /api/prestamos/3 (A12) ---
    if (id > 0 && peticion.method === 'DELETE') {
        if (!eliminarPrestamo(id)) {
            return enviarJSON(respuesta, 404, { error: `No existe el préstamo ${id}.` });
        }
        return enviarJSON(respuesta, 200, { eliminado: id });
    }

    // --- 4.5 RUTA DESCONOCIDA (404) ---
    return enviarJSON(respuesta, 404, { error: 'Esa ruta de la API no existe.' });
}
