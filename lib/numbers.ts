// Egyptian Arabic keyboards type Arabic-Indic digits (٠١٢٣…) and sometimes
// Persian ones (۰۱۲…). parseInt() returns NaN for both, which made mileage
// entry fail for Arabic users. Normalise to Latin digits before parsing.
export function toLatinDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Parses a user-typed whole number ("37,000", "٣٧٠٠٠", "37 000"). Returns NaN if invalid. */
export function parseUserInt(input: string): number {
  const cleaned = toLatinDigits(input).replace(/[,\s٬.]/g, '');
  if (!/^\d+$/.test(cleaned)) return NaN;
  return parseInt(cleaned, 10);
}
