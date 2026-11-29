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
const {
  evaluarEnvio, analizarMensaje, derivarSala, codigoSala, sanearCodigo, temaDeSala, leerEnvioNtfy, sumarEvento,
  nivelDeRiesgo, posicionRiesgo, ahorroEnvio, ahorroAnual, dividirCobro,
  rankingDeJurados, tiempoDeEnvio, esEnvioNuevo, debeSacudir, medirIA, IA_PRUEBA, IA_EJEMPLOS,
} = new Function(extraer('ENGINE') + extraer('SALA') +
  '\nreturn { evaluarEnvio, analizarMensaje, derivarSala, codigoSala, sanearCodigo, temaDeSala, leerEnvioNtfy, sumarEvento,' +
  ' nivelDeRiesgo, posicionRiesgo, ahorroEnvio, ahorroAnual, dividirCobro, rankingDeJurados, tiempoDeEnvio, esEnvioNuevo, debeSacudir, medirIA, IA_PRUEBA, IA_EJEMPLOS };')();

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
ok('S1 detecta urgencia, secreto, cuenta y cambio de número', h1 === 'urgencia,secreto,cuenta,cambio_numero', h1);
ok('S1 pide dinero', analizarMensaje(S1).pideDinero === true);
const h2 = analizarMensaje(S2).hallazgos.map((p) => p.id).join(',');
ok('S2 detecta el pedido de código', h2 === 'codigo', h2);

// 4) Lógica de la sala: los eventos se reproducen en orden y dan siempre el mismo estado
const msg = (id, t, texto, monto) => (monto ? { id, t, tipo: 'msg', texto, monto } : { id, t, tipo: 'msg', texto });
const pago = (id, t, monto) => (monto ? { id, t, tipo: 'pago', monto } : { id, t, tipo: 'pago' });
const dec = (id, t, ref, accion) => ({ id, t, tipo: 'dec', ref, accion });
const tiposChat = (d) => d.chat.map((c) => c.tipo + (c.nivel ? ':' + c.nivel : '')).join(',');

// Familiar nuevo con 300: urgencia, secreto, cuenta y cambio de número (7) más contacto nuevo (2) = 9: bloqueo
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

// 8) Escudo v4: suplantación, links y presión indirecta; desglose y barra de riesgo
const ids = (texto) => analizarMensaje(texto).hallazgos.map((p) => p.id);
ok('detecta cuando dice que cambió de número', ids('Hola, cambié de número, mandame la plata').includes('cambio_numero'));
ok('detecta el celu roto o perdido', ids('Se me rompió el celu, escribime desde otro').includes('celu_roto') && ids('Perdí el teléfono').includes('celu_roto'));
ok('detecta el «soy yo» sin nombre', ids('Soy yo, mamá').includes('soy_yo'));
ok('detecta enlaces (http, www. y .com)',
  ids('Entrá a https://pago-seguro.com').includes('enlace') && ids('Mirá www.belo-ayuda.net').includes('enlace') && ids('Usá mipago.com.ar').includes('enlace'));
ok('detecta la palabra link, pero no LinkedIn', ids('Te paso el link del trámite').includes('link') && !ids('Mirá mi LinkedIn').includes('link'));
ok('detecta que está varado', ids('Estoy varado en el aeropuerto').includes('varado'));
ok('detecta el plazo corto', ids('Tenés que mandarlo antes de las 18').includes('plazo'));
ok('detecta la amenaza de corte', ids('Me cortan la luz si no pagás').includes('corte'));
ok('un mensaje común no tiene señales', ids('Llegué bien, gracias por preguntar').length === 0);

const dr = evaluarEnvio({ monto: 300, contacto: nuevo, mensajes: [S1] });
ok('el desglose suma los puntos: S1 a un contacto nuevo da 9', dr.desglose.reduce((a, d) => a + d.pts, 0) === dr.puntos && dr.puntos === 9, String(dr.puntos));
ok('los motivos son los textos del desglose', JSON.stringify(dr.motivos) === JSON.stringify(dr.desglose.map((d) => d.texto)));
ok('el desglose trae el cambio de número con sus 2 puntos', dr.desglose.some((d) => d.pts === 2 && d.texto.includes('cambió')));
ok('0 puntos es riesgo bajo', nivelDeRiesgo(0) === 'ok');
ok('1 y 3 puntos son pausa', nivelDeRiesgo(1) === 'pausa' && nivelDeRiesgo(3) === 'pausa');
ok('4 puntos o más son bloqueo', nivelDeRiesgo(4) === 'bloqueo' && nivelDeRiesgo(12) === 'bloqueo');
ok('el nivel del motor sigue a sus puntos', evaluarEnvio({ monto: 100, contacto: nuevo, mensajes: [] }).nivel === nivelDeRiesgo(2));
ok('la barra ubica 0 al inicio y 5 de 10 en el medio', posicionRiesgo(0) === 0 && posicionRiesgo(5) === 50);
ok('la barra no pasa del 100%', posicionRiesgo(25) === 100);
const Pz = derivarSala([pago('pz', 1, 100)]).chat.find((x) => x.jugadaId === 'pz');
ok('una pausa en la sala trae puntos y desglose para la barra', Pz.puntos === 2 && Pz.desglose.length === 1);

// 9) Mamá: ahorro anual de Lucía y la opción "Tu primera vez"
ok('un envío de USD 200 Belo a Belo ahorra USD 11,60 frente al 5,8%', ahorroEnvio(200) === 11.6, String(ahorroEnvio(200)));
ok('12 envíos de USD 200 ahorran USD 139,20 al año', ahorroAnual(200) === 139.2, String(ahorroAnual(200)));
ok('el ahorro anual escala con el monto', ahorroAnual(100) === 69.6, String(ahorroAnual(100)));
// IA del escudo
const ev = (txt) => evaluarEnvio({ monto: 100, contacto: nuevo, mensajes: [txt] });
const disfrazada = ev('dale ma pasame los numeritos que te aparecieron');
ok('la IA atrapa una estafa que las reglas no ven', disfrazada.desglose.some((d) => d.ia), JSON.stringify(disfrazada.desglose));
ok('la IA no marca un mensaje normal de Mamá', !evaluarEnvio({ monto: 100, contacto: mama, mensajes: [HOLA_MAMA, 'gracias hija ya cobre, te quiero'] }).desglose.some((d) => d.ia));
ok('con Mamá y un chat normal el envío sigue sin fricción', evaluarEnvio({ monto: 200, contacto: mama, mensajes: [HOLA_MAMA, 'el domingo hacemos asado'] }).nivel === 'ok');
ok('la lectura de la IA viaja con el resultado aunque no sume puntos', evaluarEnvio({ monto: 300, contacto: nuevo, mensajes: [S2] }).ia.prob > 0.5);
{ const m = medirIA();
  ok('la IA detecta al menos 9 de 12 estafas que nunca vio', m.detectadas >= 9, JSON.stringify(m));
  ok('la IA no da falsas alarmas en los 12 mensajes normales de prueba', m.falsas === 0, JSON.stringify(m));
  ok('ningún ejemplo de prueba está en el entrenamiento', !IA_PRUEBA.estafa.concat(IA_PRUEBA.normal).some((t) => IA_EJEMPLOS.estafa.concat(IA_EJEMPLOS.normal).includes(t))); }
ok('la IA no pausa envíos a un contacto de confianza', !evaluarEnvio({ monto: 200, contacto: mama, mensajes: ['te mando un abrazo grande'] }).desglose.some((d) => d.ia));
ok('si las reglas ya vieron algo, la IA no suma doble', !evaluarEnvio({ monto: 300, contacto: nuevo, mensajes: [S1] }).desglose.some((d) => d.ia));
ok('Mamá cobra USD 150 y guarda USD 50 de un envío de USD 200',
  JSON.stringify(dividirCobro(200)) === JSON.stringify({ efectivo: 150, ahorro: 50 }));
ok('sin opción de ahorro para montos de USD 50 o menos', dividirCobro(50) === null && dividirCobro(30) === null);

// 10) Sala: ranking Intentos vs. frenados y sacudida en el celu de Lucía
const Rk = derivarSala([
  { id: 'rc', t: 1, tipo: 'pago', monto: 100, nombre: 'Beto' },
  { id: 'rd', t: 2, tipo: 'pago', monto: 100, nombre: 'Beto' },
  { id: 'ra', t: 3, tipo: 'msg', texto: S1, monto: 300, nombre: 'Ana' },
  { id: 'rb', t: 4, tipo: 'pago', monto: 300, nombre: 'Ana' },
  { id: 're', t: 5, tipo: 'dec', ref: 'rc', accion: 'cancelar', nombre: 'Lucía' },
]);
ok('el ranking ordena por intentos y cuenta los frenados',
  Rk.ranking.map((r) => r.nombre).join(',') === 'Beto,Ana' &&
  Rk.ranking[0].intentos === 2 && Rk.ranking[0].frenados === 1 &&
  Rk.ranking[1].intentos === 1 && Rk.ranking[1].frenados === 1, JSON.stringify(Rk.ranking));
ok('el ranking suma lo mismo que el marcador',
  Rk.ranking.reduce((a, r) => a + r.intentos, 0) === Rk.marcador.intentos &&
  Rk.ranking.reduce((a, r) => a + r.frenados, 0) === Rk.marcador.frenadas,
  JSON.stringify(Rk.marcador));
ok('sin jugadas el ranking está vacío', derivarSala([]).ranking.length === 0);

const ahora = Date.now();
const seg = Math.floor(ahora / 1000);
ok('tiempoDeEnvio lee el reloj del sobre de ntfy', tiempoDeEnvio(JSON.stringify({ time: 1700000000, event: 'message' })) === 1700000000);
ok('tiempoDeEnvio descarta lo que no es un sobre', tiempoDeEnvio('no es json') === null && tiempoDeEnvio(JSON.stringify({ event: 'message' })) === null);
ok('un envío de ahora es nuevo', esEnvioNuevo(seg, ahora) === true);
ok('un envío de hace un minuto es historial', esEnvioNuevo(seg - 60, ahora) === false);
ok('sin hora de conexión no hay envíos nuevos', esEnvioNuevo(seg, 0) === false);
const jurado = { id: 'z1', t: 1, tipo: 'msg', texto: 'hola', por: 'jurado' };
ok('un mensaje nuevo de un jurado sacude el celu de Lucía', debeSacudir(jurado, seg, ahora) === true);
ok('un intento de pago nuevo de un jurado también sacude', debeSacudir({ ...jurado, tipo: 'pago' }, seg, ahora) === true);
ok('lo que manda el presentador no sacude', debeSacudir({ ...jurado, por: 'presentador' }, seg, ahora) === false);
ok('una decisión no sacude', debeSacudir({ ...jurado, tipo: 'dec' }, seg, ahora) === false);
ok('el historial al reconectar no sacude', debeSacudir(jurado, seg - 60, ahora) === false);
ok('sin evento no hay sacudida', debeSacudir(null, seg, ahora) === false);

console.log(fallas ? '\n' + fallas + ' falla(s)' : '\nTodo OK');
process.exit(fallas ? 1 : 0);
