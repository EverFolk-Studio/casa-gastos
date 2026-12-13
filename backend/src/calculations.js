export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function parseISODate(str) {
  if (!str || typeof str !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month || d.getUTCDate() !== day) {
    return null;
  }
  return d;
}

export function formatISODate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toUTCDateOnly(date = new Date()) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export function monthlyEquivalent(amount, frequency = 'monthly') {
  const num = Number(amount) || 0;
  switch (frequency) {
    case 'bimonthly':
      return round2(num / 2);
    case 'quarterly':
      return round2(num / 3);
    case 'annual':
      return round2(num / 12);
    case 'monthly':
    default:
      return round2(num);
  }
}

export function frequencyStepMonths(frequency = 'monthly') {
  switch (frequency) {
    case 'bimonthly':
      return 2;
    case 'quarterly':
      return 3;
    case 'annual':
      return 12;
    case 'monthly':
    default:
      return 1;
  }
}

export function computeLoanMetrics(item, referenceDate = new Date()) {
  const today = toUTCDateOnly(referenceDate);
  const end = parseISODate(item.end_date);
  const start = parseISODate(item.start_date);
  const billingDay = Math.min(31, Math.max(1, Number(item.billing_day) || 1));
  const amount = Number(item.amount) || 0;
  const step = frequencyStepMonths(item.frequency);

  let monthsRemaining = 0;
  if (end && end >= today) {
    let y = today.getUTCFullYear();
    let m = today.getUTCMonth();
    const endY = end.getUTCFullYear();
    const endM = end.getUTCMonth();

    while (y < endY || (y === endY && m <= endM)) {
      const day = Math.min(billingDay, daysInMonth(y, m));
      const billDate = new Date(Date.UTC(y, m, day));
      if (billDate >= today && billDate <= end) {
        monthsRemaining += 1;
        m += step;
      } else {
        m += 1;
      }
      while (m > 11) {
        m -= 12;
        y += 1;
      }
    }
  }

  const calculatedRemaining = round2(monthsRemaining * amount);
  const hasOverride = item.remaining_override !== null && item.remaining_override !== undefined;
  const remainingAmount = hasOverride ? round2(Math.max(0, Number(item.remaining_override))) : calculatedRemaining;

  let progressPercent = 0;
  if (start && end && end > start) {
    const totalMs = end.getTime() - start.getTime();
    const elapsedMs = Math.min(totalMs, Math.max(0, today.getTime() - start.getTime()));
    progressPercent = round2((elapsedMs / totalMs) * 100);
  } else if (item.total_amount && Number(item.total_amount) > 0) {
    const total = Number(item.total_amount);
    progressPercent = round2(Math.min(100, Math.max(0, ((total - remainingAmount) / total) * 100)));
  }

  return {
    months_remaining: monthsRemaining,
    remaining_amount: remainingAmount,
    progress_percent: progressPercent
  };
}

export function getNextBillingInfo(billingDay, referenceDate = new Date()) {
  const today = toUTCDateOnly(referenceDate);
  const dayPref = Math.min(31, Math.max(1, Number(billingDay) || 1));

  let y = today.getUTCFullYear();
  let m = today.getUTCMonth();
  let candidateDay = Math.min(dayPref, daysInMonth(y, m));
  let candidate = new Date(Date.UTC(y, m, candidateDay));

  if (candidate < today) {
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    candidateDay = Math.min(dayPref, daysInMonth(y, m));
    candidate = new Date(Date.UTC(y, m, candidateDay));
  }

  const daysUntil = Math.round((candidate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return {
    next_billing_date: formatISODate(candidate),
    days_until: daysUntil
  };
}
