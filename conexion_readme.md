# Guía de conexión del ESP32 — PortonBomb (firmware v2)

El firmware está en `firmware/portonbomb_esp32/`. Envía la **trama compacta PB1** al
endpoint `POST /api/v1/ingest/frame` (ver detalle del formato en `simulador/README.md`).

| Qué | Cuándo |
| --- | --- |
| Lectura periódica (`T`) + latido (`H`) | Cada **5 minutos** |
| Falla crítica (`A`) | **Inmediatamente**, tras 3 lecturas seguidas (≈3 s) que la confirman |
| Reenvío de pendientes | Si no hubo Wi-Fi o el servidor no respondió, se guardan hasta 24 tramas y se reenvían al volver la conexión, sin duplicarse (misma secuencia) |

El backend marca un nodo como **fuera de línea** si pasa más de `DEVICE_OFFLINE_AFTER_SECONDS`
(660 s = 2 reportes perdidos + margen) sin recibir nada.

## 1. Alta del dispositivo en la plataforma

Opción A — todos los nodos demo de una vez (desde la raíz del proyecto):

```bash
npm run provision:tokens
```

Opción B — un nodo desde la web: **Dispositivos → Registrar nodo → Token seguro → Generar
token**, y luego **Asociar a portón**. El token se muestra una sola vez; en la base solo queda su hash.

## 2. Conexiones

| Sensor o señal | Pin del ESP32 | Detalle |
| --- | --- | --- |
| ACS712 (corriente del motor) | GPIO 34 | ADC1 |
| ZMPT101B (voltaje de red) | GPIO 35 | ADC1 |
| Batería (divisor) | GPIO 32 | ADC1 |
| DS18B20 (temperatura) | GPIO 4 | OneWire, resistencia pull-up de 4,7 kΩ |
| Fotocélula NC | GPIO 18 | INPUT_PULLUP |
| Final de carrera abierto | GPIO 19 | INPUT_PULLUP |
| Final de carrera cerrado | GPIO 21 | INPUT_PULLUP |
| Alimentación lógica | 3V3 y GND | 3V3 a VCC de los sensores; GND común |

- Las entradas de contacto seco se leen activas en bajo (contacto cerrado = GND), aisladas con optoacoplador.
- **ACS712**: la salida de 5 V pasa por un divisor (factor 1,5) para no superar 3,3 V en el ADC.
  Al encender, el firmware toma el "cero" del sensor: **el motor debe estar detenido** en ese momento.
  La medición es RMS respecto de ese cero, por lo que sirve para motores de corriente continua (24 V) y alterna.
- **Batería**: divisor 1:2 hacia GPIO 32 (LiPo 3,3–4,2 V → 0–100 %).
- Los factores `ACS712_MV_POR_AMPERE`, `ZMPT_FACTOR_CALIBRACION` y `BATERIA_DIVISOR` del
  sketch deben ajustarse con un multímetro en la instalación real.

## 3. Cargar el firmware

1. Arduino IDE 2 → Gestor de tarjetas → **esp32 by Espressif** (2.x o 3.x).
2. Gestor de librerías → **OneWire** y **DallasTemperature**.
3. En `firmware/portonbomb_esp32/` copiar `secrets.example.h` como `secrets.h` y completar:
   Wi-Fi, `API_BASE_URL` (IP del PC con el backend, ej. `http://192.168.1.50:3001`),
   `DEVICE_UID` y `DEVICE_TOKEN`.
4. Placa **ESP32 Dev Module**, puerto `/dev/ttyUSB0` (o `/dev/ttyACM0`), **Subir**.
5. Monitor serie a 115200: se ven las tramas enviadas y los avisos de cola/reintentos.

Con `arduino-cli`:

```bash
arduino-cli core install esp32:esp32
arduino-cli lib install OneWire DallasTemperature
arduino-cli compile --fqbn esp32:esp32:esp32 firmware/portonbomb_esp32
arduino-cli upload  --fqbn esp32:esp32:esp32 -p /dev/ttyUSB0 firmware/portonbomb_esp32
```

### Modo puente serie (sin Wi-Fi)

Con `#define MODO_PUENTE_SERIAL 1` el ESP32 no usa Wi-Fi: solo imprime las tramas por USB y
el programa `simulador/simulador.py puente` las reenvía al backend (ver `simulador/README.md`).
Como sin Wi-Fi no hay hora NTP, el ESP32 manda `ts=0` y el puente completa la hora.

### HTTPS

Para un backend con HTTPS, definir en `secrets.h` el certificado raíz:
`#define API_CA_CERT "-----BEGIN CERTIFICATE-----\n..."`. Sin certificado el firmware
**rechaza** la conexión (no usa `setInsecure()`).

## 4. Correcciones respecto del sketch anterior

| Antes | Problema | Ahora |
| --- | --- | --- |
| `event_id = millis()` | Se repetía tras cada reinicio y el backend descartaba lecturas reales como duplicadas | Secuencia guardada en memoria no volátil (NVS) |
| Hora local (UTC−3) marcada como `Z` | 3 horas de desfase en todo el historial | NTP en UTC puro |
| Envío cada 10 s y sin latido | 8.640 filas/día por portón; nunca aparecía "en línea" | Lectura + latido cada 5 min, fallas al instante |
| `event_type: CYCLE_TELEMETRY` | El backend lo trataba como falla y abría una alerta por cada lectura | Código `OK` (y el backend ahora reconoce los códigos normales antiguos) |
| JSON ~370 bytes | Envío pesado | Trama PB1 ~60 bytes |
| Sin Wi-Fi se perdía la lectura | — | Cola de 24 tramas con reenvío |
| Prefijo de token `dev_tok_` en la guía | El backend genera `devtok_` | Corregido |

## 5. Prueba rápida sin hardware

```bash
curl -X POST http://localhost:3001/api/v1/ingest/frame \
  -H "Content-Type: text/plain" \
  -H "Authorization: Bearer devtok_TU_TOKEN" \
  --data "PB1;A;ESP32-PORT-001;1;$(date +%s);2180;118;585;-70;96;9;OVERCURRENT"
```

O simplemente: `python3 simulador/simulador.py evento PORT-001 sobrecorriente`.

El endpoint JSON anterior (`/api/v1/ingest/events` y `/api/v1/ingest/heartbeat`) se mantiene por compatibilidad.
