/**
 * Money helpers. All amounts in the app are integer minor units ("cents").
 * We only offer currencies with 2 decimal places so cents math is uniform.
 */

export const CURRENCIES = [
  { code: "EUR", label: "Euro" },
  { code: "USD", label: "US Dollar" },
  { code: "GBP", label: "British Pound" },
  { code: "CAD", label: "Canadian Dollar" },
  { code: "AUD", label: "Australian Dollar" },
  { code: "NZD", label: "New Zealand Dollar" },
  { code: "CHF", label: "Swiss Franc" },
  { code: "SEK", label: "Swedish Krona" },
  { code: "NOK", label: "Norwegian Krone" },
  { code: "DKK", label: "Danish Krone" },
  { code: "PLN", label: "Polish Złoty" },
  { code: "CZK", label: "Czech Koruna" },
  { code: "INR", label: "Indian Rupee" },
  { code: "BRL", label: "Brazilian Real" },
  { code: "MXN", label: "Mexican Peso" },
  { code: "ZAR", label: "South African Rand" },
  { code: "SGD", label: "Singapore Dollar" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

export function isCurrency(code: string): code is CurrencyCode {
  return CURRENCIES.some((c) => c.code === code);
}

// A fixed locale keeps server and client output identical (no hydration
// mismatches) while still giving correct symbols per currency.
const LOCALE = "en-US";
const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, decimals: boolean) {
  const key = `${currency}:${decimals}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: decimals ? 2 : 0,
      maximumFractionDigits: 2,
    });
    formatters.set(key, f);
  }
  return f;
}

/** €45 for whole amounts, €45.50 otherwise. Always positive unless `signed`. */
export function formatMoney(
  cents: number,
  currency: string,
  opts: { signed?: boolean; alwaysDecimals?: boolean } = {},
) {
  const abs = Math.abs(cents);
  const decimals = opts.alwaysDecimals || abs % 100 !== 0;
  const text = formatter(currency, decimals).format(abs / 100);
  if (opts.signed && cents !== 0) return (cents > 0 ? "+" : "−") + text;
  return cents < 0 && !opts.signed ? `−${text}` : text;
}

export function currencySymbol(currency: string) {
  return (
    formatter(currency, false)
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? currency
  );
}

/**
 * Parse what people actually type on a phone keyboard into cents.
 * Accepts "12", "12.5", "12,50", "1,234.56", "1.234,56", "€ 12". Returns null
 * when the input isn't a valid positive amount.
 */
export function parseAmountToCents(input: string): number | null {
  let s = input.replace(/[^\d.,-]/g, "").trim();
  if (!s || s.includes("-")) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  const decimalSep = lastDot > lastComma ? "." : lastComma > lastDot ? "," : null;

  if (decimalSep) {
    const idx = s.lastIndexOf(decimalSep);
    const fraction = s.slice(idx + 1);
    // "1,234" (3 digits after the only separator) is a thousands separator.
    const onlyOneSep = s.split(decimalSep).length === 2 && !s.includes(decimalSep === "." ? "," : ".");
    if (onlyOneSep && fraction.length === 3) {
      s = s.replace(/[.,]/g, "");
    } else {
      const whole = s.slice(0, idx).replace(/[.,]/g, "");
      s = `${whole || "0"}.${fraction.replace(/[.,]/g, "")}`;
    }
  }

  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isFinite(cents) || cents <= 0 || cents > 100_000_000) return null;
  return cents;
}

/** Cents → plain editable string ("45.5" → "45.50"). */
export function centsToInput(cents: number) {
  return (cents / 100).toFixed(2);
}
