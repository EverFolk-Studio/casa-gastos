# SPEC.md — CasaGastos (Control de Gastos del Hogar)

## 1. Propósito
Aplicación compartida (Web + iOS nativa + Backend SQLite) para gestionar la economía doméstica entre 2 miembros del hogar: ingresos mensuales, gastos fijos recurrentes, seguimiento de préstamos/hipoteca con fecha fin y cálculo de capital pendiente, registro rápido de compras diarias y recordatorios de vencimientos próximos.

## 2. Usuarios del Hogar
- **Perfiles configurables** (por defecto 2 miembros, ej. "Óscar" y "Pareja", editables en Ajustes).
- Cada ingreso, gasto fijo o compra indica quién lo paga (`member_id`) o si es **Compartido (50/50)**.
- Cálculo de balance conjunto y reparto mensual ("quién ha aportado cuánto").

## 3. Modelo de Datos y Reglas de Negocio

### A. Ingresos (`incomes`)
- `id`, `title` (ej. Nómina), `amount` (€), `member_id`, `month` (`YYYY-MM`), `is_recurring` (si se repite cada mes).

### B. Gastos Fijos y Préstamos (`fixed_expenses`)
- `id`, `name` (ej. Hipoteca, Préstamo Coche, Agua, Luz, Internet), `category` (`hipoteca`, `prestamo`, `suministros`, `seguros`, `suscripciones`, `otros`), `amount` (cuota mensual €), `billing_day` (día de cargo 1-31), `frequency` (`monthly`, `bimonthly`, `quarterly`, `annual`), `member_id` (o `shared`), `is_active`.
- **Campos específicos de Préstamo / Hipoteca (`is_loan = true`)**:
  - `start_date` (`YYYY-MM-DD`, opcional)
  - `end_date` (`YYYY-MM-DD`, fecha fin del préstamo/hipoteca)
  - `total_amount` (importe total inicial opcional)
  - `remaining_override` (ajuste manual opcional del capital pendiente si hay amortizaciones)
- **Cálculo automático de "cuánto queda por pagar"**:
  - `months_remaining`: meses entre hoy y `end_date` (teniendo en cuenta `billing_day` del mes actual).
  - `remaining_estimated`: `months_remaining * amount` (o `remaining_override` si se definió, menos cuotas pagadas desde el ajuste).
  - `progress_percent`: porcentaje pagado entre `start_date` y `end_date` (si existe `start_date`).

### C. Gastos Variables / Compras (`expenses`)
- `id`, `title` (ej. Mercadona, Farmacia, Gasolina), `amount` (€), `category` (`supermercado`, `hogar`, `restaurantes`, `transporte`, `salud`, `ocio`, `otros`), `date` (`YYYY-MM-DD`), `member_id` (o `shared`), `notes`.

## 4. Vistas Principales (Web e iOS)
1. **Resumen (Dashboard):**
   - Balance del mes: `Ingresos - Gastos Fijos (prorrateados/del mes) - Compras = Disponible`.
   - Barra de reparto entre miembros del hogar.
   - **Próximos vencimientos** (recibos y cuotas en los próximos 7–15 días).
   - **Gráfica por categorías** (fijos + compras del mes).
2. **Fijos y Préstamos:**
   - Lista separada en *Préstamos e Hipoteca* (con barra de progreso, fecha fin, meses restantes y capital pendiente) y *Suministros y Recibos* (con día de cobro y frecuencia).
   - Alta/edición/eliminación con cálculo en vivo.
3. **Compras y Gastos:**
   - Registro rápido (importe, concepto, categoría, fecha, quién paga).
   - Filtro por mes y categoría, total del mes y listado cronológico.
4. **Ajustes:**
   - Nombres de los 2 miembros del hogar.
   - Gestión de ingresos mensuales.
   - URL del servidor (en iOS, por defecto `http://localhost:3001`).

## 5. Restricciones Técnicas
- **Local-First:** Todo corre en `localhost` (`3001` backend/API, `5173` web dev, Simulator iOS).
- **Privacidad:** Cero IPs reales, contraseñas o rutas personales en el código.
