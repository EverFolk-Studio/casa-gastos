export const FIXED_CATEGORIES = [
  { id: 'hipoteca', label: 'Hipoteca', color: '#1B6B4A' },
  { id: 'prestamo', label: 'Préstamo', color: '#B7791F' },
  { id: 'suministros', label: 'Suministros (Luz/Agua)', color: '#2B5B84' },
  { id: 'seguros', label: 'Seguros', color: '#5B4E77' },
  { id: 'suscripciones', label: 'Internet y Suscripciones', color: '#4A6B6F' },
  { id: 'otros', label: 'Otros fijos', color: '#6E6A61' }
];

export const VARIABLE_CATEGORIES = [
  { id: 'supermercado', label: 'Supermercado', color: '#1B6B4A' },
  { id: 'hogar', label: 'Hogar', color: '#2B5B84' },
  { id: 'restaurantes', label: 'Restaurantes y Ocio', color: '#C44D34' },
  { id: 'transporte', label: 'Transporte / Gasolina', color: '#B7791F' },
  { id: 'salud', label: 'Salud / Farmacia', color: '#5B4E77' },
  { id: 'otros', label: 'Otros gastos', color: '#6E6A61' }
];

export const ALL_CATEGORY_MAP = Object.fromEntries(
  [...FIXED_CATEGORIES, ...VARIABLE_CATEGORIES].map((c) => [c.id, c])
);

export const FREQUENCY_LABELS = {
  monthly: 'Mensual',
  bimonthly: 'Bimestral',
  quarterly: 'Trimestral',
  annual: 'Anual'
};

export function formatEUR(value) {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR'
  }).format(Number(value) || 0);
}

export function formatDateES(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
