/*
 Exact arbitrary-precision decimal arithmetic for the numeric extension.
 All calculations operate on base-10 digit strings so values beyond
 Number.MAX_SAFE_INTEGER (#2715) and fractional steps/multipliers never lose
 precision or emit scientific notation.
 */

// Zero code points of Unicode Decimal_Number (Nd) blocks.
const UNICODE_ZERO_BASES = [
  0x0030, // ASCII 0-9
  0x0660, // Arabic-Indic
  0x06f0, // Extended Arabic-Indic
  0x07c0, // NKo
  0x0966, // Devanagari
  0x09e6, // Bengali
  0x0a66, // Gurmukhi
  0x0ae6, // Gujarati
  0x0b66, // Oriya
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
  0x0de6, // Sinhala
  0x0e50, // Thai
  0x0ed0, // Lao
  0x0f20, // Tibetan
  0x1040, // Myanmar
  0x1090, // Myanmar Shan
  0x17e0, // Khmer
  0x1810, // Mongolian
  0x1946, // Limbu
  0x19d0, // New Tai Lue
  0x1a80, // Tai Tham Hora
  0x1a90, // Tai Tham Tham
  0x1b50, // Balinese
  0x1bb0, // Sundanese
  0x1c40, // Lepcha
  0x1c50, // Ol Chiki
  0xa620, // Vai
  0xa8d0, // Saurashtra
  0xa900, // Kayah Li
  0xa9d0, // Javanese
  0xa9f0, // Myanmar Tai Laing
  0xaa50, // Cham
  0xabf0, // Meetei Mayek
  0xff10 // Fullwidth
];

export const ZERO = Object.freeze({ neg: false, int: "0", frac: "" });

export function toAsciiDigit(ch) {
  if (!ch || ch.length === 0) return "";
  const code = ch.charCodeAt(0);
  if (code >= 0x30 && code <= 0x39) return ch;
  for (let i = 1; i < UNICODE_ZERO_BASES.length; i++) {
    const base = UNICODE_ZERO_BASES[i];
    if (code >= base && code <= base + 9) {
      return String.fromCharCode(0x30 + (code - base));
    }
  }
  return "";
}

export function toAsciiDigits(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const d = toAsciiDigit(str.charAt(i));
    if (d !== "") out += d;
  }
  return out;
}

export function trimLeadingZeros(digits) {
  let i = 0;
  while (i < digits.length - 1 && digits.charCodeAt(i) === 0x30) i++;
  return digits.length === 0 ? "0" : digits.slice(i);
}

export function trimTrailingZeros(digits) {
  let end = digits.length;
  while (end > 0 && digits.charCodeAt(end - 1) === 0x30) end--;
  return digits.slice(0, end);
}

export function normalizeDecimal(neg, intStr, fracStr) {
  const int = trimLeadingZeros(intStr || "0");
  const frac = trimTrailingZeros(fracStr || "");
  if (int === "0" && frac === "") return ZERO;
  return { neg: Boolean(neg), int, frac };
}

export function isZeroDecimal(d) {
  return d.int === "0" && d.frac === "";
}

/**
 * Parse a JS number or canonical decimal string (including scientific notation)
 * into an exact normalized decimal `{ neg, int, frac }`, or `null` if invalid.
 */
export function parseDecimal(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    if (!isFinite(value)) return null;
    value = String(value);
  } else {
    value = String(value).trim();
  }
  if (value === "") return null;

  let neg = false;
  let pos = 0;
  if (value.charAt(0) === "-") {
    neg = true;
    pos = 1;
  } else if (value.charAt(0) === "+") {
    pos = 1;
  }

  let body = value.slice(pos);
  let exp = 0;
  const eIdx = body.search(/[eE]/);
  if (eIdx !== -1) {
    const expStr = body.slice(eIdx + 1);
    if (!/^[+-]?\d+$/.test(expStr)) return null;
    exp = parseInt(expStr, 10);
    if (!isFinite(exp) || Math.abs(exp) > 10000) return null;
    body = body.slice(0, eIdx);
  }

  const dotIdx = body.indexOf(".");
  let rawInt, rawFrac;
  if (dotIdx === -1) {
    rawInt = body;
    rawFrac = "";
  } else {
    if (body.indexOf(".", dotIdx + 1) !== -1) return null;
    rawInt = body.slice(0, dotIdx);
    rawFrac = body.slice(dotIdx + 1);
  }

  let intAscii = "";
  for (let i = 0; i < rawInt.length; i++) {
    const d = toAsciiDigit(rawInt.charAt(i));
    if (d === "") return null;
    intAscii += d;
  }
  let fracAscii = "";
  for (let i = 0; i < rawFrac.length; i++) {
    const d = toAsciiDigit(rawFrac.charAt(i));
    if (d === "") return null;
    fracAscii += d;
  }
  if (intAscii === "" && fracAscii === "") return null;

  if (exp !== 0) {
    const combined = intAscii + fracAscii;
    const decimalPos = intAscii.length + exp;
    if (decimalPos <= 0) {
      intAscii = "0";
      fracAscii = "0".repeat(-decimalPos) + combined;
    } else if (decimalPos >= combined.length) {
      intAscii = combined + "0".repeat(decimalPos - combined.length);
      fracAscii = "";
    } else {
      intAscii = combined.slice(0, decimalPos);
      fracAscii = combined.slice(decimalPos);
    }
  }

  return normalizeDecimal(neg, intAscii, fracAscii);
}

export function compareUint(a, b) {
  a = trimLeadingZeros(a);
  b = trimLeadingZeros(b);
  if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function addUint(a, b) {
  let i = a.length - 1;
  let j = b.length - 1;
  let carry = 0;
  const out = [];
  while (i >= 0 || j >= 0 || carry > 0) {
    const da = i >= 0 ? a.charCodeAt(i--) - 0x30 : 0;
    const db = j >= 0 ? b.charCodeAt(j--) - 0x30 : 0;
    const sum = da + db + carry;
    out.push(String.fromCharCode(0x30 + (sum % 10)));
    carry = sum >= 10 ? 1 : 0;
  }
  return trimLeadingZeros(out.reverse().join(""));
}

// Assumes a >= b (unsigned).
export function subUint(a, b) {
  let i = a.length - 1;
  let j = b.length - 1;
  let borrow = 0;
  const out = [];
  while (i >= 0 || j >= 0) {
    const da = i >= 0 ? a.charCodeAt(i--) - 0x30 : 0;
    const db = j >= 0 ? b.charCodeAt(j--) - 0x30 : 0;
    let diff = da - db - borrow;
    if (diff < 0) {
      diff += 10;
      borrow = 1;
    } else {
      borrow = 0;
    }
    out.push(String.fromCharCode(0x30 + diff));
  }
  return trimLeadingZeros(out.reverse().join(""));
}

export function mulUint(a, b) {
  a = trimLeadingZeros(a);
  b = trimLeadingZeros(b);
  if (a === "0" || b === "0") return "0";
  const res = new Array(a.length + b.length).fill(0);
  for (let i = a.length - 1; i >= 0; i--) {
    const da = a.charCodeAt(i) - 0x30;
    let carry = 0;
    for (let j = b.length - 1; j >= 0; j--) {
      const idx = i + j + 1;
      const prod = da * (b.charCodeAt(j) - 0x30) + res[idx] + carry;
      res[idx] = prod % 10;
      carry = Math.floor(prod / 10);
    }
    res[i] += carry;
  }
  return trimLeadingZeros(res.join(""));
}

export function compareMagnitude(a, b) {
  const intCmp = compareUint(a.int, b.int);
  if (intCmp !== 0) return intCmp;
  const maxFrac = Math.max(a.frac.length, b.frac.length);
  const fa = a.frac.padEnd(maxFrac, "0");
  const fb = b.frac.padEnd(maxFrac, "0");
  if (fa === fb) return 0;
  return fa < fb ? -1 : 1;
}

export function compareDecimal(a, b) {
  if (a.neg !== b.neg) return a.neg ? -1 : 1;
  const mag = compareMagnitude(a, b);
  return a.neg ? -mag : mag;
}

export function negateDecimal(d) {
  if (isZeroDecimal(d)) return ZERO;
  return { neg: !d.neg, int: d.int, frac: d.frac };
}

export function absDecimal(d) {
  if (!d.neg) return d;
  return { neg: false, int: d.int, frac: d.frac };
}

function splitScaled(digits, scale, neg) {
  if (scale <= 0) return normalizeDecimal(neg, digits, "");
  if (digits.length <= scale) {
    return normalizeDecimal(
      neg,
      "0",
      "0".repeat(scale - digits.length) + digits
    );
  }
  const split = digits.length - scale;
  return normalizeDecimal(neg, digits.slice(0, split), digits.slice(split));
}

export function addDecimal(a, b) {
  const scale = Math.max(a.frac.length, b.frac.length);
  const sa = trimLeadingZeros(a.int + a.frac.padEnd(scale, "0"));
  const sb = trimLeadingZeros(b.int + b.frac.padEnd(scale, "0"));
  if (a.neg === b.neg) {
    return splitScaled(addUint(sa, sb), scale, a.neg);
  }
  const cmp = compareUint(sa, sb);
  if (cmp === 0) return ZERO;
  if (cmp > 0) {
    return splitScaled(subUint(sa, sb), scale, a.neg);
  }
  return splitScaled(subUint(sb, sa), scale, b.neg);
}

export function subDecimal(a, b) {
  return addDecimal(a, negateDecimal(b));
}

export function multiplyDecimal(a, b) {
  if (isZeroDecimal(a) || isZeroDecimal(b)) return ZERO;
  const scale = a.frac.length + b.frac.length;
  const prod = mulUint(a.int + a.frac, b.int + b.frac);
  return splitScaled(prod, scale, a.neg !== b.neg);
}

export function roundDecimal(d, maxDigits, roundingFN = Math.round) {
  if (!isFinite(maxDigits)) return d;
  const digits = Math.max(0, Math.floor(maxDigits));
  if (d.frac.length <= digits) return d;

  const tail = d.frac.slice(digits);
  let hasNonZeroTail = false;
  for (let i = 0; i < tail.length; i++) {
    if (tail.charCodeAt(i) !== 0x30) {
      hasNonZeroTail = true;
      break;
    }
  }

  let head = d.int + d.frac.slice(0, digits);
  let deltaMag = 0;

  if (hasNonZeroTail) {
    if (roundingFN === Math.round) {
      const half = "5" + "0".repeat(tail.length - 1);
      if (tail > half || (tail === half && !d.neg)) {
        deltaMag = 1;
      }
    } else if (roundingFN === Math.floor) {
      if (d.neg) deltaMag = 1;
    } else if (roundingFN === Math.ceil) {
      if (!d.neg) deltaMag = 1;
    } else if (roundingFN === Math.trunc) {
      deltaMag = 0;
    } else if (typeof roundingFN === "function") {
      const lastDigit = Number(head.charAt(head.length - 1) || "0");
      let sampleTail = tail.slice(0, 14);
      if (tail.length > 14) {
        sampleTail += /[1-9]/.test(tail.slice(14)) ? "1" : "0";
      }
      const sample = Number((d.neg ? "-" : "") + lastDigit + "." + sampleTail);
      const rounded = roundingFN(sample);
      const targetMag = Math.abs(rounded);
      deltaMag = targetMag - lastDigit;
    }
  }

  if (deltaMag > 0) {
    head = addUint(head, String(deltaMag));
  } else if (deltaMag < 0) {
    const sub = String(-deltaMag);
    head = compareUint(head, sub) >= 0 ? subUint(head, sub) : "0";
  }

  return splitScaled(head, digits, d.neg);
}

export function decimalToString(d, radixPoint = ".") {
  if (!d) return "";
  return (
    (d.neg ? "-" : "") + d.int + (d.frac !== "" ? radixPoint + d.frac : "")
  );
}
