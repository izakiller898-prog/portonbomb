# PortonBomb — Monitoreo IoT de motores de portones automáticos

Plataforma web que recibe datos de nodos **ESP32** instalados en motores de portones,
detecta fallas (sobrecorriente, sobrecalentamiento, caídas de tensión, corte de energía,
obstáculos), genera alertas en tiempo real y permite a administradores y técnicos atenderlas.

Flujo de datos: el ESP32 (o el simulador) envía una trama PB1 por HTTP al backend Fastify
(Node + TypeScript), que la valida y la guarda en Supabase (PostgreSQL + Auth). Supabase
Realtime entrega los cambios al frontend React + Vite, que muestra los datos en vivo.

---

## 1. Requisitos de la PC

| Programa | Versión | Cómo comprobar |
| --- | --- | --- |
| Node.js (incluye npm) | 20 o superior (recomendado 22) | `node -v` |
| Python | 3.10 o superior | `python3 -V` (Windows: `python -V`) |
| Navegador | Chrome, Edge, Firefox o Brave | — |

Instalación si falta:

- **Windows:** descargar Node.js LTS desde https://nodejs.org y Python desde https://python.org
  (marcar **"Add Python to PATH"** al instalar).
- **Arch / CachyOS:** `sudo pacman -S --needed nodejs npm python`
- **Ubuntu / Debian:** `sudo apt install nodejs npm python3` (si la versión de Node es menor a 20, instalarlo desde https://nodejs.org).

---

## 2. Contenido de la carpeta

| Carpeta o archivo | Contenido |
| --- | --- |
| `backend/` | API Fastify + TypeScript |
| `frontend/` | Página web React + Vite |
| `supabase/base.sql` | Base de datos completa en un solo archivo |
| `simulador/` | Simulador de nodos ESP32 (Python) |
| `firmware/` | Programa para el ESP32 real (Arduino) |
| `scripts/` | Crear administrador y generar tokens de dispositivos |
| `conexion_readme.md` | Cómo conectar un ESP32 físico |

Los archivos `backend/.env` y `frontend/.env` tienen las credenciales y no se suben al
repositorio. Se crean a partir de las plantillas `.env.example` (ver sección 5).

---

## 3. Puesta en marcha (paso a paso)

Todos los comandos se ejecutan **dentro de la carpeta `portonbomb`**.

### Paso 1 — Abrir una terminal en la carpeta

- **Windows:** abrir la carpeta `portonbomb` en el Explorador → clic derecho en un espacio vacío →
  **"Abrir en Terminal"** (PowerShell).
- **Linux:** `cd ruta/a/portonbomb`

### Paso 2 — Instalar dependencias (solo la primera vez)

```bash
npm install
```

Tarda 1 a 2 minutos. Los avisos `EBADENGINE` o `deprecated` son normales.

### Paso 3 — Solo si tienes Node 20: activar WebSocket

La librería de Supabase necesita WebSocket, que Node 22 trae incluido y Node 20 solo con una opción.
Revisa tu versión con `node -v`. **Si empieza con `v20`**, ejecuta esto en **cada terminal nueva**
antes de los comandos `npm`:

| Terminal | Comando |
| --- | --- |
| Windows PowerShell | `$env:NODE_OPTIONS="--experimental-websocket"` |
| Windows CMD | `set NODE_OPTIONS=--experimental-websocket` |
| Linux bash / zsh | `export NODE_OPTIONS=--experimental-websocket` |
| Linux fish | `set -gx NODE_OPTIONS --experimental-websocket` |

Si no lo haces, verás el error `Node.js detected but native WebSocket not found`.

### Paso 4 — Comprobar que todo está bien

```bash
npm test
```

Debe terminar con **40 pruebas pasadas** (backend) y **4 pruebas pasadas** (frontend).

### Paso 5 — Generar los tokens de los dispositivos

```bash
npm run provision:tokens
```

Deben aparecer 5 líneas `✅ ESP32-PORT-00X ...`. Crea el archivo privado
`simulador/tokens.local.json` que usa el simulador.

> Cada vez que se ejecuta, los tokens anteriores quedan revocados en la base. Si dos personas usan
> la misma base de Supabase, solo debe ejecutarlo quien vaya a correr el simulador.

### Paso 6 — Levantar el sistema

```bash
npm run dev
```

Espera a ver **`ESTADO SUPABASE: ✅ Configurado`**. **Deja esta terminal abierta.**

- Página web: **http://localhost:5173**
- API: http://localhost:3001 · Documentación: http://localhost:3001/docs

### Paso 7 — Iniciar sesión

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | admin@protec-demo.cl | AdminDemo2026! |
| Técnico (ve solo 3 portones) | tecnico@protec-demo.cl | TecnicoDemo2026! |
| Auditor (solo lectura) | auditor@protec-demo.cl | AuditorDemo2026! |

### Paso 8 — Simular los ESP32 (en una SEGUNDA terminal, en la misma carpeta)

```bash
python3 simulador/simulador.py nodos --rapido
```

En Windows usa `python` en vez de `python3`.

- Cada nodo envía una lectura y un latido cada 15 s (`--rapido`); sin esa opción, cada 5 minutos.
- La página **Telemetría** muestra **EN VIVO** y se actualiza sola.
- Mientras corre, puedes escribir comandos y presionar Enter:

| Comando | Qué hace |
| --- | --- |
| `falla PORT-004 sobrecorriente` | Falla crítica inmediata (aviso en la web y alerta nueva) |
| `pausa PORT-002` / `reanudar PORT-002` | El nodo deja de reportar / vuelve (a los ~11 min se marca fuera de línea) |
| `nodos`, `ayuda`, `salir` | — |

Escenarios de falla: `sobrecorriente`, `sobrecalentamiento`, `baja_tension`, `sobretension`,
`corte_energia`, `obstaculo`, `final_carrera`.

Para enviar una sola falla desde otra terminal:

```bash
python3 simulador/simulador.py evento PORT-004 sobrecorriente
```

### Paso 9 — Apagar

En la terminal del simulador escribe `salir`. En la de `npm run dev`, presiona **Ctrl+C**.

---

## 4. Dejar la base de datos como al inicio

Si se hicieron muchas pruebas y quieres los datos demo limpios:

1. Detén el simulador.
2. En https://supabase.com → proyecto → **SQL Editor** → **New query** → pega **todo** el contenido de
   `supabase/base.sql` → **Run**. Si aparece un aviso de "destructive operation", confirma con **Run this query**.
3. Debe decir **"Success. No rows returned"**.
4. Repite el **Paso 5** (`npm run provision:tokens`): base.sql borra los tokens anteriores.
5. En la web, cierra sesión y vuelve a entrar.

---

## 5. Usar un proyecto de Supabase propio (opcional)

Solo si no se usará la base que viene configurada en los `.env`:

1. Crear cuenta y proyecto en https://supabase.com (región **South America (São Paulo)**).
2. Ejecutar `supabase/base.sql` en el **SQL Editor** (como en la sección 4).
3. En **Project Settings → Data API** copiar la **Project URL**, y en **API Keys → Legacy API Keys**
   las claves **anon** y **service_role**.
4. Editar los archivos:

| Archivo | Variable | Valor |
| --- | --- | --- |
| `backend/.env` | `SUPABASE_URL` | Project URL (sin `/rest/v1` al final) |
| `backend/.env` | `SUPABASE_PUBLISHABLE_KEY` | clave anon |
| `backend/.env` | `SUPABASE_SECRET_KEY` | clave service_role (**solo aquí, nunca en el frontend**) |
| `frontend/.env` | `VITE_SUPABASE_URL` | Project URL |
| `frontend/.env` | `VITE_SUPABASE_PUBLISHABLE_KEY` | clave anon |

Si faltan los `.env`, copiar las plantillas: `backend/.env.example` → `backend/.env` y
`frontend/.env.example` → `frontend/.env`. El `DEVICE_TOKEN_PEPPER` debe ser un texto aleatorio de
32 caracteres o más.

5. Continuar desde el **Paso 5** de la sección 3.

---

## 6. Problemas frecuentes

| Síntoma | Solución |
| --- | --- |
| `native WebSocket not found` | Falta el Paso 3 en esa terminal (o instalar Node 22) |
| La web dice **"Failed to fetch"** | El backend no está corriendo: revisa la terminal de `npm run dev` |
| Simulador: `ERR ... Connection refused` | Igual que el anterior: primero `npm run dev` |
| Simulador: `401 ... token inválido` | `npm run provision:tokens` y reiniciar el simulador |
| Simulador: `No existe simulador/tokens.local.json` | Ejecutar el Paso 5 desde la carpeta `portonbomb` |
| `python3` no se reconoce (Windows) | Usar `python` o `py` |
| La web muestra **"MODO DEMO"** | `frontend/.env` sin URL o clave: revisar la sección 5 |
| No se puede iniciar sesión | Ejecutar `base.sql` de nuevo (sección 4) |
| `ESTADO SUPABASE: ⚠️ Modo Demo` | `backend/.env` incompleto: revisar la sección 5 |
| Supabase no responde | En el plan gratuito el proyecto se pausa tras días sin uso: entrar a supabase.com y presionar **Restore project** |
| Puerto 3001 o 5173 ocupado | Cerrar la otra terminal donde quedó corriendo `npm run dev` |

---

## 7. Detalles técnicos (resumen)

- **Envío del ESP32:** lectura + latido cada 5 minutos; fallas críticas al instante. Trama de texto
  `PB1` de ~60 bytes en vez de un JSON de ~370 bytes (formato en `simulador/README.md`).
- **Base de datos:** 15 tablas con Row Level Security; la telemetría usa id `BIGINT` autoincremental
  (serial) y guarda la trama original.
- **Seguridad:** token propio por dispositivo guardado como hash SHA-256 con pepper, validación de
  datos (Zod y formato de trama), límite de solicitudes, cabeceras Helmet, CORS con lista blanca y
  auditoría que no se puede modificar.
- **Roles:** administrador (todo), técnico (solo portones asignados), auditor (solo lectura).
- **Tiempo real:** Supabase Realtime actualiza la web sin recargar; un nodo sin reportar por 11 minutos
  pasa a "fuera de línea".
- **ESP32 físico:** ver `conexion_readme.md`.
