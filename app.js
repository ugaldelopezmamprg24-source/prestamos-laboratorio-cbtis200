const elemento = (selector) => document.querySelector(selector);
const formulario = elemento('#prestamo');
const formularioEntrar = elemento('#entrar');
const registros = elemento('#registros');
const historial = elemento('#registros-historial');
const panel = elemento('#panel');
const seccionAcceso = elemento('#acceso');
const botonSalir = elemento('#salir');
const mensaje = elemento('#mensaje');
const avisoLista = elemento('#aviso-lista');
const busqueda = elemento('#buscar');
const estadoFiltro = elemento('#filtro-estado');
const fechaPrestamoDesde = elemento('#fecha-prestamo-desde');
const fechaPrestamoHasta = elemento('#fecha-prestamo-hasta');
const historialBusqueda = elemento('#buscar-historial');
const movimientoFiltro = elemento('#filtro-movimiento');
const fechaDesde = elemento('#fecha-desde');
const fechaHasta = elemento('#fecha-hasta');
const dialogoEliminar = elemento('#confirmacion-eliminar');
const toastRegion = elemento('#toast-region');

let prestamos = [];
let movimientos = [];
let prestamoParaEliminar = null;
let prestamoParaImprimir = null;
let temporizadorToast;
let vistaActual = 'dashboard';

const nombresVistas = {
  dashboard: 'Resumen general',
  captura: 'Registrar préstamo',
  lista: 'Préstamos',
  historial: 'Historial de movimientos',
  requerimientos: 'Requerimientos'
};

const nombresMovimientos = {
  prestamo_registrado: 'Préstamo registrado',
  devolucion: 'Devolución registrada',
  reactivado: 'Préstamo reactivado',
  eliminado: 'Registro eliminado'
};

function mostrarMensaje(destino, texto, tipo = '') {
  destino.textContent = texto;
  destino.className = tipo ? `inline-message ${tipo}` : 'inline-message';
}

function notificar(texto, tipo = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${tipo}`;
  toast.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  const icono = document.createElement('span');
  icono.className = 'toast-icon';
  icono.setAttribute('aria-hidden', 'true');
  icono.textContent = tipo === 'error' ? '!' : '✓';
  const contenido = document.createElement('span');
  contenido.textContent = texto;
  toast.append(icono, contenido);
  toastRegion.replaceChildren(toast);
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => {
    toast.classList.add('toast-leaving');
    setTimeout(() => toast.remove(), 220);
  }, 3600);
}

async function pedir(metodo, ruta, datos) {
  const opciones = { method: metodo, headers: { 'Content-Type': 'application/json' } };
  if (datos !== undefined) {
    opciones.body = JSON.stringify(datos);
  }
  const respuesta = await fetch(ruta, opciones);
  let cuerpo;
  try {
    cuerpo = await respuesta.json();
  } catch (error) {
    throw new Error('El servidor devolvió una respuesta no válida.');
  }
  return { codigo: respuesta.status, cuerpo };
}

function cerrarSesion() {
  prestamos = [];
  movimientos = [];
  mostrarSesion(false);
  mostrarMensaje(elemento('#aviso-acceso'), 'Tu sesión terminó. Vuelve a iniciar sesión.', 'error');
}

function comprobarSesion(resultado) {
  if (resultado.codigo !== 401) {
    return false;
  }
  cerrarSesion();
  return true;
}

function mostrarSesion(activa) {
  seccionAcceso.hidden = activa;
  panel.hidden = !activa;
  botonSalir.hidden = !activa;
}

function cambiarVista(vista, actualizarDireccion = true) {
  if (!nombresVistas[vista]) {
    vista = 'dashboard';
  }
  vistaActual = vista;
  document.querySelectorAll('.view-panel').forEach((panelVista) => {
    const activa = panelVista.id === `vista-${vista}`;
    panelVista.hidden = !activa;
    panelVista.classList.toggle('active', activa);
  });
  document.querySelectorAll('#menu-principal [data-view]').forEach((enlace) => {
    const activa = enlace.dataset.view === vista;
    enlace.classList.toggle('active', activa);
    if (activa) {
      enlace.setAttribute('aria-current', 'page');
    } else {
      enlace.removeAttribute('aria-current');
    }
  });
  elemento('#titulo-vista').textContent = nombresVistas[vista];
  if (actualizarDireccion && location.hash !== `#${vista}`) {
    history.pushState(null, '', `#${vista}`);
  }
  if (vista === 'requerimientos') {
    cargarRequerimientos();
  }
  if (vista === 'historial' && !panel.hidden) {
    cargarDatos().catch((error) => notificar(error.message, 'error'));
  }
}

async function cargarRequerimientos() {
  const contenido = elemento('#contenido-requisitos');
  if (contenido.dataset.cargado === 'true' || contenido.dataset.cargando === 'true') {
    return;
  }
  contenido.dataset.cargando = 'true';
  try {
    const respuesta = await fetch('/requerimientos.html');
    if (!respuesta.ok) {
      throw new Error('No se pudo cargar el apartado de requerimientos.');
    }
    const pagina = new DOMParser().parseFromString(await respuesta.text(), 'text/html');
    const documento = pagina.querySelector('main .requirements-card');
    if (!documento) {
      throw new Error('El documento de requerimientos no contiene información.');
    }
    const fragmento = document.createDocumentFragment();
    for (const hijo of documento.children) {
      const clon = document.importNode(hijo, true);
      if (clon.matches('a[href="index.html"]')) {
        clon.setAttribute('href', '#dashboard');
        clon.dataset.view = 'dashboard';
      }
      if (clon.matches('h1')) {
        const titulo = document.createElement('h2');
        titulo.className = 'requirements-document-title';
        titulo.textContent = clon.textContent;
        fragmento.append(titulo);
        continue;
      }
      fragmento.append(clon);
    }
    contenido.replaceChildren(fragmento);
    contenido.dataset.cargado = 'true';
  } catch (error) {
    contenido.replaceChildren();
    const aviso = document.createElement('p');
    aviso.className = 'inline-message error';
    aviso.textContent = error.message;
    contenido.append(aviso);
  } finally {
    delete contenido.dataset.cargando;
  }
}

function textoCelda(texto, clase = '') {
  const celda = document.createElement('td');
  celda.textContent = texto;
  if (clase) {
    celda.className = clase;
  }
  return celda;
}

function formatearFecha(fecha) {
  if (!fecha) {
    return 'Fecha no disponible';
  }
  const valor = new Date(fecha);
  if (Number.isNaN(valor.getTime())) {
    return 'Fecha no disponible';
  }
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(valor);
}

function formatearFechaDia(fecha) {
  if (!fecha) {
    return 'No especificada';
  }
  const valor = new Date(`${fecha}T00:00:00`);
  if (Number.isNaN(valor.getTime())) {
    return 'No especificada';
  }
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(valor);
}

function crearEstado(estado) {
  const insignia = document.createElement('span');
  insignia.className = `status-badge status-${estado}`;
  insignia.textContent = estado === 'devuelto' ? 'Devuelto' : 'Por devolver';
  return insignia;
}

function crearBoton(texto, clase, etiqueta, accion) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = clase;
  boton.textContent = texto;
  boton.setAttribute('aria-label', etiqueta);
  boton.addEventListener('click', accion);
  return boton;
}

function renderizarPrestamos() {
  const visibles = obtenerPrestamosVisibles();
  registros.replaceChildren();
  for (const prestamo of visibles) {
    const fila = document.createElement('tr');
    fila.append(
      textoCelda(prestamo.material, 'material-cell'),
      textoCelda(prestamo.alumno),
      textoCelda(formatearFecha(prestamo.creado_en)),
      (() => {
        const celda = document.createElement('td');
        celda.append(crearEstado(prestamo.estado));
        return celda;
      })()
    );
    const celdaAcciones = document.createElement('td');
    const acciones = document.createElement('div');
    acciones.className = 'row-actions';
    acciones.append(crearBoton('Ver', 'table-action', `Ver préstamo de ${prestamo.material}`, () => verDetalle(prestamo)));
    acciones.append(crearBoton(
      prestamo.estado === 'pendiente' ? 'Devolver' : 'Reactivar',
      'table-action table-action-primary',
      prestamo.estado === 'pendiente' ? `Registrar devolución de ${prestamo.material}` : `Reactivar préstamo de ${prestamo.material}`,
      () => alternarEstado(prestamo)
    ));
    acciones.append(crearBoton('Eliminar', 'table-action table-action-danger', `Eliminar préstamo de ${prestamo.material}`, () => confirmarEliminacion(prestamo)));
    celdaAcciones.append(acciones);
    fila.append(celdaAcciones);
    registros.append(fila);
  }
  elemento('#total').textContent = `${visibles.length} de ${prestamos.length} registros`;
  elemento('#prestamos-vacios').hidden = visibles.length > 0;
  elemento('#prestamos-vacios').classList.toggle('filtered-empty', prestamos.length > 0);
}

function obtenerPrestamosVisibles() {
  const query = busqueda.value.trim().toLocaleLowerCase('es-MX');
  const estado = estadoFiltro.value;
  const desde = fechaPrestamoDesde.value ? new Date(`${fechaPrestamoDesde.value}T00:00:00`) : null;
  const hasta = fechaPrestamoHasta.value ? new Date(`${fechaPrestamoHasta.value}T23:59:59.999`) : null;
  return prestamos.filter((prestamo) =>
    (!estado || prestamo.estado === estado) &&
    `${prestamo.material} ${prestamo.alumno}`.toLocaleLowerCase('es-MX').includes(query) &&
    (!desde || new Date(prestamo.creado_en) >= desde) &&
    (!hasta || new Date(prestamo.creado_en) <= hasta)
  );
}

function renderizarHistorial() {
  const visibles = obtenerMovimientosVisibles();
  historial.replaceChildren();
  for (const movimiento of visibles) {
    const fila = document.createElement('tr');
    const tipoCelda = textoCelda(nombresMovimientos[movimiento.tipo] || 'Movimiento', 'movement-cell');
    fila.append(
      tipoCelda,
      textoCelda(movimiento.material, 'material-cell'),
      textoCelda(movimiento.alumno),
      (() => {
        const celda = document.createElement('td');
        celda.append(crearEstado(movimiento.estado));
        return celda;
      })(),
      textoCelda(formatearFecha(movimiento.fecha), 'date-cell')
    );
    historial.append(fila);
  }
  elemento('#total-historial').textContent = `${visibles.length} movimientos`;
  elemento('#historial-vacio').hidden = visibles.length > 0;
  elemento('#historial-vacio').classList.toggle('filtered-empty', movimientos.length > 0);
}

function obtenerMovimientosVisibles() {
  const query = historialBusqueda.value.trim().toLocaleLowerCase('es-MX');
  const tipo = movimientoFiltro.value;
  const desde = fechaDesde.value ? new Date(`${fechaDesde.value}T00:00:00`) : null;
  const hasta = fechaHasta.value ? new Date(`${fechaHasta.value}T23:59:59.999`) : null;
  return movimientos.filter((movimiento) => {
    const fecha = new Date(movimiento.fecha);
    return (!tipo || movimiento.tipo === tipo) &&
      `${movimiento.material} ${movimiento.alumno}`.toLocaleLowerCase('es-MX').includes(query) &&
      (!desde || fecha >= desde) &&
      (!hasta || fecha <= hasta);
  });
}

function renderizarDashboard() {
  const pendientes = prestamos.filter((prestamo) => prestamo.estado === 'pendiente').length;
  const devueltos = prestamos.filter((prestamo) => prestamo.estado === 'devuelto').length;
  const materiales = new Set(prestamos.map((prestamo) => prestamo.material.toLocaleLowerCase('es-MX'))).size;
  elemento('#kpi-total').textContent = prestamos.length;
  elemento('#kpi-pendientes').textContent = pendientes;
  elemento('#kpi-devueltos').textContent = devueltos;
  elemento('#kpi-materiales').textContent = materiales;

  const recientes = elemento('#recientes');
  recientes.replaceChildren();
  for (const prestamo of prestamos.slice(0, 5)) {
    const fila = document.createElement('tr');
    const estado = document.createElement('td');
    estado.append(crearEstado(prestamo.estado));
    fila.append(textoCelda(prestamo.material, 'material-cell'), textoCelda(prestamo.alumno), estado);
    recientes.append(fila);
  }
  elemento('#recientes-vacio').hidden = prestamos.length > 0;

  const actividad = elemento('#actividad-reciente');
  actividad.replaceChildren();
  for (const movimiento of movimientos.slice(0, 5)) {
    const entrada = document.createElement('li');
    const marca = document.createElement('span');
    marca.className = `activity-mark movement-${movimiento.tipo}`;
    marca.setAttribute('aria-hidden', 'true');
    marca.textContent = movimiento.tipo === 'devolucion' ? '✓' : movimiento.tipo === 'eliminado' ? '−' : '＋';
    const descripcion = document.createElement('div');
    const titulo = document.createElement('strong');
    titulo.textContent = nombresMovimientos[movimiento.tipo] || 'Movimiento';
    const detalle = document.createElement('span');
    detalle.textContent = `${movimiento.material} · ${movimiento.alumno}`;
    const fecha = document.createElement('time');
    fecha.dateTime = movimiento.fecha;
    fecha.textContent = formatearFecha(movimiento.fecha);
    descripcion.append(titulo, detalle, fecha);
    entrada.append(marca, descripcion);
    actividad.append(entrada);
  }
  elemento('#actividad-vacia').hidden = movimientos.length > 0;
}

function renderizar() {
  renderizarPrestamos();
  renderizarHistorial();
  renderizarDashboard();
}

async function cargarDatos() {
  const [resultadoPrestamos, resultadoHistorial] = await Promise.all([
    pedir('GET', '/api/prestamos'),
    pedir('GET', '/api/historial')
  ]);
  if (comprobarSesion(resultadoPrestamos) || comprobarSesion(resultadoHistorial)) {
    return;
  }
  if (resultadoPrestamos.codigo !== 200 || resultadoHistorial.codigo !== 200) {
    throw new Error(resultadoPrestamos.cuerpo.error || resultadoHistorial.cuerpo.error || 'No se pudieron cargar los registros.');
  }
  prestamos = resultadoPrestamos.cuerpo.prestamos;
  movimientos = resultadoHistorial.cuerpo.movimientos;
  renderizar();
}

function mostrarConfirmacionPrestamo(prestamo) {
  prestamoParaImprimir = prestamo;
  elemento('#success-material').textContent = prestamo.material;
  elemento('#success-alumno').textContent = prestamo.alumno;
  elemento('#success-cantidad').textContent = prestamo.cantidad ?? 'No indicada';
  elemento('#success-devolucion').textContent = formatearFechaDia(prestamo.fecha_devolucion_prevista);
  elemento('#confirmacion-prestamo').showModal();
}

function verDetalle(prestamo) {
  prestamoParaImprimir = prestamo;
  const detalle = elemento('#detalle-contenido');
  detalle.replaceChildren();
  const campos = [
    ['Material o equipo', prestamo.material],
    ['Alumno o responsable', prestamo.alumno],
    ['Cantidad', prestamo.cantidad ?? 'No indicada'],
    ['Estado', prestamo.estado === 'devuelto' ? 'Devuelto' : 'Por devolver'],
    ['Fecha del préstamo', formatearFecha(prestamo.creado_en)],
    ['Devolución prevista', formatearFechaDia(prestamo.fecha_devolucion_prevista)],
    ['Observaciones', prestamo.observaciones || 'Sin observaciones']
  ];
  for (const [etiqueta, valor] of campos) {
    const termino = document.createElement('dt');
    const descripcion = document.createElement('dd');
    termino.textContent = etiqueta;
    descripcion.textContent = valor;
    detalle.append(termino, descripcion);
  }
  elemento('#detalle-prestamo').showModal();
}

async function alternarEstado(prestamo) {
  const estado = prestamo.estado === 'pendiente' ? 'devuelto' : 'pendiente';
  try {
    const resultado = await pedir('PATCH', `/api/prestamos/${prestamo.id}`, { estado });
    if (comprobarSesion(resultado)) {
      return;
    }
    if (resultado.codigo !== 200) {
      throw new Error(resultado.cuerpo.error || 'No se pudo actualizar el préstamo.');
    }
    await cargarDatos();
    notificar(estado === 'devuelto' ? 'Devolución registrada. El movimiento quedó guardado en el historial.' : 'Préstamo reactivado. El cambio quedó guardado en el historial.');
    mostrarMensaje(avisoLista, '');
  } catch (error) {
    notificar(error.message, 'error');
  }
}

function confirmarEliminacion(prestamo) {
  prestamoParaEliminar = prestamo;
  elemento('#delete-description').textContent = `${prestamo.material} · ${prestamo.alumno}`;
  dialogoEliminar.showModal();
}

async function eliminarPrestamo() {
  if (!prestamoParaEliminar) {
    return;
  }
  const prestamo = prestamoParaEliminar;
  elemento('#confirmar-eliminar').disabled = true;
  try {
    const resultado = await pedir('DELETE', `/api/prestamos/${prestamo.id}`);
    if (comprobarSesion(resultado)) {
      dialogoEliminar.close();
      return;
    }
    if (resultado.codigo !== 200) {
      throw new Error(resultado.cuerpo.error || 'No se pudo eliminar el préstamo.');
    }
    dialogoEliminar.close();
    prestamoParaEliminar = null;
    await cargarDatos();
    notificar('Registro eliminado; el historial conserva sus datos.');
  } catch (error) {
    notificar(error.message, 'error');
  } finally {
    elemento('#confirmar-eliminar').disabled = false;
  }
}

function exportarCSV() {
  const encabezados = ['ID', 'Material', 'Alumno o responsable', 'Cantidad', 'Fecha del préstamo', 'Devolución prevista', 'Estado', 'Observaciones'];
  const filas = obtenerPrestamosVisibles().map((prestamo) => [
    prestamo.id,
    prestamo.material,
    prestamo.alumno,
    prestamo.cantidad ?? '',
    prestamo.creado_en || '',
    prestamo.fecha_devolucion_prevista || '',
    prestamo.estado === 'devuelto' ? 'Devuelto' : 'Por devolver',
    prestamo.observaciones || ''
  ]);
  const escapar = (valor) => `"${String(valor).replaceAll('"', '""')}"`;
  const contenido = '\uFEFF' + [encabezados, ...filas].map((fila) => fila.map(escapar).join(',')).join('\r\n');
  const archivo = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
  const enlace = document.createElement('a');
  const url = URL.createObjectURL(archivo);
  enlace.href = url;
  enlace.download = `prestamos-laboratorio-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notificar('Los préstamos filtrados se exportaron a CSV.');
}

function celdaExcel(valor, tipo = 'texto', etiqueta = valor) {
  return { valor, tipo, etiqueta: String(etiqueta ?? '') };
}

function escaparXml(valor) {
  return String(valor).replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;'
  })[caracter]);
}

function columnaExcel(numero) {
  let columna = '';
  while (numero > 0) {
    const resto = (numero - 1) % 26;
    columna = String.fromCharCode(65 + resto) + columna;
    numero = Math.floor((numero - 1) / 26);
  }
  return columna;
}

function serialExcel(valor, soloFecha) {
  const fecha = new Date(soloFecha ? `${valor}T00:00:00` : valor);
  if (Number.isNaN(fecha.getTime())) {
    return null;
  }
  const milisegundos = Date.UTC(
    fecha.getFullYear(), fecha.getMonth(), fecha.getDate(),
    soloFecha ? 0 : fecha.getHours(),
    soloFecha ? 0 : fecha.getMinutes(),
    soloFecha ? 0 : fecha.getSeconds()
  );
  return milisegundos / 86400000 + 25569;
}

const tablaCRC32 = (() => {
  const tabla = new Uint32Array(256);
  for (let indice = 0; indice < tabla.length; indice += 1) {
    let valor = indice;
    for (let bit = 0; bit < 8; bit += 1) {
      valor = valor & 1 ? 0xedb88320 ^ (valor >>> 1) : valor >>> 1;
    }
    tabla[indice] = valor >>> 0;
  }
  return tabla;
})();

function crc32(bytes) {
  let valor = 0xffffffff;
  for (const byte of bytes) {
    valor = tablaCRC32[(valor ^ byte) & 0xff] ^ (valor >>> 8);
  }
  return (valor ^ 0xffffffff) >>> 0;
}

function unirBytes(partes) {
  const longitud = partes.reduce((total, parte) => total + parte.length, 0);
  const resultado = new Uint8Array(longitud);
  let desplazamiento = 0;
  for (const parte of partes) {
    resultado.set(parte, desplazamiento);
    desplazamiento += parte.length;
  }
  return resultado;
}

function crearZipSinCompresion(archivos) {
  const codificador = new TextEncoder();
  const locales = [];
  const centrales = [];
  let desplazamiento = 0;
  const ahora = new Date();
  const horaDOS = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | Math.floor(ahora.getSeconds() / 2);
  const fechaDOS = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();

  for (const archivo of archivos) {
    const nombre = codificador.encode(archivo.nombre);
    const contenido = codificador.encode(archivo.contenido);
    const checksum = crc32(contenido);
    const local = new Uint8Array(30 + nombre.length);
    const vistaLocal = new DataView(local.buffer);
    vistaLocal.setUint32(0, 0x04034b50, true);
    vistaLocal.setUint16(4, 20, true);
    vistaLocal.setUint16(6, 0x0800, true);
    vistaLocal.setUint16(8, 0, true);
    vistaLocal.setUint16(10, horaDOS, true);
    vistaLocal.setUint16(12, fechaDOS, true);
    vistaLocal.setUint32(14, checksum, true);
    vistaLocal.setUint32(18, contenido.length, true);
    vistaLocal.setUint32(22, contenido.length, true);
    vistaLocal.setUint16(26, nombre.length, true);
    vistaLocal.setUint16(28, 0, true);
    local.set(nombre, 30);
    locales.push(local, contenido);

    const central = new Uint8Array(46 + nombre.length);
    const vistaCentral = new DataView(central.buffer);
    vistaCentral.setUint32(0, 0x02014b50, true);
    vistaCentral.setUint16(4, 20, true);
    vistaCentral.setUint16(6, 20, true);
    vistaCentral.setUint16(8, 0x0800, true);
    vistaCentral.setUint16(10, 0, true);
    vistaCentral.setUint16(12, horaDOS, true);
    vistaCentral.setUint16(14, fechaDOS, true);
    vistaCentral.setUint32(16, checksum, true);
    vistaCentral.setUint32(20, contenido.length, true);
    vistaCentral.setUint32(24, contenido.length, true);
    vistaCentral.setUint16(28, nombre.length, true);
    vistaCentral.setUint16(30, 0, true);
    vistaCentral.setUint16(32, 0, true);
    vistaCentral.setUint16(34, 0, true);
    vistaCentral.setUint16(36, 0, true);
    vistaCentral.setUint32(38, 0, true);
    vistaCentral.setUint32(42, desplazamiento, true);
    central.set(nombre, 46);
    centrales.push(central);
    desplazamiento += local.length + contenido.length;
  }

  const directorio = unirBytes(centrales);
  const cierre = new Uint8Array(22);
  const vistaCierre = new DataView(cierre.buffer);
  vistaCierre.setUint32(0, 0x06054b50, true);
  vistaCierre.setUint16(4, 0, true);
  vistaCierre.setUint16(6, 0, true);
  vistaCierre.setUint16(8, archivos.length, true);
  vistaCierre.setUint16(10, archivos.length, true);
  vistaCierre.setUint32(12, directorio.length, true);
  vistaCierre.setUint32(16, desplazamiento, true);
  vistaCierre.setUint16(20, 0, true);
  return unirBytes([...locales, directorio, cierre]);
}

function xmlCeldaExcel(celda, referencia, esEncabezado = false) {
  const tipo = celda?.tipo || 'texto';
  const valor = celda?.valor ?? '';
  if (tipo === 'numero' && Number.isFinite(Number(valor))) {
    return `<c r="${referencia}"><v>${Number(valor)}</v></c>`;
  }
  if (tipo === 'fecha' || tipo === 'fecha-hora') {
    const serial = serialExcel(valor, tipo === 'fecha');
    if (serial !== null) {
      return `<c r="${referencia}" s="${tipo === 'fecha' ? 2 : 1}"><v>${serial}</v></c>`;
    }
  }
  const etiqueta = esEncabezado ? valor : (celda?.etiqueta ?? valor);
  return `<c r="${referencia}" t="inlineStr"${esEncabezado ? ' s="3"' : ''}><is><t xml:space="preserve">${escaparXml(etiqueta)}</t></is></c>`;
}

function crearLibroExcel(nombreHoja, encabezados, registros) {
  const filas = [
    encabezados.map((valor) => celdaExcel(valor)),
    ...registros.map((fila) => fila.map((celda) => celda && typeof celda === 'object' && 'valor' in celda ? celda : celdaExcel(celda)))
  ];
  const referencias = filas.map((fila, indiceFila) =>
    `<row r="${indiceFila + 1}">${fila.map((celda, indiceColumna) =>
      xmlCeldaExcel(celda, `${columnaExcel(indiceColumna + 1)}${indiceFila + 1}`, indiceFila === 0)
    ).join('')}</row>`
  ).join('');
  const cantidadColumnas = encabezados.length;
  const ultimoRango = `${columnaExcel(cantidadColumnas)}${filas.length}`;
  const anchos = encabezados.map((titulo, indice) => {
    const mayor = filas.slice(1).reduce((ancho, fila) => {
      const celda = fila[indice];
      const texto = celda?.etiqueta ?? celda?.valor ?? celda ?? '';
      return Math.max(ancho, String(texto).length);
    }, String(titulo).length);
    return `<col min="${indice + 1}" max="${indice + 1}" width="${Math.min(42, Math.max(12, mayor + 2))}" customWidth="1"/>`;
  }).join('');

  const archivos = [
    {
      nombre: '[Content_Types].xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>'
    },
    {
      nombre: '_rels/.rels',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'
    },
    {
      nombre: 'xl/workbook.xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets><sheet name="${escaparXml(nombreHoja)}" sheetId="1" r:id="rId1"/></sheets></workbook>`
    },
    {
      nombre: 'xl/_rels/workbook.xml.rels',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>'
    },
    {
      nombre: 'xl/styles.xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF101B33"/><bgColor indexed="64"/></patternFill></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
        '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
        '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    },
    {
      nombre: 'xl/worksheets/sheet1.xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
        `<cols>${anchos}</cols><sheetData>${referencias}</sheetData><autoFilter ref="A1:${ultimoRango}"/></worksheet>`
    }
  ];
  return crearZipSinCompresion(archivos);
}

function descargarExcel(nombreHoja, nombreArchivo, encabezados, filas) {
  const contenido = crearLibroExcel(nombreHoja, encabezados, filas);
  const archivo = new Blob([contenido], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const enlace = document.createElement('a');
  const url = URL.createObjectURL(archivo);
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fechaParaExcel(valor, soloFecha = false) {
  return valor ? celdaExcel(valor, soloFecha ? 'fecha' : 'fecha-hora', soloFecha ? formatearFechaDia(valor) : formatearFecha(valor)) : celdaExcel('No registrada');
}

function exportarPrestamosExcel() {
  try {
    const filas = obtenerPrestamosVisibles().map((prestamo) => [
      celdaExcel(prestamo.id, 'numero'),
      prestamo.material,
      prestamo.alumno,
      prestamo.cantidad === null ? 'No indicada' : celdaExcel(prestamo.cantidad, 'numero'),
      fechaParaExcel(prestamo.creado_en),
      fechaParaExcel(prestamo.fecha_devolucion_prevista, true),
      prestamo.estado === 'devuelto' ? 'Devuelto' : 'Por devolver',
      prestamo.observaciones || '—'
    ]);
    descargarExcel(
      'Préstamos',
      `prestamos-laboratorio-${new Date().toISOString().slice(0, 10)}.xlsx`,
      ['ID', 'Material', 'Responsable', 'Cantidad', 'Fecha del préstamo', 'Devolución prevista', 'Estado', 'Observaciones'],
      filas
    );
    notificar(`Se exportaron ${filas.length} préstamos filtrados a Excel.`);
  } catch (error) {
    notificar(`No se pudo generar el archivo Excel: ${error.message}`, 'error');
  }
}

function exportarHistorialExcel() {
  try {
    const filas = obtenerMovimientosVisibles().map((movimiento) => [
      celdaExcel(movimiento.id, 'numero'),
      celdaExcel(movimiento.prestamo_id, 'numero'),
      nombresMovimientos[movimiento.tipo] || 'Movimiento',
      movimiento.material,
      movimiento.alumno,
      movimiento.cantidad === null ? 'No indicada' : celdaExcel(movimiento.cantidad, 'numero'),
      movimiento.estado === 'devuelto' ? 'Devuelto' : 'Por devolver',
      fechaParaExcel(movimiento.fecha),
      fechaParaExcel(movimiento.fecha_devolucion_prevista, true),
      movimiento.observaciones || '—'
    ]);
    descargarExcel(
      'Historial',
      `historial-prestamos-${new Date().toISOString().slice(0, 10)}.xlsx`,
      ['ID movimiento', 'ID préstamo', 'Movimiento', 'Material', 'Responsable', 'Cantidad', 'Estado', 'Fecha y hora', 'Devolución prevista', 'Observaciones'],
      filas
    );
    notificar(`Se exportaron ${filas.length} movimientos filtrados a Excel.`);
  } catch (error) {
    notificar(`No se pudo generar el archivo Excel: ${error.message}`, 'error');
  }
}

function agregarCelda(parent, etiqueta, texto) {
  const celda = document.createElement(etiqueta);
  celda.textContent = String(texto ?? '');
  parent.append(celda);
  return celda;
}

function prepararReporte(titulo, descripcion, encabezados, filas, filtros) {
  const raiz = elemento('#print-root');
  raiz.replaceChildren();
  const cabecera = document.createElement('header');
  cabecera.className = 'print-heading';
  agregarCelda(cabecera, 'p', 'PRÉSTAMOS DE LABORATORIO · LABCONTROL');
  agregarCelda(cabecera, 'h1', titulo);
  agregarCelda(cabecera, 'p', descripcion);
  agregarCelda(cabecera, 'p', `Generado: ${formatearFecha(new Date().toISOString())}`);
  raiz.append(cabecera);
  if (filtros) {
    const resumen = document.createElement('p');
    resumen.className = 'print-filters';
    resumen.textContent = filtros;
    raiz.append(resumen);
  }
  const tabla = document.createElement('table');
  tabla.className = 'print-table';
  const thead = document.createElement('thead');
  const filaTitulos = document.createElement('tr');
  encabezados.forEach((tituloColumna) => agregarCelda(filaTitulos, 'th', tituloColumna));
  thead.append(filaTitulos);
  tabla.append(thead);
  const tbody = document.createElement('tbody');
  for (const fila of filas) {
    const filaTabla = document.createElement('tr');
    fila.forEach((valor) => agregarCelda(filaTabla, 'td', valor));
    tbody.append(filaTabla);
  }
  tabla.append(tbody);
  raiz.append(tabla);
  if (filas.length === 0) {
    agregarCelda(raiz, 'p', 'No hay registros que coincidan con los filtros seleccionados.');
  }
  agregarCelda(raiz, 'footer', 'Documento generado desde el sistema administrativo del laboratorio.');
}

function filtrosPrestamos() {
  return [
    busqueda.value.trim() ? `Búsqueda: ${busqueda.value.trim()}` : '',
    estadoFiltro.value ? `Estado: ${estadoFiltro.value === 'devuelto' ? 'Devuelto' : 'Por devolver'}` : '',
    fechaPrestamoDesde.value ? `Desde: ${formatearFechaDia(fechaPrestamoDesde.value)}` : '',
    fechaPrestamoHasta.value ? `Hasta: ${formatearFechaDia(fechaPrestamoHasta.value)}` : ''
  ].filter(Boolean).join(' · ') || 'Filtros: ninguno';
}

function filtrosHistorial() {
  return [
    historialBusqueda.value.trim() ? `Búsqueda: ${historialBusqueda.value.trim()}` : '',
    movimientoFiltro.value ? `Movimiento: ${nombresMovimientos[movimientoFiltro.value] || 'Todos'}` : '',
    fechaDesde.value ? `Desde: ${formatearFechaDia(fechaDesde.value)}` : '',
    fechaHasta.value ? `Hasta: ${formatearFechaDia(fechaHasta.value)}` : ''
  ].filter(Boolean).join(' · ') || 'Filtros: ninguno';
}

function imprimirPrestamos() {
  const filas = obtenerPrestamosVisibles().map((prestamo) => [
    prestamo.material,
    prestamo.alumno,
    prestamo.cantidad ?? 'No indicada',
    formatearFecha(prestamo.creado_en),
    formatearFechaDia(prestamo.fecha_devolucion_prevista),
    prestamo.estado === 'devuelto' ? 'Devuelto' : 'Por devolver',
    prestamo.observaciones || '—'
  ]);
  prepararReporte(
    'Reporte de préstamos',
    `${filas.length} registros incluidos`,
    ['Material', 'Responsable', 'Cantidad', 'Fecha del préstamo', 'Devolución prevista', 'Estado', 'Observaciones'],
    filas,
    filtrosPrestamos()
  );
  window.print();
}

function imprimirHistorial() {
  const filas = obtenerMovimientosVisibles().map((movimiento) => [
    nombresMovimientos[movimiento.tipo] || 'Movimiento',
    movimiento.material,
    movimiento.alumno,
    movimiento.cantidad ?? 'No indicada',
    movimiento.estado === 'devuelto' ? 'Devuelto' : 'Por devolver',
    formatearFecha(movimiento.fecha),
    movimiento.observaciones || '—'
  ]);
  prepararReporte(
    'Historial de movimientos',
    `${filas.length} movimientos incluidos`,
    ['Movimiento', 'Material', 'Responsable', 'Cantidad', 'Estado', 'Fecha y hora', 'Observaciones'],
    filas,
    filtrosHistorial()
  );
  window.print();
}

function imprimirComprobante(prestamo) {
  if (!prestamo) {
    notificar('Selecciona un préstamo para imprimir su comprobante.', 'error');
    return;
  }
  const raiz = elemento('#print-root');
  raiz.replaceChildren();
  const cabecera = document.createElement('header');
  cabecera.className = 'print-heading';
  agregarCelda(cabecera, 'p', 'PRÉSTAMOS DE LABORATORIO · LABCONTROL');
  agregarCelda(cabecera, 'h1', 'Comprobante de préstamo');
  agregarCelda(cabecera, 'p', `Folio ${prestamo.id} · ${formatearFecha(prestamo.creado_en)}`);
  raiz.append(cabecera);
  const tabla = document.createElement('table');
  tabla.className = 'print-receipt';
  const tbody = document.createElement('tbody');
  [
    ['Responsable', prestamo.alumno],
    ['Equipo o material', prestamo.material],
    ['Cantidad', prestamo.cantidad ?? 'No indicada'],
    ['Fecha del préstamo', formatearFecha(prestamo.creado_en)],
    ['Fecha prevista de devolución', formatearFechaDia(prestamo.fecha_devolucion_prevista)],
    ['Estado', prestamo.estado === 'devuelto' ? 'Devuelto' : 'Por devolver'],
    ['Observaciones', prestamo.observaciones || 'Sin observaciones']
  ].forEach(([etiqueta, valor]) => {
    const fila = document.createElement('tr');
    agregarCelda(fila, 'th', etiqueta);
    agregarCelda(fila, 'td', valor);
    tbody.append(fila);
  });
  tabla.append(tbody);
  raiz.append(tabla);
  agregarCelda(raiz, 'p', 'Este comprobante refleja la información guardada en el sistema al momento de imprimir.');
  window.print();
}

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (!formulario.reportValidity()) {
    mostrarMensaje(mensaje, 'Revisa los campos obligatorios y sus longitudes.', 'error');
    return;
  }
  const datos = new FormData(formulario);
  const material = String(datos.get('material')).trim();
  const alumno = String(datos.get('alumno')).trim();
  const cantidad = Number(datos.get('cantidad'));
  const fechaDevolucionPrevista = String(datos.get('fecha_devolucion_prevista') || '');
  const observaciones = String(datos.get('observaciones') || '').trim();
  if (material.length < 2 || material.length > 60 || alumno.length < 2 || alumno.length > 60) {
    mostrarMensaje(mensaje, 'Material y responsable deben tener entre 2 y 60 caracteres, sin contar espacios externos.', 'error');
    return;
  }
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 999 || observaciones.length > 500) {
    mostrarMensaje(mensaje, 'Indica una cantidad entera entre 1 y 999 y observaciones de hasta 500 caracteres.', 'error');
    return;
  }
  const boton = elemento('#guardar');
  boton.disabled = true;
  boton.classList.add('is-loading');
  try {
    const resultado = await pedir('POST', '/api/prestamos', {
      material,
      alumno,
      cantidad,
      fecha_devolucion_prevista: fechaDevolucionPrevista,
      observaciones
    });
    if (comprobarSesion(resultado)) {
      return;
    }
    if (resultado.codigo !== 201) {
      throw new Error(resultado.cuerpo.error || 'No se pudo guardar el préstamo.');
    }
    formulario.reset();
    mostrarMensaje(mensaje, '');
    mostrarConfirmacionPrestamo(resultado.cuerpo.prestamo);
    try {
      await cargarDatos();
    } catch (error) {
      notificar('El préstamo se guardó, pero no se pudo actualizar la vista. Vuelve a cargar los datos.', 'error');
    }
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
    notificar(error.message, 'error');
  } finally {
    boton.disabled = false;
    boton.classList.remove('is-loading');
  }
});

formularioEntrar.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const boton = formularioEntrar.querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    const datos = new FormData(formularioEntrar);
    const resultado = await pedir('POST', '/api/entrar', { clave: datos.get('clave') });
    formularioEntrar.reset();
    if (resultado.codigo !== 200) {
      throw new Error(resultado.cuerpo.error || 'No se pudo iniciar sesión.');
    }
    mostrarMensaje(elemento('#aviso-acceso'), '');
    mostrarSesion(true);
    cambiarVista('dashboard');
    await cargarDatos();
  } catch (error) {
    mostrarMensaje(elemento('#aviso-acceso'), error.message, 'error');
  } finally {
    boton.disabled = false;
  }
});

botonSalir.addEventListener('click', async () => {
  botonSalir.disabled = true;
  try {
    const resultado = await pedir('POST', '/api/salir');
    if (resultado.codigo !== 200) {
      throw new Error(resultado.cuerpo.error || 'No se pudo cerrar la sesión.');
    }
    formularioEntrar.reset();
    mostrarSesion(false);
    mostrarMensaje(elemento('#aviso-acceso'), 'Sesión cerrada correctamente.', 'success');
  } catch (error) {
    notificar(error.message, 'error');
  } finally {
    botonSalir.disabled = false;
  }
});

document.addEventListener('click', (evento) => {
  const control = evento.target.closest('[data-view], [data-go], [data-close-dialog]');
  if (!control) {
    return;
  }
  if (control.dataset.closeDialog) {
    elemento(`#${control.dataset.closeDialog}`).close();
    return;
  }
  const vista = control.dataset.view || control.dataset.go;
  if (!vista) {
    return;
  }
  evento.preventDefault();
  cambiarVista(vista);
  if (control.closest('#menu-principal')) {
    document.querySelector('.sidebar').classList.remove('sidebar-open');
  }
});

elemento('#confirmar-eliminar').addEventListener('click', eliminarPrestamo);
elemento('#imprimir-confirmacion').addEventListener('click', () => {
  elemento('#confirmacion-prestamo').close();
  imprimirComprobante(prestamoParaImprimir);
});
elemento('#imprimir-detalle').addEventListener('click', () => {
  elemento('#detalle-prestamo').close();
  imprimirComprobante(prestamoParaImprimir);
});
elemento('#ver-prestamo').addEventListener('click', () => {
  elemento('#confirmacion-prestamo').close();
  cambiarVista('lista');
});
elemento('#exportar').addEventListener('click', exportarCSV);
elemento('#exportar-excel').addEventListener('click', exportarPrestamosExcel);
elemento('#exportar-historial-excel').addEventListener('click', exportarHistorialExcel);
elemento('#imprimir-lista').addEventListener('click', imprimirPrestamos);
elemento('#imprimir-historial').addEventListener('click', imprimirHistorial);
busqueda.addEventListener('input', renderizarPrestamos);
[estadoFiltro, fechaPrestamoDesde, fechaPrestamoHasta].forEach((control) => {
  control.addEventListener('input', renderizarPrestamos);
  control.addEventListener('change', renderizarPrestamos);
});
[historialBusqueda, movimientoFiltro, fechaDesde, fechaHasta].forEach((control) => {
  control.addEventListener('input', renderizarHistorial);
  control.addEventListener('change', renderizarHistorial);
});
document.querySelectorAll('dialog').forEach((dialogo) => {
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) {
      dialogo.close();
    }
  });
});
elemento('#fecha-hoy').textContent = new Intl.DateTimeFormat('es-MX', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric'
}).format(new Date());
window.addEventListener('popstate', () => cambiarVista(location.hash.slice(1), false));

async function iniciar() {
  cambiarVista(location.hash.slice(1) || 'dashboard', false);
  try {
    const resultado = await pedir('GET', '/api/sesion');
    mostrarSesion(resultado.codigo === 200 && resultado.cuerpo.activa);
    if (resultado.codigo === 200 && resultado.cuerpo.activa) {
      await cargarDatos();
    }
  } catch (error) {
    mostrarSesion(false);
    mostrarMensaje(elemento('#aviso-acceso'), `No se pudo conectar con el servidor: ${error.message}`, 'error');
  }
}

iniciar();
