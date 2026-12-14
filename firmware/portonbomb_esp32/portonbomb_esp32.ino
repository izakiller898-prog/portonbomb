#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Preferences.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <time.h>
#include <math.h>

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Falta secrets.h: copie secrets.example.h como secrets.h y complete sus datos"
#endif

#ifndef MODO_PUENTE_SERIAL
#define MODO_PUENTE_SERIAL 0
#endif

static const char* FIRMWARE_VERSION = "v2.0.0";

static const int PIN_CORRIENTE = 34;
static const int PIN_VOLTAJE = 35;
static const int PIN_BATERIA = 32;
static const int PIN_TEMPERATURA = 4;
static const int PIN_FOTOCELULA = 18;
static const int PIN_FC_ABIERTO = 19;
static const int PIN_FC_CERRADO = 21;

static const float ADC_MAX = 4095.0f;
static const float ADC_VREF = 3.3f;
static const float ACS712_MV_POR_AMPERE = 66.0f;
static const float ACS712_DIVISOR = 1.5f;
static const float ZMPT_FACTOR_CALIBRACION = 233.0f;
static const float BATERIA_DIVISOR = 2.0f;
static const float BATERIA_V_MIN = 3.30f;
static const float BATERIA_V_MAX = 4.20f;

static const uint32_t INTERVALO_REPORTE_MS = 5UL * 60UL * 1000UL;
static const uint32_t INTERVALO_MUESTREO_MS = 1000UL;
static const uint32_t TIMEOUT_HTTP_MS = 5000UL;
static const uint32_t ESPERA_REINTENTO_MS = 15000UL;
static const uint8_t LECTURAS_PARA_CONFIRMAR = 3;

static const float LIMITE_CORRIENTE_A = 10.0f;
static const float LIMITE_TEMPERATURA_C = 75.0f;
static const float LIMITE_TENSION_BAJA_V = 180.0f;
static const float LIMITE_TENSION_ALTA_V = 250.0f;
static const float UMBRAL_SIN_RED_V = 50.0f;

static const uint8_t BIT_FOTOCELULA = 1;
static const uint8_t BIT_ABIERTO = 2;
static const uint8_t BIT_CERRADO = 4;
static const uint8_t BIT_RED = 8;

struct Lectura {
  float voltaje;
  float corriente;
  float temperatura;
  bool temperaturaValida;
  int bateria;
  uint8_t bits;
};

enum Falla : uint8_t {
  F_SOBRECORRIENTE,
  F_SOBRECALENTAMIENTO,
  F_TENSION_BAJA,
  F_TENSION_ALTA,
  F_CORTE_ENERGIA,
  F_OBSTACULO,
  F_TOTAL
};

static const char* CODIGOS_FALLA[F_TOTAL] = {
  "OVERCURRENT", "OVERHEAT", "UNDERVOLTAGE", "OVERVOLTAGE", "POWER_LOSS", "OBSTACLE_DETECTED"
};

static const uint8_t COLA_MAX = 24;
static String cola[COLA_MAX];
static uint8_t colaInicio = 0;
static uint8_t colaCantidad = 0;

static OneWire oneWire(PIN_TEMPERATURA);
static DallasTemperature sondaTemperatura(&oneWire);
static Preferences nvs;

static uint32_t secuencia = 0;
static uint32_t ultimoReporte = 0;
static uint32_t ultimoMuestreo = 0;
static uint32_t ultimoReintento = 0;
static uint8_t contadorFalla[F_TOTAL] = {0};
static bool fallaActiva[F_TOTAL] = {false};
static Lectura ultima = {0, 0, 0, false, 100, BIT_FOTOCELULA | BIT_RED};

uint32_t siguienteSecuencia() {
  secuencia++;
  nvs.putUInt("seq", secuencia);
  return secuencia;
}

uint32_t horaUnix() {
  time_t ahora = time(nullptr);
  return ahora > 1700000000 ? static_cast<uint32_t>(ahora) : 0;
}

static float offsetCorriente = ADC_MAX / 2.0f;

float mediaCanal(int pin, uint16_t muestras) {
  double suma = 0;
  for (uint16_t i = 0; i < muestras; i++) {
    suma += analogRead(pin);
    delayMicroseconds(400);
  }
  return static_cast<float>(suma / muestras);
}

float rmsCanal(int pin, uint16_t muestras, float referencia, bool usarMediaComoReferencia) {
  double suma = 0;
  double sumaCuadrados = 0;
  for (uint16_t i = 0; i < muestras; i++) {
    double v = analogRead(pin);
    suma += v;
    sumaCuadrados += (v - referencia) * (v - referencia);
    delayMicroseconds(400);
  }
  if (usarMediaComoReferencia) {
    double media = suma / muestras;
    double desplazamiento = media - referencia;
    sumaCuadrados -= muestras * desplazamiento * desplazamiento;
  }
  double cuadradoMedio = sumaCuadrados / muestras;
  return cuadradoMedio > 0 ? static_cast<float>(sqrt(cuadradoMedio)) : 0.0f;
}

Lectura leerSensores() {
  Lectura l;
  float rmsI = rmsCanal(PIN_CORRIENTE, 250, offsetCorriente, false);
  float voltsI = rmsI * ADC_VREF / ADC_MAX * ACS712_DIVISOR;
  l.corriente = voltsI * 1000.0f / ACS712_MV_POR_AMPERE;
  if (l.corriente < 0.15f) l.corriente = 0.0f;

  float rmsV = rmsCanal(PIN_VOLTAJE, 250, ADC_MAX / 2.0f, true);
  l.voltaje = rmsV * ADC_VREF / ADC_MAX * ZMPT_FACTOR_CALIBRACION;
  if (l.voltaje < 5.0f) l.voltaje = 0.0f;

  sondaTemperatura.requestTemperatures();
  float t = sondaTemperatura.getTempCByIndex(0);
  l.temperaturaValida = t > -55.0f && t < 125.0f && t != DEVICE_DISCONNECTED_C;
  l.temperatura = l.temperaturaValida ? t : 0.0f;

  float vBat = analogReadMilliVolts(PIN_BATERIA) / 1000.0f * BATERIA_DIVISOR;
  float pct = (vBat - BATERIA_V_MIN) / (BATERIA_V_MAX - BATERIA_V_MIN) * 100.0f;
  l.bateria = constrain(static_cast<int>(lroundf(pct)), 0, 100);

  l.bits = 0;
  if (digitalRead(PIN_FOTOCELULA) == LOW) l.bits |= BIT_FOTOCELULA;
  if (digitalRead(PIN_FC_ABIERTO) == LOW) l.bits |= BIT_ABIERTO;
  if (digitalRead(PIN_FC_CERRADO) == LOW) l.bits |= BIT_CERRADO;
  if (l.voltaje >= UMBRAL_SIN_RED_V) l.bits |= BIT_RED;
  return l;
}

String escala10(float valor) {
  return String(static_cast<long>(lroundf(valor * 10.0f)));
}

int rssiActual() {
  if (MODO_PUENTE_SERIAL || WiFi.status() != WL_CONNECTED) return -120;
  return WiFi.RSSI();
}

String tramaLectura(const Lectura& l, const char* codigo) {
  String t;
  t.reserve(96);
  t += "PB1;";
  t += codigo ? "A;" : "T;";
  t += DEVICE_UID;
  t += ';';
  t += String(siguienteSecuencia());
  t += ';';
  t += String(horaUnix());
  t += ';';
  t += escala10(l.voltaje);
  t += ';';
  t += escala10(l.corriente);
  t += ';';
  if (l.temperaturaValida) t += escala10(l.temperatura);
  t += ';';
  t += String(rssiActual());
  t += ';';
  t += String(l.bateria);
  t += ';';
  t += String(l.bits);
  if (codigo) {
    t += ';';
    t += codigo;
  }
  return t;
}

String tramaLatido(const Lectura& l) {
  String t;
  t.reserve(80);
  t += "PB1;H;";
  t += DEVICE_UID;
  t += ';';
  t += String(siguienteSecuencia());
  t += ';';
  t += String(horaUnix());
  t += ';';
  t += FIRMWARE_VERSION;
  t += ';';
  t += String(rssiActual());
  t += ';';
  t += String(l.bateria);
  t += ';';
  t += String(millis() / 1000UL);
  return t;
}

void encolar(const String& trama) {
  if (colaCantidad == COLA_MAX) {
    colaInicio = (colaInicio + 1) % COLA_MAX;
    colaCantidad--;
    Serial.println(F("[cola] llena: se descarta la trama más antigua"));
  }
  cola[(colaInicio + colaCantidad) % COLA_MAX] = trama;
  colaCantidad++;
}

int postearCon(WiFiClient& cliente, const String& url, const String& trama) {
  HTTPClient http;
  if (!http.begin(cliente, url)) return -1;
  http.setTimeout(TIMEOUT_HTTP_MS);
  http.addHeader("Content-Type", "text/plain");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int codigo = http.POST(trama);
  http.end();
  return codigo;
}

int postear(const String& trama) {
  String url = String(API_BASE_URL) + "/api/v1/ingest/frame";
  if (url.startsWith("https://")) {
#ifdef API_CA_CERT
    WiFiClientSecure clienteSeguro;
    clienteSeguro.setCACert(API_CA_CERT);
    return postearCon(clienteSeguro, url, trama);
#else
    Serial.println(F("[http] HTTPS requiere definir API_CA_CERT en secrets.h"));
    return -1;
#endif
  }
  WiFiClient clientePlano;
  return postearCon(clientePlano, url, trama);
}

bool horaLista() {
  return horaUnix() != 0;
}

void repararHora(String& trama) {
  int p = -1;
  for (int i = 0; i < 4; i++) {
    p = trama.indexOf(';', p + 1);
    if (p < 0) return;
  }
  int q = trama.indexOf(';', p + 1);
  if (q < 0) return;
  if (trama.substring(p + 1, q) == "0") {
    trama = trama.substring(0, p + 1) + String(horaUnix()) + trama.substring(q);
  }
}

void enviar(const String& trama) {
  Serial.println(trama);
  if (MODO_PUENTE_SERIAL) return;

  if (WiFi.status() != WL_CONNECTED || !horaLista()) {
    encolar(trama);
    return;
  }
  int codigo = postear(trama);
  if (codigo == 200) return;

  Serial.printf("[http] respuesta %d\n", codigo);
  if (codigo <= 0 || codigo == 429 || codigo >= 500) {
    encolar(trama);
  }
}

void vaciarCola() {
  if (MODO_PUENTE_SERIAL || colaCantidad == 0) return;
  if (WiFi.status() != WL_CONNECTED || !horaLista()) return;
  if (millis() - ultimoReintento < ESPERA_REINTENTO_MS) return;
  ultimoReintento = millis();

  while (colaCantidad > 0) {
    String& trama = cola[colaInicio];
    repararHora(trama);
    int codigo = postear(trama);
    if (codigo <= 0 || codigo == 429 || codigo >= 500) {
      Serial.printf("[cola] reintento fallido (%d), quedan %u\n", codigo, colaCantidad);
      return;
    }
    cola[colaInicio] = String();
    colaInicio = (colaInicio + 1) % COLA_MAX;
    colaCantidad--;
  }
  Serial.println(F("[cola] tramas pendientes enviadas"));
}

void conectarWiFi() {
  if (MODO_PUENTE_SERIAL) return;
  static uint32_t ultimoIntento = 0;
  if (WiFi.status() == WL_CONNECTED) return;
  if (ultimoIntento != 0 && millis() - ultimoIntento < 10000UL) return;
  ultimoIntento = millis();
  Serial.printf("[wifi] conectando a %s...\n", WIFI_SSID);
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

bool condicionFalla(Falla f, const Lectura& l) {
  switch (f) {
    case F_SOBRECORRIENTE: return l.corriente > LIMITE_CORRIENTE_A;
    case F_SOBRECALENTAMIENTO: return l.temperaturaValida && l.temperatura > LIMITE_TEMPERATURA_C;
    case F_TENSION_BAJA: return l.voltaje >= UMBRAL_SIN_RED_V && l.voltaje < LIMITE_TENSION_BAJA_V;
    case F_TENSION_ALTA: return l.voltaje > LIMITE_TENSION_ALTA_V;
    case F_CORTE_ENERGIA: return (l.bits & BIT_RED) == 0;
    case F_OBSTACULO: return (l.bits & BIT_FOTOCELULA) == 0 && l.corriente > 0.5f;
    default: return false;
  }
}

void revisarFallas(const Lectura& l) {
  for (uint8_t i = 0; i < F_TOTAL; i++) {
    Falla f = static_cast<Falla>(i);
    if (condicionFalla(f, l)) {
      if (contadorFalla[i] < 255) contadorFalla[i]++;
      if (!fallaActiva[i] && contadorFalla[i] >= LECTURAS_PARA_CONFIRMAR) {
        fallaActiva[i] = true;
        Serial.printf("[falla] %s confirmada: envío inmediato\n", CODIGOS_FALLA[i]);
        enviar(tramaLectura(l, CODIGOS_FALLA[i]));
      }
    } else {
      contadorFalla[i] = 0;
      fallaActiva[i] = false;
    }
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.printf("\nPortonBomb %s — nodo %s\n", FIRMWARE_VERSION, DEVICE_UID);

  analogReadResolution(12);
  analogSetPinAttenuation(PIN_CORRIENTE, ADC_11db);
  analogSetPinAttenuation(PIN_VOLTAJE, ADC_11db);
  analogSetPinAttenuation(PIN_BATERIA, ADC_11db);
  pinMode(PIN_FOTOCELULA, INPUT_PULLUP);
  pinMode(PIN_FC_ABIERTO, INPUT_PULLUP);
  pinMode(PIN_FC_CERRADO, INPUT_PULLUP);
  sondaTemperatura.begin();
  sondaTemperatura.setResolution(10);
  sondaTemperatura.setWaitForConversion(true);
  Serial.setTimeout(50);

  offsetCorriente = mediaCanal(PIN_CORRIENTE, 500);
  Serial.printf("Cero del sensor de corriente calibrado en %.0f (motor detenido)\n", offsetCorriente);

  nvs.begin("portonbomb", false);
  secuencia = nvs.getUInt("seq", 0);
  Serial.printf("Secuencia restaurada: %lu\n", static_cast<unsigned long>(secuencia));

  if (!MODO_PUENTE_SERIAL) {
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    conectarWiFi();
    configTime(0, 0, "pool.ntp.org", "time.google.com");
  }

  ultima = leerSensores();
  enviar(tramaLatido(ultima));
  ultimoReporte = millis();
}

void loop() {
  conectarWiFi();
  vaciarCola();

  if (millis() - ultimoMuestreo >= INTERVALO_MUESTREO_MS) {
    ultimoMuestreo = millis();
    ultima = leerSensores();
    revisarFallas(ultima);
  }

  if (millis() - ultimoReporte >= INTERVALO_REPORTE_MS) {
    ultimoReporte = millis();
    enviar(tramaLectura(ultima, nullptr));
    enviar(tramaLatido(ultima));
  }

  while (Serial.available()) {
    String linea = Serial.readStringUntil('\n');
    linea.trim();
    if (linea.startsWith("ACK;")) {
      Serial.printf("[puente] %s\n", linea.c_str());
    }
  }

  delay(10);
}
