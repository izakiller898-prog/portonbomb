#!/usr/bin/env python3
import argparse
import json
import queue
import random
import sys
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

VERSION = "PB1"
INTERVALO_REAL = 300
INTERVALO_RAPIDO = 15
BASE = Path(__file__).resolve().parent
TOKENS_POR_DEFECTO = BASE / "tokens.local.json"

BIT_FOTOCELULA = 1
BIT_ABIERTO = 2
BIT_CERRADO = 4
BIT_RED = 8

ESCENARIOS = {
    "sobrecorriente": ("OVERCURRENT", "Motor trabado: corriente sobre el límite"),
    "sobrecalentamiento": ("OVERHEAT", "Temperatura del motor sobre el límite"),
    "baja_tension": ("UNDERVOLTAGE", "Caída de tensión en la red"),
    "sobretension": ("OVERVOLTAGE", "Sobretensión en la red"),
    "corte_energia": ("POWER_LOSS", "Corte de energía: el nodo funciona con batería"),
    "obstaculo": ("OBSTACLE_DETECTED", "Fotocélula interrumpida durante el cierre"),
    "final_carrera": ("LIMIT_SWITCH_FAULT", "El final de carrera no confirmó la posición"),
}


def color(texto, codigo):
    if not sys.stdout.isatty():
        return texto
    return f"\033[{codigo}m{texto}\033[0m"


def ahora():
    return time.strftime("%H:%M:%S")


@dataclass
class Nodo:
    uid: str
    token: str
    porton: str | None = None
    seq: int = 0
    inicio: float = field(default_factory=time.time)
    voltaje: float = 221.0
    temperatura: float = 38.0
    bateria: int = 100
    abierto: bool = False

    def siguiente_seq(self):
        self.seq += 1
        return self.seq

    def lectura_normal(self):
        self.voltaje = min(232.0, max(212.0, self.voltaje + random.uniform(-1.2, 1.2)))
        self.temperatura = min(48.0, max(30.0, self.temperatura + random.uniform(-0.6, 0.8)))
        self.abierto = not self.abierto if random.random() < 0.3 else self.abierto
        en_movimiento = random.random() < 0.35
        corriente = random.uniform(3.8, 5.6) if en_movimiento else random.uniform(0.1, 0.5)
        bits = BIT_FOTOCELULA | BIT_RED | (BIT_ABIERTO if self.abierto else BIT_CERRADO)
        return self.voltaje, corriente, self.temperatura, bits

    def lectura_falla(self, escenario):
        v, i, t, bits = self.lectura_normal()
        if escenario == "sobrecorriente":
            i = random.uniform(11.0, 12.5)
            t = t + 8
            bits &= ~(BIT_ABIERTO | BIT_CERRADO)
        elif escenario == "sobrecalentamiento":
            t = random.uniform(70.0, 76.0)
        elif escenario == "baja_tension":
            v = random.uniform(178.0, 186.0)
        elif escenario == "sobretension":
            v = random.uniform(252.0, 258.0)
        elif escenario == "corte_energia":
            v, i = 0.0, 0.0
            bits &= ~BIT_RED
            self.bateria = max(5, self.bateria - 3)
        elif escenario == "obstaculo":
            i = random.uniform(2.5, 3.5)
            bits &= ~BIT_FOTOCELULA
        elif escenario == "final_carrera":
            bits &= ~(BIT_ABIERTO | BIT_CERRADO)
        return v, i, t, bits

    def rssi(self):
        return random.randint(-72, -55)


def campo(valor):
    return "" if valor is None else str(int(round(valor * 10)))


def trama_lectura(nodo, v, i, t, bits, codigo=None):
    tipo = "A" if codigo else "T"
    partes = [
        VERSION, tipo, nodo.uid, str(nodo.siguiente_seq()), str(int(time.time())),
        campo(v), campo(i), campo(t), str(nodo.rssi()), str(nodo.bateria), str(bits),
    ]
    if codigo:
        partes.append(codigo)
    return ";".join(partes)


def trama_latido(nodo, firmware):
    uptime = int(time.time() - nodo.inicio)
    return ";".join([
        VERSION, "H", nodo.uid, str(nodo.siguiente_seq()), str(int(time.time())),
        firmware, str(nodo.rssi()), str(nodo.bateria), str(uptime),
    ])


class Api:
    def __init__(self, url, timeout=8.0, reintentos=3):
        self.url = url.rstrip("/") + "/api/v1/ingest/frame"
        self.timeout = timeout
        self.reintentos = reintentos

    def enviar(self, token, trama):
        datos = trama.encode("utf-8")
        ultimo_error = None
        for intento in range(1, self.reintentos + 1):
            req = urllib.request.Request(
                self.url,
                data=datos,
                method="POST",
                headers={"Content-Type": "text/plain", "Authorization": f"Bearer {token}"},
            )
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                    return resp.status, json.loads(resp.read().decode("utf-8") or "{}")
            except urllib.error.HTTPError as err:
                cuerpo = err.read().decode("utf-8", "replace")
                try:
                    detalle = json.loads(cuerpo)
                except ValueError:
                    detalle = {"message": cuerpo[:200]}
                if err.code < 500 and err.code != 429:
                    return err.code, detalle
                ultimo_error = f"HTTP {err.code}"
            except (urllib.error.URLError, TimeoutError, ConnectionError) as err:
                ultimo_error = str(getattr(err, "reason", err))
            time.sleep(min(2 ** intento, 8))
        return 0, {"message": f"Sin respuesta del backend tras {self.reintentos} intentos ({ultimo_error})"}


def cargar_nodos(ruta, filtro):
    ruta = Path(ruta)
    if not ruta.exists():
        sys.exit(
            f"No existe {ruta}.\n"
            "Genere los tokens primero desde la raíz del proyecto:  npm run provision:tokens"
        )
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    nodos = [Nodo(uid=d["uid"], token=d["token"], porton=d.get("gate")) for d in datos.get("devices", [])]
    if filtro:
        buscados = {f.upper() for f in filtro}
        nodos = [n for n in nodos if n.uid.upper() in buscados or (n.porton or "").upper() in buscados]
    if not nodos:
        sys.exit("No hay nodos que coincidan con la selección.")
    return nodos, datos.get("api_url")


def mostrar(nodo, trama, estado, resp):
    etiqueta = f"{nodo.uid}" + (f" ({nodo.porton})" if nodo.porton else "")
    if estado == 200:
        marcas = []
        if resp.get("duplicate"):
            marcas.append(color("duplicada", "33"))
        if resp.get("alert_generated"):
            marcas.append(color("ALERTA GENERADA", "1;31"))
        extra = (" · " + " · ".join(marcas)) if marcas else ""
        print(f"[{ahora()}] {color('OK ', '32')} {etiqueta:<28} {trama}{extra}")
    else:
        codigo = str(estado) if estado else "ERR"
        print(f"[{ahora()}] {color(codigo, '1;31')} {etiqueta:<28} {trama}\n          → {resp.get('message', resp)}")


def buscar_nodo(nodos, texto):
    texto = texto.upper()
    for n in nodos:
        if texto in (n.uid.upper(), (n.porton or "").upper()) or n.uid.upper().endswith(texto):
            return n
    return None


def ayuda_consola():
    print(color("\nComandos (escriba y presione Enter mientras corre):", "1"))
    print("  falla <nodo|portón> <escenario>   envía una falla crítica inmediata")
    print("  lectura <nodo|portón>             fuerza una lectura periódica ahora")
    print("  latido <nodo|portón>              fuerza un latido ahora")
    print("  pausa <nodo|portón>               deja de reportar (para probar 'fuera de línea')")
    print("  reanudar <nodo|portón>            vuelve a reportar")
    print("  nodos | ayuda | salir")
    print(f"  Escenarios: {', '.join(ESCENARIOS)}\n")


def modo_nodos(args):
    nodos, url_archivo = cargar_nodos(args.tokens, args.nodos)
    api = Api(args.api or url_archivo or "http://localhost:3001")
    intervalo = args.intervalo or (INTERVALO_RAPIDO if args.rapido else INTERVALO_REAL)
    pausados = set()
    ordenes = queue.Queue()

    print(color(f"Simulador PortonBomb — {len(nodos)} nodos → {api.url}", "1"))
    print(f"Lectura y latido cada {intervalo} s; las fallas críticas se envían al instante.")
    if args.prob_falla:
        print(f"Probabilidad de falla aleatoria por lectura: {args.prob_falla:.0%}")
    ayuda_consola()

    def leer_consola():
        for linea in sys.stdin:
            ordenes.put(linea.strip())
        ordenes.put("salir")

    if sys.stdin.isatty() or args.consola:
        threading.Thread(target=leer_consola, daemon=True).start()

    def enviar(nodo, trama):
        estado, resp = api.enviar(nodo.token, trama)
        mostrar(nodo, trama, estado, resp)

    def ciclo(nodo):
        if nodo.uid in pausados:
            return
        if args.prob_falla and random.random() < args.prob_falla:
            escenario = random.choice(list(ESCENARIOS))
            v, i, t, bits = nodo.lectura_falla(escenario)
            enviar(nodo, trama_lectura(nodo, v, i, t, bits, ESCENARIOS[escenario][0]))
        else:
            enviar(nodo, trama_lectura(nodo, *nodo.lectura_normal()))
        enviar(nodo, trama_latido(nodo, args.firmware))

    for nodo in nodos:
        enviar(nodo, trama_latido(nodo, args.firmware))

    proximo = {n.uid: time.time() + (k * intervalo / max(len(nodos), 1)) for k, n in enumerate(nodos)}
    try:
        while True:
            try:
                orden = ordenes.get(timeout=0.5)
            except queue.Empty:
                orden = None

            if orden:
                partes = orden.split()
                cmd = partes[0].lower()
                if cmd in ("salir", "exit", "q"):
                    break
                if cmd in ("ayuda", "help", "?"):
                    ayuda_consola()
                elif cmd == "nodos":
                    for n in nodos:
                        estado = "pausado" if n.uid in pausados else "activo"
                        print(f"  {n.uid:<20} portón {n.porton or '-':<10} {estado}")
                elif cmd in ("falla", "lectura", "latido", "pausa", "reanudar") and len(partes) >= 2:
                    nodo = buscar_nodo(nodos, partes[1])
                    if not nodo:
                        print(color(f"No encontré el nodo '{partes[1]}'. Use 'nodos' para ver la lista.", "33"))
                    elif cmd == "falla":
                        escenario = partes[2].lower() if len(partes) > 2 else ""
                        if escenario not in ESCENARIOS:
                            print(color(f"Escenario inválido. Opciones: {', '.join(ESCENARIOS)}", "33"))
                        else:
                            print(color(f"→ {ESCENARIOS[escenario][1]}", "35"))
                            v, i, t, bits = nodo.lectura_falla(escenario)
                            enviar(nodo, trama_lectura(nodo, v, i, t, bits, ESCENARIOS[escenario][0]))
                    elif cmd == "lectura":
                        enviar(nodo, trama_lectura(nodo, *nodo.lectura_normal()))
                    elif cmd == "latido":
                        enviar(nodo, trama_latido(nodo, args.firmware))
                    elif cmd == "pausa":
                        pausados.add(nodo.uid)
                        print(color(f"{nodo.uid} dejó de reportar.", "33"))
                    else:
                        pausados.discard(nodo.uid)
                        print(color(f"{nodo.uid} vuelve a reportar.", "32"))
                        ciclo(nodo)
                        proximo[nodo.uid] = time.time() + intervalo
                else:
                    print(color("Comando no reconocido. Escriba 'ayuda'.", "33"))

            t = time.time()
            for nodo in nodos:
                if t >= proximo[nodo.uid]:
                    ciclo(nodo)
                    proximo[nodo.uid] = t + intervalo
    except KeyboardInterrupt:
        pass
    print("\nSimulador detenido.")


def modo_evento(args):
    nodos, url_archivo = cargar_nodos(args.tokens, [args.nodo])
    api = Api(args.api or url_archivo or "http://localhost:3001")
    nodo = nodos[0]
    nodo.seq = int(time.time() * 1000) % 2_000_000_000
    if args.escenario == "lectura":
        trama = trama_lectura(nodo, *nodo.lectura_normal())
    elif args.escenario == "latido":
        trama = trama_latido(nodo, args.firmware)
    else:
        v, i, t, bits = nodo.lectura_falla(args.escenario)
        trama = trama_lectura(nodo, v, i, t, bits, ESCENARIOS[args.escenario][0])
    estado, resp = api.enviar(nodo.token, trama)
    mostrar(nodo, trama, estado, resp)
    sys.exit(0 if estado == 200 else 1)


def modo_puente(args):
    try:
        import serial
    except ImportError:
        sys.exit("El modo puente necesita pyserial:  pip install -r simulador/requirements.txt")

    nodos, url_archivo = cargar_nodos(args.tokens, None)
    tokens = {n.uid: n for n in nodos}
    api = Api(args.api or url_archivo or "http://localhost:3001")

    print(color(f"Puente serie {args.puerto} @ {args.baudios} → {api.url}", "1"))
    print("Reenvía al backend cada línea 'PB1;...' que imprima el ESP32 y le devuelve 'ACK;...'.\n")

    with serial.Serial(args.puerto, args.baudios, timeout=1) as puerto:
        try:
            while True:
                linea = puerto.readline().decode("utf-8", "replace").strip()
                if not linea:
                    continue
                if not linea.startswith(VERSION + ";"):
                    if args.ver_todo:
                        print(color(f"[ESP32] {linea}", "2"))
                    continue
                partes = linea.split(";")
                if len(partes) > 4 and partes[4] == "0":
                    partes[4] = str(int(time.time()))
                    linea = ";".join(partes)
                uid = partes[2] if len(partes) > 2 else ""
                nodo = tokens.get(uid)
                if not nodo:
                    print(color(f"[{ahora()}] Trama de un nodo sin token ({uid}); ignorada.", "33"))
                    puerto.write(b"ACK;ERR;sin_token\n")
                    continue
                estado, resp = api.enviar(nodo.token, linea)
                mostrar(nodo, linea, estado, resp)
                seq = partes[3] if len(partes) > 3 else "?"
                respuesta = f"ACK;{seq};{estado};{1 if resp.get('alert_generated') else 0}\n"
                puerto.write(respuesta.encode())
        except KeyboardInterrupt:
            print("\nPuente detenido.")


def main(argv=None):
    p = argparse.ArgumentParser(
        prog="simulador.py",
        description="Simulador de nodos ESP32 de PortonBomb (trama compacta PB1).",
    )
    p.add_argument("--tokens", default=str(TOKENS_POR_DEFECTO), help="archivo de tokens (npm run provision:tokens)")
    p.add_argument("--api", help="URL del backend (por defecto la del archivo de tokens)")
    p.add_argument("--firmware", default="v2.0.0-sim")
    sub = p.add_subparsers(dest="modo", required=True)

    s = sub.add_parser("nodos", help="simula todos los nodos reportando periódicamente")
    s.add_argument("--nodos", nargs="*", help="UID o código de portón a simular (por defecto todos)")
    s.add_argument("--rapido", action="store_true", help=f"reporta cada {INTERVALO_RAPIDO} s en vez de 5 min (demo)")
    s.add_argument("--intervalo", type=int, help="segundos entre reportes")
    s.add_argument("--prob-falla", type=float, default=0.0, help="probabilidad 0-1 de falla aleatoria por lectura")
    s.add_argument("--consola", action="store_true", help="leer comandos aunque stdin no sea una terminal")
    s.set_defaults(func=modo_nodos)

    e = sub.add_parser("evento", help="envía una sola trama y termina")
    e.add_argument("nodo", help="UID del nodo o código de portón")
    e.add_argument("escenario", choices=["lectura", "latido", *ESCENARIOS])
    e.set_defaults(func=modo_evento)

    b = sub.add_parser("puente", help="reenvía al backend lo que el ESP32 envía por USB/serie")
    b.add_argument("--puerto", default="/dev/ttyUSB0", help="ej. /dev/ttyUSB0, /dev/ttyACM0 o COM3")
    b.add_argument("--baudios", type=int, default=115200)
    b.add_argument("--ver-todo", action="store_true", help="mostrar también los mensajes de depuración del ESP32")
    b.set_defaults(func=modo_puente)

    args = p.parse_args(argv)
    if getattr(args, "intervalo", None) is not None and args.intervalo < 5:
        p.error("--intervalo debe ser >= 5 segundos")
    if getattr(args, "prob_falla", 0) and not 0 <= args.prob_falla <= 1:
        p.error("--prob-falla debe estar entre 0 y 1")
    args.func(args)


if __name__ == "__main__":
    main()
