# ⚡ Simulador de Hardware ESP32 — Mi Empresa SpA (`@mi-empresa`)

Este directorio contiene una herramienta visual e interactiva completa para **simular un nodo ESP32 real** conectado por HTTP/REST a la plataforma **PortonBomb**.

Permite probar el envío de telemetría, latidos (heartbeat) y generación de alertas críticas sin necesidad de conectar hardware físico.

---

## 📁 Archivos en esta carpeta

- **`index.html`**: Interfaz visual de simulación de hardware ESP32. Puede abrirse directamente en cualquier navegador (Edge, Chrome, Firefox, Brave) haciendo doble clic.
- **`iniciar_simulador.bat`**: Acceso directo para ejecutar la simulación con un solo clic en Windows.
- **`README.md`**: Este manual de uso y documentación de protocolos.

---

## 🚀 Cómo usar el simulador paso a paso

### 1. Requisitos previos
Asegúrate de que los servidores de PortonBomb estén activos:
1. **Backend**: Debe estar escuchando en `http://localhost:3001`
2. **Frontend**: Disponible en `http://localhost:5173`
3. **Usuario conectado**: Tu cuenta `@mi-empresa` (ej. `admin@mi-empresa.cl`).

### 2. Abrir el simulador
- Haz doble clic en el archivo **`index.html`** (o en **`iniciar_simulador.bat`**).
- Se abrirá la consola de control con la placa virtual ESP32.

### 3. Seleccionar el dispositivo a emular
En el menú desplegable puedes seleccionar cualquiera de los nodos registrados de **Mi Empresa SpA**:
- `ESP32-PORT-001` — Portón Acceso Principal (Sede Central)
- `ESP32-PORT-002` — Portón Carga Camiones (Centro Logístico)
- `ESP32-PORT-003` — Portón Andén Norte (Centro Logístico)
- `ESP32-PORT-004` — Subterráneo Torre A (Edificio Corporativo)
- `ESP32-PORT-005` — Bodega Oriente (Sede Central)

*Al cambiar de portón, el Device UID y el Token de Hardware Bearer se configuran automáticamente.*

---

## 🎛️ Funcionalidades del Simulador

### 1. Disparadores de Escenarios Rápidos (1 Clic)
- 🟢 **Ciclo de Apertura Normal**: Envía 220.5V, 4.2A, 39°C. Se registra como evento normal en el historial.
- 🟢 **Ciclo de Cierre Normal**: Envía 219.8V, 4.4A, 41°C.
- 🔴 **Sobrecorriente Crítica (Motor Trancado)**: Envía 11.8A. Genera inmediatamente una **alerta crítica** roja en el dashboard de PortonBomb y sugiere una orden de trabajo.
- 🟠 **Sobrecalentamiento del Motor**: Envía 72.5°C. Genera alerta de advertencia por exceso térmico.
- 🟡 **Caída de Tensión**: Envía 189V en bornes. Genera alerta de advertencia por riesgo eléctrico.
- 🟣 **Obstáculo en Haz Óptico**: Simula que la fotocélula infrarroja fue interrumpida mientras el portón cerraba.
- 💓 **Latido (Heartbeat)**: Envía keepalive a `/api/v1/ingest/heartbeat`. Pone el nodo en estado **ONLINE** en el panel de dispositivos.

### 2. Sliders y Sensores Manuales
Puedes ajustar libremente:
- **Voltaje AC**: 170V a 250V
- **Consumo de Corriente**: 0.0A a 15.0A
- **Temperatura del Motor**: 15°C a 85°C
- **Señal Wi-Fi RSSI**: -95 dBm a -30 dBm
- **Interruptor de Fotocélula**: Haz Despejado / Haz Obstruido
- **Final de Carrera**: Portón Cerrado / Portón Abierto

Luego presiona **"Enviar Estado Actual"** para transmitir esos valores específicos.

### 3. Modo Operación Continua (Automático)
- Haz clic en **"▶ Iniciar Envíos"**.
- El simulador comenzará a emitir telemetría periódica (cada 3, 5, 10 o 30 segundos) con variaciones naturales en el consumo y la temperatura, como si un portón real estuviera en constante operación.
- Haz clic en **"⏹ Detener Envíos"** para frenar el ciclo.

### 4. Terminal en Vivo e Inspector de Paquetes
- Muestra el registro en tiempo real de cada trama HTTP enviada (`[TX POST]`) y la respuesta devuelta por el backend (`[RX 200 OK]`).
- Muestra el tiempo de latencia en milisegundos y el ID de la alerta generada en la base de datos Supabase.
- Botón **"Copiar JSON"** para examinar el payload exacto.

---

## 📡 Contrato de Comunicación REST

### Ingestión de Eventos y Telemetría
```http
POST http://localhost:3001/api/v1/ingest/events
Content-Type: application/json
Authorization: Bearer devtok_demo_port001_secretkey

{
  "schema_version": 1,
  "event_id": "evt-ESP32-PORT-001-1794236960000",
  "device_uid": "ESP32-PORT-001",
  "event_type": "CYCLE_TELEMETRY",
  "severity_hint": "INFO",
  "message": "Ciclo completado satisfactoriamente",
  "device_recorded_at": "2026-11-09T15:00:00.000Z",
  "metrics": {
    "voltage": 220.5,
    "current": 4.2,
    "temperature": 39.0,
    "battery_percent": 100,
    "wifi_rssi": -58
  },
  "digital_inputs": {
    "photocell_clear": true,
    "limit_switch_open": false
  }
}
```

### Ingestión de Latido (Heartbeat)
```http
POST http://localhost:3001/api/v1/ingest/heartbeat
Content-Type: application/json
Authorization: Bearer devtok_demo_port001_secretkey

{
  "firmware_version": "v2.1.0-esp32-miempresa",
  "battery_percent": 100,
  "wifi_rssi": -58,
  "uptime_seconds": 7200,
  "free_heap_bytes": 184320,
  "device_recorded_at": "2026-11-09T15:00:00.000Z"
}
```

---

## 🏢 Pertenencia a `@mi-empresa`
Todos los nodos y tokens preconfigurados pertenecen a la empresa:
- **Razón Social**: Mi Empresa SpA
- **Dominio Corporativo**: `@mi-empresa.cl`
- **Company ID**: `11111111-1111-1111-1111-111111111111`
- **Sedes Monitoreadas**: Sede Central, Centro Logístico Panamericana y Edificio Corporativo Las Condes.
