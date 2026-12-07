// Money is stored as integer cents (BIGINT *_cents columns). The API keeps its dollar fields
// (e.g. price_usd) so existing clients are unchanged: dollars are converted at the edge, exactly.

const MAX_CENTS = 100_000_000_000_00n; // 100 billion dollars, well inside BIGINT and safe-integer range

// A JS number's shortest round-trip decimal string, written without an exponent (no rounding).
function numberToPlainDecimal(n) {
  const s = String(n);
  const m = /^(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(s);
  if (!m) return s;
  const digits = m[1] + (m[2] || '');
  const point = m[1].length + Number(m[3]);
  if (point <= 0) return `0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return digits + '0'.repeat(point - digits.length);
  return `${digits.slice(0, point)}.${digits.slice(point)}`;
}

// Exact decimal-string conversion (no binary floating point, no pre-rounding): "12.345" -> 1235
// cents. Rounds half away from zero; only non-negative amounts are accepted.
export function dollarsToCents(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('Invalid amount');
  const s = typeof value === 'number' ? numberToPlainDecimal(value) : String(value).trim();
  const m = /^(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) throw new RangeError('Invalid amount');
  const frac = (m[2] || '').padEnd(3, '0');
  let cents = BigInt(m[1]) * 100n + BigInt(frac.slice(0, 2));
  if (frac.charCodeAt(2) >= 53) cents += 1n; // third decimal digit >= 5: half (or more) rounds away from zero
  if (cents > MAX_CENTS) throw new RangeError('Amount out of range');
  return Number(cents);
}

export function centsToDollars(cents) {
  if (cents === null || cents === undefined) return null;
  const n = BigInt(cents);
  const whole = n / 100n;
  const rem = (n % 100n).toString().padStart(2, '0');
  return `${whole}.${rem}`;
}

// SQL fragment: dollars with two decimals from a cents column (same text shape DECIMAL(10,2) returned).
export const dollarsSql = (col) => `(${col}::numeric / 100)::numeric(14,2)`;
