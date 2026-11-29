const url = 'http://127.0.0.1:3000/api/sesion';

console.log('Servidor comprobando disponibilidad en http://localhost:3000');

let response;
try {
  response = await fetch(url, { signal: AbortSignal.timeout(2000) });
} catch (error) {
  if (error.cause?.code !== 'ECONNREFUSED') {
    throw error;
  }
}

if (response) {
  if (!response.ok) {
    throw new Error(`El puerto 3000 respondió con HTTP ${response.status}.`);
  }

  const estado = await response.json();
  if (typeof estado.activa !== 'boolean') {
    throw new Error('El servicio del puerto 3000 no parece ser la API de préstamos.');
  }

  console.log('Servidor listo en http://localhost:3000');
  console.log('El servidor de préstamos ya estaba en ejecución.');
} else {
  await import('../servidor.mjs');
}
