# Simulador de nodos ESP32 — PortonBomb

Programa en Python (sin dependencias para el modo normal) que se comporta como uno o varios
nodos ESP32: envía al backend la **misma trama compacta PB1**, por el **mismo endpoint**
(`POST /api/v1/ingest/frame`) y con el **mismo token por dispositivo** que usará el hardware real.

Reemplaza a los dos simuladores anteriores (`envio/index.html` y el botón ⚡ de la web),
que usaban tokens que no coincidían con el hash del backend y un JSON de ~450 bytes.

## 1. Requisitos

- Python 3.10 o superior.
- Backend corriendo (`npm run dev` desde la raíz).
- Tokens generados una vez (desde la raíz del proyecto):

```bash
npm run provision:tokens
```

Esto crea un token nuevo para cada dispositivo instalado en un portón, guarda en la base
**solo su hash** (SHA-256 + pepper) y escribe los tokens en `simulador/tokens.local.json`
(archivo privado, ignorado por git). Volver a ejecutarlo revoca los anteriores.

## 2. Simular todos los nodos

```bash
python3 simulador/simulador.py nodos --rapido
```

- Sin `--rapido`: cada nodo envía lectura + latido cada **5 minutos** (comportamiento real).
- Con `--rapido`: cada **15 s**, para que la demostración se vea fluida.
- `--nodos PORT-001 PORT-003`: simula solo esos portones.
- `--prob-falla 0.1`: 10 % de las lecturas trae una falla aleatoria.

Mientras corre, se pueden escribir comandos en la misma terminal:

| Comando | Qué hace |
| --- | --- |
| `falla PORT-003 sobrecorriente` | Envía al instante una trama `A` (falla crítica) |
| `lectura PORT-001` | Fuerza una lectura periódica ahora |
| `latido PORT-001` | Fuerza un latido ahora |
| `pausa PORT-002` | El nodo deja de reportar (a los ~11 min el sistema lo marca fuera de línea) |
| `reanudar PORT-002` | Vuelve a reportar y el portón sale de "fuera de línea" |
| `nodos`, `ayuda`, `salir` | — |

Escenarios de falla: `sobrecorriente`, `sobrecalentamiento`, `baja_tension`, `sobretension`,
`corte_energia`, `obstaculo`, `final_carrera`.

## 3. Enviar una sola trama

```bash
python3 simulador/simulador.py evento PORT-003 sobrecorriente
python3 simulador/simulador.py evento PORT-001 lectura
```

Termina con código 0 si el backend respondió 200.

## 4. Modo puente (ESP32 por USB)

Si el ESP32 está conectado por cable y compilado con `MODO_PUENTE_SERIAL 1`, imprime cada
trama por el puerto serie. El puente la lee, la reenvía al backend con el token del nodo y le
devuelve `ACK;<seq>;<http>;<alerta>` al ESP32.

```bash
pip install -r simulador/requirements.txt
python3 simulador/simulador.py puente --puerto /dev/ttyUSB0
```

En Linux, si aparece "Permission denied", agregar el usuario al grupo del puerto
(`sudo usermod -aG uucp $USER` en Arch/CachyOS, `dialout` en Debian/Ubuntu) y volver a iniciar sesión.

## 5. La trama PB1

Ejemplo: `PB1;T;ESP32-PORT-001;1532;1764470400;2214;46;415;-62;100;11`

| Posición | Campo | Valor del ejemplo |
| --- | --- | --- |
| 1 | Versión del formato | `PB1` |
| 2 | Tipo: T = lectura periódica, A = falla crítica (+ `;CODIGO`), H = latido | `T` |
| 3 | UID del dispositivo | `ESP32-PORT-001` |
| 4 | Número de secuencia (no se repite tras reiniciar) | `1532` |
| 5 | Hora Unix UTC (segundos) | `1764470400` |
| 6 | Voltaje ×10 | `2214` (221,4 V) |
| 7 | Corriente ×10 | `46` (4,6 A) |
| 8 | Temperatura ×10 | `415` (41,5 °C) |
| 9 | Señal Wi-Fi (dBm) | `-62` |
| 10 | Batería (%) | `100` |
| 11 | Bits de entradas | `11` |

Latido: `PB1;H;<uid>;<seq>;<ts>;<firmware>;<rssi>;<bateria>;<uptime_s>`

Bits: b0 fotocélula despejada (1), b1 final de carrera abierto (2), b2 cerrado (4),
b3 red eléctrica presente (8). Un campo vacío significa "sensor sin lectura".

Valores enteros escalados ×10: el ESP32 no envía decimales ni nombres de campo, por eso la
trama pesa ~60 bytes contra ~370 del JSON anterior (≈ 6 veces menos por envío).
