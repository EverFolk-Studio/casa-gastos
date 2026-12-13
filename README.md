<div align="center">
  <img src="https://raw.githubusercontent.com/EverFolk-Studio/casa-gastos/main/assets/banner.png" alt="casa-gastos" width="100%" />
</div>

<div align="center">
  <img src="./docs/icon.png" alt="CasaGastos Logo" width="96" height="96" />
  <h1>CasaGastos</h1>
  <p><strong>Control compartido de gastos del hogar e invernadero para Web, PWA e iOS</strong></p>

  <p>
    <a href="https://everfolk-studio.github.io/casa-gastos/">Web &amp; Privacidad</a> ·
    <a href="#características">Características</a> ·
    <a href="#arquitectura">Arquitectura</a> ·
    <a href="#despliegue-rápido">Despliegue</a>
  </p>

  ![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=flat-square&logo=node.js&logoColor=white)
  ![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?style=flat-square&logo=react&logoColor=black)
  ![Swift](https://img.shields.io/badge/Swift-6.0%20%2B%20SwiftUI-F05138?style=flat-square&logo=swift&logoColor=white)
  ![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?style=flat-square&logo=sqlite&logoColor=white)
  ![Docker](https://img.shields.io/badge/Docker-Multi--stage-2496ED?style=flat-square&logo=docker&logoColor=white)
</div>

---

## Qué es CasaGastos

**CasaGastos** es una aplicación autoalojada (*self-hosted*) diseñada para gestionar la economía doméstica y proyectos paralelos (como un invernadero o segunda residencia) desde un mismo lugar, manteniendo **sincronizados en tiempo real** el navegador, la PWA móvil y la app nativa de iOS.

## Características

| Módulo | Funcionalidad |
|---|---|
| **Listas compartidas** | Crea cuentas de usuario, separa espacios (*Casa*, *Invernadero*, etc.) e invita a tu pareja o amigos por email o código de 8 caracteres. |
| **Cuotas con fecha fin** | Seguimiento automático de hipoteca y préstamos: calcula cuotas restantes, capital pendiente y porcentaje amortizado. |
| **Recibos indefinidos** | Control de suministros continuos (luz, agua, fibra, seguros) con frecuencia **mensual, bimestral, trimestral o anual** y prorrateo mensual. |
| **Compras diarias** | Registro rápido, edición inline y filtrado por categorías con respuesta háptica en iOS. |
| **PWA + iOS Nativo** | Web instalable como PWA en móvil + app nativa en **Swift 6 / SwiftUI** con almacenamiento de sesión en **Keychain**. |
| **Seguridad** | Contraseñas con `scrypt` + sal aleatoria, rate limiting estricto en login/registro, validación de esquemas, CSP y CORS configurable. |

---

## Arquitectura

```text
casa-gastos/
├── backend/          # API REST Express + SQLite (node:sqlite)
│   ├── src/
│   │   ├── calculations.js   # Cálculos de cuotas, fechas fin y prorrateos
│   │   ├── db.js             # Esquema SQLite, índices y migraciones
│   │   └── server.js         # Endpoints Auth, Listas, Fijos, Compras y Summary
│   └── tests/                # Suite de tests con node:test
├── web/              # Frontend React 19 + Tailwind CSS v4 + PWA
├── ios/              # App nativa iOS 17+ (Swift 6, @Observable, XcodeGen)
├── docs/             # Sitio estático para GitHub Pages
└── Dockerfile        # Build multi-stage (Web + API en un contenedor)
```

---

## Despliegue rápido

### Opción 1: Docker (Recomendado)
```bash
docker build -t casa-gastos:latest .
docker run -d \
  --name casa-gastos \
  -p 3001:3001 \
  -e PORT=3001 \
  -e DB_PATH=/app/data/casagastos.db \
  -e CORS_ORIGIN=http://localhost:3001 \
  -v $(pwd)/data:/app/data \
  casa-gastos:latest
```
Accede en `http://localhost:3001`.

### Opción 2: Desarrollo local (Backend + Web)
```bash
# 1. Backend API + tests
cd backend
npm install
npm test
npm start

# 2. Frontend en modo desarrollo (opcional, con proxy /api)
cd ../web
npm install
npm run dev
```

### Opción 3: App iOS (Xcode 16+ / iOS 17+)
```bash
cd ios
cp Config.example.xcconfig Config/Local.xcconfig
xcodegen generate
open CasaGastos.xcodeproj
```
En la pantalla de acceso o Ajustes de la app iOS, configura la URL de tu servidor (por defecto `http://localhost:3001`).

---

## Privacidad y Licencia

CasaGastos funciona 100 % bajo tu control sin telemetría ni rastreadores de terceros. Consulta la [Política de Privacidad](https://everfolk-studio.github.io/casa-gastos/privacy.html).
