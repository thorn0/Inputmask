/*
 Exact arbitrary-precision decimal arithmetic for the numeric extension.
 Uses BigInt scaled integers so values beyond Number.MAX_SAFE_INTEGER (#2715)
 and fractional steps/multipliers stay exact without scientific notation.
 */

export function dec(neg = false, int = "", frac = null) {
  return { neg: Boolean(neg), int, frac };
}

export const ZERO = Object.freeze(dec(false, "0", null));

export function hasDigits(d) {
  return Boolean(d.int || d.frac);
}

// Convert Unicode Decimal_Number (Nd) runs to ASCII digits while leaving display script untouched.
export function toAsciiDigits(text) {
  if (!text || /^[\d.]*$/.test(text)) return text || "";
  return text.replace(/\p{Nd}/gu, (ch) => {
    if (ch <= "9") return ch;
    const code = ch.codePointAt(0);
    let base = code;
    while (/\p{Nd}/u.test(String.fromCodePoint(base - 1))) base--;
    return String((code - base) % 10);
  });
}

export function isZeroDecimal(d) {
  return !/[1-9]/.test(toAsciiDigits(d.int + (d.frac || "")));
}

export function normalizeDecimal(neg, intStr, fracStr) {
  const int = toAsciiDigits(intStr || "0").replace(/^0+(?=\d)/, "") || "0";
  const frac = toAsciiDigits(fracStr || "").replace(/0+$/, "");
  if (int === "0" && !frac) return ZERO;
  return dec(neg, int, frac || null);
}

export function negateDecimal(d) {
  return isZeroDecimal(d) ? ZERO : dec(!d.neg, d.int, d.frac);
}

export function absDecimal(d) {
  return d.neg ? dec(false, d.int, d.frac) : d;
}

export function parseDecimal(value) {
  if (value == null) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const [mantissa, exp = 0] = String(Math.abs(value)).split("e"),
      [i, f = ""] = mantissa.split("."),
      digits = i + f,
      pt = i.length + Number(exp);
    if (pt <= 0)
      return normalizeDecimal(value < 0, "0", "0".repeat(-pt) + digits);
    if (pt >= digits.length) {
      return normalizeDecimal(value < 0, digits.padEnd(pt, "0"), "");
    }
    return normalizeDecimal(value < 0, digits.slice(0, pt), digits.slice(pt));
  }
  const s = String(value).trim();
  const m = /^([+-])?(\p{Nd}*)(?:\.(\p{Nd}*))?(?:[eE]([+-]?\d+))?$/u.exec(s);
  if (!m || (!m[2] && !m[3])) return null;
  const exp = m[4] ? Number(m[4]) : 0;
  if (!Number.isFinite(exp) || Math.abs(exp) > 10000) return null;
  const intPart = toAsciiDigits(m[2]),
    fracPart = toAsciiDigits(m[3] || ""),
    digits = intPart + fracPart,
    pt = intPart.length + exp;
  if (pt <= 0)
    return normalizeDecimal(m[1] === "-", "0", "0".repeat(-pt) + digits);
  if (pt >= digits.length) {
    return normalizeDecimal(m[1] === "-", digits.padEnd(pt, "0"), "");
  }
  return normalizeDecimal(m[1] === "-", digits.slice(0, pt), digits.slice(pt));
}

function scale(d) {
  return d.frac ? d.frac.length : 0;
}

function toBigInt(d, places) {
  const digits =
    (toAsciiDigits(d.int) || "0") +
    toAsciiDigits(d.frac || "").padEnd(places, "0");
  return BigInt((d.neg ? "-" : "") + digits);
}

function fromBigInt(n, places, trimFrac = false) {
  const neg = n < 0,
    digits = String(neg ? -n : n).padStart(places + 1, "0"),
    pt = digits.length - places;
  let frac = places > 0 ? digits.slice(pt) : "";
  if (trimFrac) frac = frac.replace(/0+$/, "");
  return dec(neg, digits.slice(0, pt), frac || null);
}

export function compareDecimal(a, b) {
  const places = Math.max(scale(a), scale(b));
  const diff = toBigInt(a, places) - toBigInt(b, places);
  return diff < 0 ? -1 : diff > 0 ? 1 : 0;
}

export function calculateDecimal(a, b, multiply) {
  if (multiply) {
    const prod = toBigInt(a, scale(a)) * toBigInt(b, scale(b));
    return fromBigInt(prod, scale(a) + scale(b), true);
  }
  const places = Math.max(scale(a), scale(b));
  return fromBigInt(toBigInt(a, places) + toBigInt(b, places), places, true);
}

export function roundDecimal(d, maxDigits, roundingFN = Math.round) {
  if (!isFinite(maxDigits)) return d;
  const places = Math.max(0, Math.floor(maxDigits));
  if (scale(d) <= places) return d;
  const n = toBigInt(d, scale(d)),
    factor = BigInt("1" + "0".repeat(scale(d) - places)),
    rem = n % factor;
  let q = n / factor;
  if (roundingFN === Math.round) {
    if (rem * BigInt(2) >= factor) q++;
    if (rem * BigInt(2) < -factor) q--;
  } else if (roundingFN === Math.floor) {
    if (rem < 0) q--;
  } else if (roundingFN === Math.ceil) {
    if (rem > 0) q++;
  } else if (roundingFN !== Math.trunc && typeof roundingFN === "function") {
    const tail = toAsciiDigits(d.frac).slice(places),
      lastDigit = Number(q % BigInt(10)),
      sampleTail =
        tail.length > 14
          ? tail.slice(0, 14) + (/[1-9]/.test(tail.slice(14)) ? "1" : "0")
          : tail,
      sample = Number(
        (d.neg ? "-" : "") + Math.abs(lastDigit) + "." + sampleTail
      );
    q += BigInt(roundingFN(sample) - lastDigit);
  }
  return fromBigInt(q, places, true);
}
