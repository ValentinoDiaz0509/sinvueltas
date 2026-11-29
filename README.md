# SinVueltas

Prototipo para el reto **Plata sin fronteras** de Belo, en la Hackathon 30X Noviembre 2026. Equipo Natus Vincere.

- **Demo y pitch:** https://valentinodiaz0509.github.io/sinvueltas/ (es el mismo link; **Modo pitch** recorre el guion).
- **Repositorio:** https://github.com/ValentinoDiaz0509/sinvueltas

> Es una simulación educativa. No mueve dinero, no se conecta a ningún banco ni billetera y no usa datos de personas reales. No escribas datos reales en la sala.

## Idea

Lucía es freelancer en Buenos Aires y cobra en dólares. Manda plata a su mamá, que vive en Asunción y no tiene cuenta bancaria: recibe en su cuenta Belo, en USDT. El prototipo muestra dos cosas:

1. **Un escudo que frena estafas sin frenar los envíos normales.** Además, explica en lenguaje simple qué pasó con cada movimiento.
2. **Un modo estafador jugable.** El jurado escanea un QR, entra con un apodo y maneja a un estafador contra el celular de Lucía.

El asistente propone y la persona aprueba. Nada se mueve sin su OK. La IA no mueve plata.

## Qué pide el brief

Referencias al brief del reto en HackRadar (Hackathon 30X Noviembre 2026):

- El subtítulo del reto dice «también para quien nunca tuvo banco».
- Entre las ideas para arrancar, pide pensar en quien aún no usó dólares digitales: que pueda comprenderlos y operar en poco tiempo.
- En la sección de qué entra y qué no, excluye las soluciones que dependen de agentes autónomos que mueven la plata sin que la persona lo decida, y lo vincula con el foco del reto Banca agéntica.

SinVueltas responde a las dos últimas: el escudo explica antes de que salga la plata, y Lucía aprieta el botón final. Ningún agente mueve plata por su cuenta.

## Cómo verlo

- **Una sola pantalla:** abrí el link de arriba o `index.html` en el navegador. No hace falta instalar nada.
- **Modo pitch:** recorre el guion en 6 pasos sobre la misma pantalla: arranca por el envío (comisión 0, llega en segundos) y después muestra el escudo.
- **Detrás de escena (Belo):** propuesta de integración, marcada como hipótesis.
- **Sala en vivo con celulares:** ver la sección siguiente.

## Sala en vivo con celulares

La sala usa [ntfy.sh](https://ntfy.sh), un servicio público de mensajes. No hay cuentas, ni login, ni configuración: el link ya funciona.

1. El presentador abre el link y toca **Crear sala**. Aparecen el QR y un código de 4 letras.
2. El jurado escanea el QR (o abre `…/sinvueltas/?sala=CODIGO`), pone un nombre o apodo y juega.
3. Cada jugada aparece en la pantalla del presentador en pocos segundos. Lucía resuelve las pausas con **Verificar por llamada** o **Cancelar**.
4. Cada mensaje o intento de pago de un jurado hace sacudir el celu de Lucía y suma al **ranking** de intentos contra frenados.

**Cómo funciona:** cada sala es un tema de ntfy llamado `sinvueltas-30x-<código>`. Los eventos (mensajes, intentos de pago y decisiones) se publican con `fetch` (POST) y se leen con `EventSource` (SSE), pidiendo `since=all` para recibir también lo que ya se había mandado. Todas las pantallas aplican la misma función `derivarSala` a los mismos eventos, así llegan al mismo estado. Lo que llega y no cumple el formato se descarta.

**Límites:**
- Los temas de ntfy son públicos: cualquiera que conozca el código puede leer y escribir la sala. No hay login.
- Un jurado con herramientas de desarrollador podría forzar una decisión de Lucía.
- Por defecto, ntfy guarda los mensajes en caché 12 horas. Un servidor público puede configurarlo distinto.
- Por defecto, ntfy limita los pedidos por IP: una ráfaga de 60 y uno cada 5 segundos. Si muchos celulares comparten el mismo Wi-Fi, un envío puede demorarse o fallar, y la sala lo muestra.
- Cada mensaje ocupa hasta 4.096 bytes. El texto se corta a 600 caracteres.

## Plan B sin red

Si el Wi-Fi del evento falla, el presentador toca **Simular jurados (sin red)**: siete jurados de mentira mandan estafas distintas cada casi dos segundos, el celu de Lucía se sacude y el ranking se llena, sin depender de ntfy.

## Antes del pitch

1. Abrí el link en el celu del presentador, tocá **Crear sala** y dejá el QR visible.
2. Escaneá el QR con otro celu, poné un apodo y mandá una estafa: tiene que aparecer en el presentador en pocos segundos y sacudir el celu de Lucía.
3. Probá una pausa antes de mandar cualquier mensaje: un pago a un contacto nuevo con el chat limpio. Si antes llegó un mensaje de estafa, el escudo ya tiene señales y el pago se frena. Resolvé la pausa con **Verificar** o **Cancelar**.
4. Cortá el Wi-Fi un momento: la sala tiene que avisar y reconectarse sola.
5. Mandá USD 200 a Mamá y elegí **Tu primera vez**: su ahorro en USDT tiene que pasar a USD 50.

## IA del escudo

Además de las reglas, el escudo usa un clasificador Naive Bayes entrenado con ejemplos etiquetados de estafas y de mensajes normales. Corre en el navegador: los mensajes no salen a ningún servidor. Atrapa estafas escritas de otra forma, como «pasame los numeritos que te aparecieron», y suma 2 puntos solo cuando las reglas no vieron nada, para no contar doble. Cada alerta se explica en lenguaje simple y muestra la lectura de la IA (porcentaje y pistas), aunque las reglas ya hayan decidido.

## Cuánto acierta la IA

Se mide con 12 estafas y 12 mensajes normales que el modelo nunca vio al entrenarse (`IA_PRUEBA`, separados de `IA_EJEMPLOS`; un test verifica que no se mezclen). La IA sola detecta 9 de 12 estafas, con 0 falsas alarmas; junto con las reglas marcan 10 de 12. La IA solo suma puntos con contactos que no son de confianza, así nunca pausa un envío a Mamá. La demo calcula estos números en vivo, en Detrás de escena. Son pocos ejemplos: con los reportes reales de Belo el modelo se reentrenaría y se mediría en serio.

## Datos reales de Belo

Consultados en modo solo lectura al conector oficial de Belo (28/11/2026): entre cuentas Belo la comisión es 0; a billeteras externas en USDT, USD 1 a 2 según la red; los dólares digitales rinden hasta 10% anual (incluye una promoción temporal).

## Reglas del escudo

Cada envío suma puntos. Los mensajes del hilo se revisan con patrones, y cada patrón suma una sola vez por envío.

| Señal | Puntos |
|---|---|
| Contacto nuevo, sin historial | 2 |
| Monto por encima del tope. Tope: USD 300 para contacto nuevo; para conocidos, el mayor entre USD 300 y 3 veces lo que suele mandar | 2 |
| Presión con urgencia | 1 |
| Pide guardar secreto o no verificar | 2 |
| Pide un código, una clave o un PIN | 4 |
| Pide pagar una tasa para liberar o desbloquear un pago | 3 |
| Pide mandar a "esta cuenta", a una cuenta nueva o del exterior | 2 |
| Dice que cambió de número o de celular (suplantación) | 2 |
| Dice que se le rompió el celu o que lo perdió | 1 |
| Se presenta con «soy yo» en vez de decir quién es | 1 |
| Manda un enlace o una dirección web (`http`, `www.`, `.com`) | 2 |
| Menciona un link | 1 |
| Dice que está varado o sin cómo volver | 2 |
| Pone un plazo corto («antes de las…») | 1 |
| Amenaza con cortarle un servicio («me cortan») | 2 |

- **0 puntos:** se envía sin fricción.
- **1 a 3 puntos:** pausa y pide confirmación.
- **4 o más puntos:** bloqueo. No se envía, y se puede avisar a un contacto de confianza (simulado). No hay botón para forzar el envío.

La **barra de riesgo** va de 0 a 10 puntos: la zona verde es 0 puntos, la ámbar va de 1 a 3 y la roja, de 4 en adelante. Cada alerta lista sus señales con los puntos (`+2 Contacto nuevo…`), así se ve por qué pausó o bloqueó.

## Mamá: «Tu primera vez» y el ahorro anual

- Cuando Lucía le manda más de USD 50, Mamá recibe en USDT y puede **usar todo ahora** o elegir **Tu primera vez**: usa USD 150 y ahorra USD 50 en USDT, que en Belo rinde hasta 10% anual. Lo guardado suma en su saldo de ahorro.
- La explicación dice que quedan en dólares, no en pesos, y que los saca cuando quiera. No decimos que «no pierden valor»: los dólares digitales pueden tener riesgos (algunas stablecoins se apartan del dólar) y el prototipo no los simula.
- En el recibo de Lucía, el ahorro anual es 12 veces el ahorro de ese envío: 12 × (5,8% − 0,9%) del monto. Supone envíos iguales: es una proyección, no un dato real.

## Cómo funciona

- Un solo archivo HTML con JavaScript y CSS, sin build y sin backend propio.
- Sin IA en tiempo de ejecución: el escudo es determinístico.
- La sala no guarda un estado propio: cada pantalla recalcula lo mismo a partir de los eventos, en orden de tiempo (`derivarSala`).
- Se cargan desde internet: las tipografías, el generador de QR (cdnjs) y ntfy.sh, solo para la sala.
- Sin `localStorage`.

Pruebas del motor, de la sala y de la lectura de ntfy, sin navegador:

```
node tests/test-motor.js index.html
```

Prueba de dos dispositivos: abre la sala en dos pantallas (la de Lucía y la de un jurado) y en una tercera que llega tarde, con un ntfy en memoria. No usa ntfy.sh real. Usa jsdom, así que instalalo una vez:

```
npm install
npm test
```

`npm test` corre las dos pruebas.

## Simulado y conceptual

- **Simulado:** saldo, comisión (0,9%), tipo de cambio (₲ 7.800 por USD), contactos, guiones de estafa, códigos de cobro, saldo de ahorro digital de Mamá, verificación por llamada y aviso a un contacto de confianza.
- **Conceptual:** las reglas del escudo y la barra que las muestra, la explicación de cada movimiento, la aprobación humana de las propuestas del asistente y la propuesta de integración con Belo (no implementada).

## Límites

- Las reglas son heurísticas de demo, no un modelo de fraude entrenado con datos reales.
- Sin login ni cuentas (ver la sección de la sala).
- No usamos ninguna API de Belo: sus documentos no están publicados.
- Las pruebas automáticas cubren el motor, la lógica de la sala, la lectura de ntfy, el ahorro y la sacudida. La prueba de dos dispositivos usa un ntfy en memoria, así que el flujo real en celulares hay que probarlo a mano antes del pitch.
- La sacudida depende de que los relojes de los celulares estén en hora (margen de 3 segundos). Un celu con la hora muy corrida puede no sacudirse.
- El ranking solo cuenta a los jurados que ya hicieron un intento de pago.

## Fuentes

- [Serie A de Belo liderada por Tether (PR Newswire)](https://www.prnewswire.com/mx/comunicados-de-prensa/belo-recauda-14-millones-de-dolares-en-la-serie-a-liderada-por-tether-y-acelera-su-expansion-en-america-latina-302757895.html)
- [Belo y la banca agéntica (iProUP)](https://www.iproup.com/finanzas/72121-inteligencia-artificial-bancos-como-acceder-sistema-argentino-automatiza-cuenta)
- [Belo y los freelancers (Briter)](https://www.briter.co/companies/belo)
- [Cuenta en USD de Belo (LatamFintech)](https://www.latamfintech.co/companies/belo)
- [Costo de las remesas, 5,8% (Mastercard, con datos del Banco Mundial)](https://newsroom.mastercard.com/news/media/ltfpfln3/pcmi_mastercard_the_future_of_remittances_en_march2024.pdf)
- [Inclusión financiera en América Latina (Banco Mundial, Global Findex 2025)](https://www.worldbank.org/en/news/press-release/2025/07/16/mobile-phone-technology-powers-saving-surge-in-developing-economies)
- [Datos de fraude (BioCatch)](https://www.biocatch.com/es/blog/la-estafa-es-solo-el-comienzo-el-verdadero-desafio-del-fraude-en-guatemala)

Las cifras de fraude son de proveedores de seguridad. Se usan como contexto, no como datos de Belo.

## Equipo

Natus Vincere · Hackathon 30X Noviembre 2026


Nota sobre Paraguay: Belo permite abrir cuentas desde Paraguay, pero no confirmamos que haya retiro en efectivo ahí, así que la demo no lo promete: dice que cómo se usa el saldo depende de lo que Belo tenga habilitado.
