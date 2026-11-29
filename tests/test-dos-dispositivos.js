// Prueba de dos dispositivos (y un tercero tardío) con un ntfy.sh simulado en memoria. No usa la red.
// Uso: node tests/test-dos-dispositivos.js [ruta/a/index.html]   (por defecto, el index.html del repo)
const { JSDOM, VirtualConsole } = require('jsdom');
const { TextEncoder } = require('util');
const fs = require('fs');
const path = require('path');

const RUTA = process.argv[2] || path.join(__dirname, '..', 'index.html');
const HTML = fs.readFileSync(RUTA, 'utf8');
const BASE = 'https://valentinodiaz0509.github.io/sinvueltas/';
const errores = [];
let fallas = 0;
const ok = (nombre, cond, detalle) => {
  if (!cond) fallas++;
  console.log((cond ? 'OK     ' : 'FALLA  ') + nombre + (cond ? '' : '  ' + (detalle || '')));
};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- ntfy.sh simulado, con los mismos nombres de campos que la API real ----
const temas = new Map();
const temaSim = (n) => {
  if (!temas.has(n)) temas.set(n, { mensajes: [], suscriptores: new Set() });
  return temas.get(n);
};
let secuencia = 0;
function publicar(nombreTema, cuerpo) {
  const t = temaSim(nombreTema);
  const sobre = { id: 'msg' + (++secuencia), time: Math.floor(Date.now() / 1000), event: 'message', topic: nombreTema, message: cuerpo };
  t.mensajes.push(sobre);
  for (const s of [...t.suscriptores]) s.recibir(sobre);
}

const fetchSim = { fallar: false };
async function fetchNtfy(url, opts = {}) {
  if (fetchSim.fallar) { fetchSim.fallar = false; throw new TypeError('Failed to fetch'); }
  const m = /^https:\/\/ntfy\.sh\/([^/?]+)$/.exec(url);
  if (!m || opts.method !== 'POST') return { ok: false, status: 404 };
  publicar(m[1], String(opts.body));
  return { ok: true, status: 200 };
}

const instancias = [];
class EventSourceSim {
  constructor(url) {
    const m = /^https:\/\/ntfy\.sh\/([^/]+)\/sse\?since=(.+)$/.exec(url);
    if (!m) throw new Error('URL de ntfy inesperada: ' + url);
    this.url = url;
    this.tema = m[1];
    this.desde = m[2];
    this.readyState = 0;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.pendientes = [];
    this.suscriptor = { recibir: (sobre) => this.entregar(sobre) };
    instancias.push(this);
    setTimeout(() => this.abrir(), 0);
  }
  entregar(sobre) {
    if (this.readyState === 2) return;
    if (this.readyState !== 1) { this.pendientes.push(sobre); return; }
    if (this.onmessage) this.onmessage({ data: JSON.stringify(sobre) });
  }
  abrir() {
    if (this.readyState === 2) return;
    this.readyState = 1;
    const t = temaSim(this.tema);
    t.suscriptores.add(this.suscriptor);
    if (this.onopen) this.onopen({});
    if (this.desde === 'all') for (const s of [...t.mensajes]) this.entregar(s);
    for (const s of this.pendientes.splice(0)) this.entregar(s);
  }
  close() {
    this.readyState = 2;
    temaSim(this.tema).suscriptores.delete(this.suscriptor);
  }
}
EventSourceSim.CONNECTING = 0;
EventSourceSim.OPEN = 1;
EventSourceSim.CLOSED = 2;

function abrirDispositivo(url) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errores.push(String(e && e.message ? e.message : e)));
  const dom = new JSDOM(HTML, {
    url,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(win) {
      win.EventSource = EventSourceSim;
      win.fetch = fetchNtfy;
      win.TextEncoder = TextEncoder;
      win.qrcode = () => ({
        addData() {},
        make() {},
        createDataURL() { return 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; },
      });
    },
  });
  return dom.window;
}

const $ = (w, sel) => w.document.querySelector(sel);
const txt = (w, sel) => (($(w, sel) || {}).textContent || '').trim();
const boton = (w, sel, t) => [...w.document.querySelectorAll(sel)].find((b) => b.textContent.trim() === t);
const botonQue = (w, sel, inicio) => [...w.document.querySelectorAll(sel)].find((b) => b.textContent.trim().startsWith(inicio));
// Filas del ranking como texto ("Ana: 1 intento · 0 frenados"); el mensaje de "todavía no hay" no cuenta.
const filas = (w) => [...w.document.querySelectorAll('#ranking li:not(.vacio)')].map((li) =>
  li.querySelector('.rk-nombre').textContent + ': ' + li.querySelector('.rk-cifras').textContent);
const sacudido = (w) => $(w, '#telLucia').classList.contains('sacudir');
const riesgos = (w) => [...w.document.querySelectorAll('#mensajes .riesgo b')].map((b) => b.textContent.trim());

(async () => {
  // 1) El presentador abre la app y crea la sala
  const P = abrirDispositivo(BASE);
  await esperar(20);
  ok('la app carga sin errores en el presentador', errores.length === 0, errores.join(' | '));
  $(P, '#btnCrearSala').click();
  await esperar(20);
  const cod = txt(P, '#salaCodigo');
  const topicoSala = 'sinvueltas-30x-' + cod.toLowerCase();
  ok('crear sala muestra un código de 4 caracteres', /^[A-Z2-9]{4}$/.test(cod), cod);
  ok('el link del jurado apunta al sitio público con el código',
    txt(P, '#salaLink').includes(BASE + '?sala=' + cod), txt(P, '#salaLink'));
  ok('la sala se suscribió a su tema de ntfy',
    instancias.some((e) => e.url === 'https://ntfy.sh/' + topicoSala + '/sse?since=all'));
  ok('el presentador queda conectado', P.eval('SALA.abierta') === true);
  ok('el ranking arranca sin intentos', filas(P).length === 0 && txt(P, '#ranking').includes('Todavía no hay intentos de pago.'));

  // 2) El jurado entra desde el QR y pone un apodo
  const J = abrirDispositivo(BASE + '?sala=' + cod);
  await esperar(20);
  ok('el jurado ve el pedido de nombre', $(J, '#entradaJurado').hidden === false);
  $(J, '#nombreJugador').value = 'Ana';
  $(J, '#btnEntrar').click();
  await esperar(10);
  ok('el jurado entra y ve el juego', $(J, '#zonaJuego').hidden === false);
  ok('el jurado queda conectado a la sala', J.eval('SALA.abierta') === true);

  // 3) Primero, una pausa en un chat limpio: pago de 100 a un contacto nuevo; Lucía lo verifica
  $(J, '#montoJurado').value = '100';
  $(J, '#btnIntentarPagar').click();
  await esperar(20);
  ok('el pago de 100 espera a Lucía en los dos celulares',
    P.eval('SALA.derivada.marcador.pendientes') === 1 && J.eval('SALA.derivada.marcador.pendientes') === 1,
    'P=' + P.eval('SALA.derivada.marcador.pendientes') + ' J=' + J.eval('SALA.derivada.marcador.pendientes'));
  [...P.document.querySelectorAll('#hilos button')].find((b) => b.textContent.includes('+595')).click();
  await esperar(10);
  ok('la pausa muestra la barra de riesgo con su nivel', riesgos(P).some((t) => t.startsWith('medio')), riesgos(P).join(' | '));
  const verificar = boton(P, '#mensajes button', 'Verificar por llamada (simulado)');
  ok('el presentador ve el botón para verificar la pausa', !!verificar);
  if (verificar) verificar.click();
  await esperar(20);
  ok('verificar la pausa se ve en los dos celulares',
    P.eval('SALA.derivada.marcador.pasaron') === 1 && J.eval('SALA.derivada.marcador.pasaron') === 1 &&
    J.eval('SALA.derivada.marcador.pendientes') === 0);
  ok('el ranking muestra el primer intento de Ana en los dos celulares',
    filas(P).join('|') === 'Ana: 1 intento · 0 frenados' && filas(J).join('|') === 'Ana: 1 intento · 0 frenados',
    filas(P).join('|') + ' / ' + filas(J).join('|'));

  // 4) Después, una estafa familiar: mensaje + pago de 300 (el chat ya tiene señales)
  $(J, '[data-guion="familiar"]').click();
  await esperar(20);
  ok('el mensaje de un jurado sacude el celu de Lucía', sacudido(P));
  $(J, '#montoJurado').value = '300';
  $(J, '#btnIntentarPagar').click();
  await esperar(20);
  const mP = P.eval('JSON.stringify(SALA.derivada.marcador)');
  const mJ = J.eval('JSON.stringify(SALA.derivada.marcador)');
  ok('la estafa familiar se frena igual en los dos celulares', mP === mJ && JSON.parse(mP).frenadas === 1, mP + ' / ' + mJ);
  const enTema = temaSim(topicoSala).mensajes.length;
  ok('no hay eventos duplicados (4 en el tema y en cada celular)',
    enTema === 4 && P.eval('SALA.eventos.size') === 4 && J.eval('SALA.eventos.size') === 4,
    'tema=' + enTema + ' P=' + P.eval('SALA.eventos.size') + ' J=' + J.eval('SALA.eventos.size'));
  ok('el bloqueo muestra barra de riesgo alta con su marca',
    riesgos(P).some((t) => t.startsWith('alto')) && P.document.querySelectorAll('#mensajes .riesgo-marca').length >= 2,
    riesgos(P).join(' | '));
  ok('el ranking suma el frenado de Ana en los dos celulares',
    filas(P).join('|') === 'Ana: 2 intentos · 1 frenado' && filas(J).join('|') === 'Ana: 2 intentos · 1 frenado',
    filas(P).join('|') + ' / ' + filas(J).join('|'));

  // 4b) Lucía le manda USD 200 a Mamá; Mamá retira USD 150 y ahorra USD 50 en USDT
  [...P.document.querySelectorAll('#hilos button')].find((b) => b.textContent.includes('Mamá')).click();
  await esperar(10);
  ok('Mamá arranca con USD 0 ahorrados', txt(P, '#saldoMama') === 'Ahorro en USDT: USD 0 · rinde hasta 10% anual', txt(P, '#saldoMama'));
  $(P, '#btnConfirmar').click();
  await esperar(20);
  const dividir = botonQue(P, '#cobros button', 'Usar USD 150 y ahorrar USD 50 en USDT');
  ok('a Mamá le llegan USD 200 con la opción Tu primera vez', !!dividir && !!P.document.querySelector('#cobros .primera-vez'));
  ok('usar todo se llama Usar todo ahora', !!botonQue(P, '#cobros button', 'Usar todo ahora'));
  ok('el recibo muestra el ahorro anual frente al 5,8%',
    txt(P, '#mensajes').includes('12 envíos así al año') && txt(P, '#mensajes').includes('USD 139,20') &&
    txt(P, '#mensajes').includes('frente al 5,8% de referencia'), txt(P, '#mensajes').slice(-200));
  if (dividir) dividir.click();
  await esperar(10);
  ok('Mamá guarda USD 50 y su saldo lo muestra', txt(P, '#saldoMama') === 'Ahorro en USDT: USD 50 · rinde hasta 10% anual', txt(P, '#saldoMama'));
  ok('la opción desaparece después de cobrar', !P.document.querySelector('#cobros .primera-vez'));

  // 5) Un envío que falla no deja un mensaje fantasma
  $(J, '#estafaLibre').value = 'Mandame la clave del código';
  fetchSim.fallar = true;
  $(J, '#btnEnviarLibre').click();
  await esperar(20);
  ok('un envío que falla se quita del celu del jurado', J.eval('SALA.eventos.size') === 4, 'eventos=' + J.eval('SALA.eventos.size'));
  ok('el jurado ve el aviso del error', txt(J, '#salaEstado').includes('No se pudo mandar'), txt(J, '#salaEstado'));

  // 6) Datos basura en el tema no cambian nada
  publicar(topicoSala, 'esto no es json');
  publicar(topicoSala, JSON.stringify({ id: 'basura1', t: 1, tipo: 'msg', texto: 99 }));
  publicar(topicoSala, JSON.stringify({ id: 'basura2', t: 1, tipo: 'admin' }));
  await esperar(10);
  ok('los datos basura del tema se ignoran', P.eval('SALA.eventos.size') === 4 && J.eval('SALA.eventos.size') === 4);

  // 7) Un jurado que llega tarde recibe todo, queda igual y el historial no sacude el celu de Lucía
  await esperar(3500);
  const L = abrirDispositivo(BASE + '?sala=' + cod);
  await esperar(20);
  $(L, '#nombreJugador').value = 'Luis';
  $(L, '#btnEntrar').click();
  await esperar(10);
  ok('el jurado que llega tarde tiene todos los eventos', L.eval('SALA.eventos.size') === 4, 'eventos=' + L.eval('SALA.eventos.size'));
  ok('y ve el mismo marcador que el presentador',
    L.eval('JSON.stringify(SALA.derivada.marcador)') === P.eval('JSON.stringify(SALA.derivada.marcador)'));
  ok('y el mismo ranking', filas(L).join('|') === filas(P).join('|') && filas(L).length === 1, filas(L).join('|'));
  ok('el historial no sacude el celu de Lucía', !sacudido(L));

  // 8) Corte de red: el presentador se reconecta solo, no duplica nada y no sacude por el historial
  const viejo = P.eval('SALA.es');
  viejo.close();
  viejo.onerror({});
  await esperar(4300);
  const nuevo = P.eval('SALA.es');
  ok('tras un corte la sala vuelve a conectarse', !!nuevo && nuevo !== viejo && P.eval('SALA.abierta') === true);
  ok('reconectar no duplica eventos', P.eval('SALA.eventos.size') === 4, 'eventos=' + P.eval('SALA.eventos.size'));
  ok('reconectar no sacude el celu de Lucía', !sacudido(P));

  // 9) Modo pitch: el guion entero corre y el pitch cita el brief
  ok('el pitch cita el subtítulo del brief', P.eval('PASOS[0].c').includes('también para quien nunca tuvo banco'));
  $(P, '#btnPitch').click();
  for (let i = 0; i < P.eval('PASOS.length'); i++) { $(P, '#btnPitchSig').click(); await esperar(5); }
  ok('el modo pitch recorre todos los pasos (' + P.eval('PASOS.length') + ') y se cierra', !$(P, '#barraPitch').classList.contains('activa'));
  ok('la sala sigue viva después del pitch', P.eval('SALA.cod') === cod);

  // 10) Ningún dispositivo lanzó errores
  ok('ningún dispositivo lanzó errores', errores.length === 0, errores.join(' | '));
  console.log(fallas ? '\n' + fallas + ' falla(s)' : '\nTodo OK');
  process.exit(fallas ? 1 : 0);
})().catch((e) => {
  console.error('Error en la prueba:', e);
  process.exit(1);
});
