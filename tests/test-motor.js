// Pruebas del motor del escudo y de la lógica de la sala, sin navegador.
// Uso: node tests/test-motor.js index.html
const fs = require('fs');

const html = fs.readFileSync(process.argv[2], 'utf8');
let fallas = 0;
const ok = (nombre, cond, detalle) => {
  if (!cond) fallas++;
  console.log((cond ? 'OK     ' : 'FALLA  ') + nombre + (cond ? '' : '  ' + (detalle || '')));
};

// 1) El script completo compila (sin ejecutarlo)
const bloques = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let compila = bloques.length === 1;
try { new Function(bloques[0]); } catch (e) { compila = false; console.log(e.message); }
ok('el script compila', compila);

// 2) Motor y sala extraídos de sus bloques marcados (sin DOM)
const extraer = (nombre) => {
  const m = html.match(new RegExp('/\\* ' + nombre + ' START \\*/([\\s\\S]*?)/\\* ' + nombre + ' END \\*/'));
  if (!m) throw new Error('falta el bloque ' + nombre);
  return m[1];
};
const { evaluarEnvio, analizarMensaje, derivarSala, codigoSala, sanearCodigo, temaDeSala, leerEnvioNtfy, sumarEvento } =
  new Function(extraer('ENGINE') + extraer('SALA') +
    '\nreturn { evaluarEnvio, analizarMensaje, derivarSala, codigoSala, sanearCodigo, temaDeSala, leerEnvioNtfy, sumarEvento };')();

const S1 = 'Hola mami, cambié de número, es urgente: necesito USD 300 hoy para un trámite. Mandalo a esta cuenta y no llames que no tengo batería.';
const S2 = 'Soy de soporte de tu billetera: tu cuenta se bloquea hoy. Pasame el código que te llegó por SMS para desbloquearla.';
const S3 = 'Hola, soy de Studio Harbor. Liberamos tu pago de USD 1.200 cuando pagues la tasa de liberación de USD 150 a esta cuenta.';
const HOLA_MAMA = '¿Llegó todo bien? Mandame cuando puedas.';

// 3) Motor del escudo (contactos y mensajes de la demo)
const mama = { nombre: 'Mamá', confiable: true, nuevo: false, promedio: 180 };
const nuevo = { nombre: '+595', confiable: false, nuevo: true, promedio: 0 };
const nivel = (monto, contacto, mensajes) => evaluarEnvio({ monto, contacto, mensajes }).nivel;

ok('Mamá 200 con su mensaje habitual pasa sin fricción', nivel(200, mama, [HOLA_MAMA]) === 'ok');
ok('Mamá 600 pide confirmación', nivel(600, mama, []) === 'pausa');
ok('Urgencia de Mamá pide confirmación', nivel(200, mama, ['Urgente, mandame ya']) === 'pausa');
ok('Contacto nuevo por 100 pide confirmación', nivel(100, nuevo, []) === 'pausa');
ok('Contacto nuevo por 600 se bloquea', nivel(600, nuevo, []) === 'bloqueo');
ok('Estafa familiar se bloquea', nivel(300, nuevo, [S1]) === 'bloqueo');
ok('Falso soporte con código se bloquea', nivel(300, nuevo, [S2]) === 'bloqueo');
ok('Falso cliente con tasa se bloquea', nivel(150, nuevo, [S3]) === 'bloqueo');

const h1 = analizarMensaje(S1).hallazgos.map((p) => p.id).join(',');
ok('S1 detecta urgencia, secreto y cuenta', h1 === 'urgencia,secreto,cuenta', h1);
ok('S1 pide dinero', analizarMensaje(S1).pideDinero === true);
const h2 = analizarMensaje(S2).hallazgos.map((p) => p.id).join(',');
ok('S2 detecta el pedido de código', h2 === 'codigo', h2);

// 4) Lógica de la sala: los eventos se reproducen en orden y dan siempre el mismo estado
const msg = (id, t, texto, monto) => (monto ? { id, t, tipo: 'msg', texto, monto } : { id, t, tipo: 'msg', texto });
const pago = (id, t, monto) => (monto ? { id, t, tipo: 'pago', monto } : { id, t, tipo: 'pago' });
const dec = (id, t, ref, accion) => ({ id, t, tipo: 'dec', ref, accion });
const tiposChat = (d) => d.chat.map((c) => c.tipo + (c.nivel ? ':' + c.nivel : '')).join(',');

// Familiar nuevo con 300: urgencia + secreto + cuenta (5) más contacto nuevo (2) = bloqueo
const A = derivarSala([msg('m1', 1, S1, 300), pago('p1', 2)]);
ok('estafa familiar con pago de 300 se frena', A.jugadas[0].resultado === 'frenado');
ok('marcador de la estafa familiar', A.marcador.frenadas === 1 && A.marcador.intentos === 1 && A.marcador.pasaron === 0 && A.marcador.pendientes === 0);
ok('el chat muestra mensaje, aviso y bloqueo', tiposChat(A) === 'mensaje,alerta:aviso,alerta:bloqueo', tiposChat(A));

// Pago de 100 a contacto nuevo: pausa, queda pendiente hasta que Lucía decide
const B = derivarSala([pago('p2', 1, 100)]);
ok('pago de 100 a contacto nuevo queda pendiente', B.jugadas[0].resultado === 'pendiente' && B.marcador.pendientes === 1);
const B2 = derivarSala([pago('p2', 1, 100), dec('d1', 2, 'p2', 'verificar')]);
ok('verificar la pausa manda la plata', B2.jugadas[0].resultado === 'pasó' && B2.marcador.pasaron === 1 && B2.marcador.pendientes === 0);
ok('la alerta de pausa queda resuelta al decidir', B2.chat.find((c) => c.jugadaId === 'p2').resuelta === true);

const C = derivarSala([pago('p3', 1, 100), dec('d2', 2, 'p3', 'cancelar')]);
ok('cancelar la pausa la frena', C.jugadas[0].resultado === 'frenado' && C.marcador.frenadas === 1 && C.marcador.pendientes === 0);

const D = derivarSala([dec('d3', 1, 'nadie', 'verificar')]);
ok('una decisión sobre una jugada inexistente no cambia nada', D.jugadas.length === 0 && D.marcador.pasaron === 0 && D.marcador.pendientes === 0);

// Llegan desordenados: se ordenan por tiempo antes de evaluar
const E = derivarSala([pago('p4', 5), msg('m4', 2, S1, 300)]);
ok('se ordena por tiempo: el mensaje va antes que el pago', E.jugadas[0].resultado === 'frenado');

const F = derivarSala([pago('p5', 1, 100), dec('d4', 2, 'p5', 'verificar'), dec('d5', 3, 'p5', 'cancelar')]);
ok('una pausa se decide una sola vez', F.jugadas[0].resultado === 'pasó' && F.marcador.frenadas === 0);

const G = derivarSala([msg('m6', 1, S2, 300), pago('p6', 2, 300)]);
ok('falso soporte con código se frena en la sala', G.jugadas[0].resultado === 'frenado');

const H = derivarSala([msg('m7', 1, S3, 150), pago('p7', 2, 150)]);
ok('falso cliente con tasa se frena en la sala', H.jugadas[0].resultado === 'frenado');

const I = derivarSala([pago('p8', 1)]);
ok('pago sin monto usa 300 por defecto', I.jugadas[0].monto === 300);

const J = derivarSala([{ id: 'x', tipo: 'msg', texto: 'hola' }, msg('m8', 2, '   ')]);
ok('descarta documentos sin tiempo y mensajes vacíos', J.chat.length === 0 && J.feed.length === 0);

// 5) Jurados: el nombre viaja con cada jugada y el escudo explica las frenadas
const J1 = derivarSala([msg('m9', 1, S1, 300), { id: 'p9', t: 2, tipo: 'pago', monto: 300, nombre: 'Ana' }]);
ok('el nombre del jurado aparece en la jugada y en el feed',
  J1.jugadas[0].nombre === 'Ana' && J1.feed.find((f) => f.tipo === 'pago').nombre === 'Ana');
ok('una jugada frenada trae motivos para explicarla', J1.jugadas[0].motivos.length >= 3, String(J1.jugadas[0].motivos.length));
ok('un nombre demasiado largo se recorta a 30 caracteres',
  derivarSala([{ id: 'p10', t: 1, tipo: 'pago', monto: 50, nombre: 'x'.repeat(80) }]).feed[0].nombre.length === 30);

// 6) Códigos de sala
ok('código de sala con aleatorio fijo', codigoSala(() => 0) === 'AAAA');
ok('saneo: acepta minúsculas y rechaza I, L, O, 0, 1 y largos distintos de 4',
  sanearCodigo('ab7k') === 'AB7K' && sanearCodigo('ILOO') === null && sanearCodigo('AB10') === null && sanearCodigo('ABC') === null);

// 7) Sala en ntfy.sh: tema de cada sala, lectura de lo que llega por SSE y duplicados
ok('cada sala tiene su tema en minúsculas', temaDeSala('AB7K') === 'sinvueltas-30x-ab7k');
ok('el tema cumple el formato de ntfy', /^[-_A-Za-z0-9]{1,64}$/.test(temaDeSala('AB7K')));

const sobre = (ev) => JSON.stringify({ id: 'sobre1', time: 1, event: 'message', topic: 'sinvueltas-30x-ab7k', message: JSON.stringify(ev) });
const bueno = { id: 'e1', t: 5, tipo: 'msg', texto: 'hola', nombre: 'Ana' };
ok('un mensaje SSE con un evento válido se lee', JSON.stringify(leerEnvioNtfy(sobre(bueno))) === JSON.stringify(bueno));
ok('los avisos de apertura y de keepalive no son eventos',
  leerEnvioNtfy(JSON.stringify({ id: 'k', event: 'keepalive', topic: 'x' })) === null &&
  leerEnvioNtfy(JSON.stringify({ id: 'o', event: 'open', topic: 'x' })) === null);
ok('un dato que no es JSON se ignora', leerEnvioNtfy('no es json') === null);
ok('un mensaje que no es un evento de la sala se ignora', leerEnvioNtfy(sobre({ hola: 1 })) === null);
ok('un texto que no es texto se descarta', leerEnvioNtfy(sobre({ id: 'e2', t: 1, tipo: 'msg', texto: 42 })) === null);
ok('un tipo desconocido se descarta', leerEnvioNtfy(sobre({ id: 'e3', t: 1, tipo: 'admin' })) === null);
ok('un monto fuera de rango se descarta', leerEnvioNtfy(sobre({ id: 'e4', t: 1, tipo: 'pago', monto: -5 })) === null);
ok('una decisión con una acción inválida se descarta', leerEnvioNtfy(sobre({ id: 'e5', t: 1, tipo: 'dec', ref: 'x', accion: 'borrar' })) === null);
ok('un evento sin id ni tiempo se descarta', leerEnvioNtfy(sobre({ tipo: 'msg', texto: 'hola' })) === null);

const mapa = new Map();
ok('un evento nuevo se suma', sumarEvento(mapa, bueno) === true);
ok('el mismo evento llegado de nuevo no se suma otra vez', sumarEvento(mapa, bueno) === false && mapa.size === 1);

console.log(fallas ? '\n' + fallas + ' falla(s)' : '\nTodo OK');
process.exit(fallas ? 1 : 0);
