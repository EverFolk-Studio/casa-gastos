# BUILD_PLAN — CasaGastos

## Estado Actual (máx. 3 líneas)
- **Fase:** Fase 4 (MVP local completado y verificado)
- **Última verificación local:** Backend API (3/3 tests OK), Web build OK, iOS Simulator `iPhone 18 Pro` build & tests OK
- **Bloqueos:** Ninguno

## Mapa de Archivos Vivo (1 línea por archivo clave)
- `SPEC.md` — Especificación funcional, modelo de datos y reglas de negocio.
- `backend/src/server.js` — API REST Express + SQLite (`node:sqlite`) en puerto 3001.
- `backend/src/db.js` — Esquema SQLite, migraciones y cálculos de préstamos/balance.
- `web/` — App Web React + Vite + Tailwind CSS.
- `ios/project.yml` — Definición XcodeGen del proyecto SwiftUI (iOS 17+, Swift 6).

## Hoja de Ruta
- [x] Fase 0: Setup de proyecto, `.gitignore`, `.env.example`, `SPEC.md` y `BUILD_PLAN.md`.
- [x] Fase 1: Backend API + SQLite (miembros, ingresos, fijos/préstamos, compras, resumen).
- [x] Fase 2: Web App responsive (Dashboard, Fijos y Préstamos, Compras, Ajustes).
- [x] Fase 3: App iOS nativa SwiftUI + Swift Testing + PrivacyInfo.
- [x] Fase 4: Verificación local completa (API tests, Web build, Xcode Simulator build & tests).
