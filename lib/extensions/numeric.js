/*
 Input Mask plugin extensions
 http://github.com/RobinHerbots/inputmask
 Copyright (c) Robin Herbots
 Licensed under the MIT license
 */
import definitions from "../core/definitions";
import { aliases } from "../core/inputmask";
import { keys } from "../core/keycode";
import $ from "../dependencyLibs/inputmask.dependencyLib";

import { createNumericEngine, toAsciiDigits } from "./numeric-engine";

function extractMasksetUnmasked(inputmask, maskedValue, unmaskedValue, opts) {
  const positions = inputmask?.maskset?.validPositions;
  if (!positions) return unmaskedValue;

  const radix = opts.radixPoint ?? ".",
    prefix = opts.prefix || "",
    suffix = opts.suffix || "",
    displayStr = String(maskedValue ?? ""),
    startLimit = displayStr.startsWith(prefix) ? prefix.length : 0,
    endLimit =
      suffix && displayStr.endsWith(suffix)
        ? displayStr.length - suffix.length
        : positions.length;
  // Keep static radix points only between two dynamic positions.
  let out = "",
    lastDynamicEnd;
  for (let i = 0; i < positions.length; i++) {
    const vp = positions[i];
    if (!vp?.match) continue;
    if (vp.match.static !== true) {
      out += vp.input;
      lastDynamicEnd = out.length;
    } else if (
      lastDynamicEnd !== undefined &&
      vp.input === radix &&
      i >= startLimit &&
      i < endLimit
    ) {
      out += radix;
    }
  }
  out = out.slice(0, lastDynamicEnd);
  return inputmask.isRTL ? out.split("").reverse().join("") : out;
}

function defaultNumericOnUnMask(maskedValue, unmaskedValue, opts) {
  if (this?.engine) {
    return this.engine.getUnmaskedValue();
  }
  if (unmaskedValue === "" && opts.nullable === true) {
    return unmaskedValue;
  }
  // The general mask engine strips all literals, including the radix point.
  const out = extractMasksetUnmasked(this, maskedValue, unmaskedValue, opts);
  if (opts.unmaskAsNumber) {
    const radix = opts.radixPoint ?? ".";
    const ascii = toAsciiDigits(out);
    if (!/[0-9]/.test(ascii)) return NaN;
    const normalized =
      radix && radix !== "." ? ascii.replace(radix, ".") : ascii;
    return Number(normalized);
  }
  return out;
}

function isFallbackNumericComplete(buffer, opts) {
  const out = extractMasksetUnmasked(this, buffer.join(""), "", opts);
  if (!out) return false;
  const radix = opts.radixPoint ?? ".";
  const ascii = toAsciiDigits(out);
  const normalized = radix && radix !== "." ? ascii.replace(radix, ".") : ascii;
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized);
}

const MASK_COUNT_RE = /^(?:9\{(?:\d+,)?(\d+)\}|9+)/,
  MASK_SYNTAX_RE = /[9[\]{}()\\?+|]/;

function readCount(s) {
  const m = MASK_COUNT_RE.exec(s);
  if (!m) return null;
  const n = m[1] ? parseInt(m[1], 10) : m[0].length;
  return n > 0 ? { n, rest: s.slice(m[0].length) } : null;
}

function parseNumericMask(mask, opts) {
  if (typeof mask !== "string" || !mask) return null;
  if (opts.repeat && opts.repeat !== "0") return null;
  for (let i = 0; i < mask.length; i++) {
    const ch = mask.charAt(i);
    if (
      (ch !== "9" && Object.prototype.hasOwnProperty.call(definitions, ch)) ||
      (opts.definitions &&
        Object.prototype.hasOwnProperty.call(opts.definitions, ch))
    ) {
      return null;
    }
  }
  const radix = opts.radixPoint ?? ".",
    prefixEnd = mask.search(MASK_SYNTAX_RE);
  if (prefixEnd === -1) return null;

  let rest = mask.slice(prefixEnd),
    groupSep = "";
  const groups = [],
    isGroupSeparator = (ch) =>
      ",. '".includes(ch) && ch !== radix && (!groupSep || ch === groupSep);

  while (rest) {
    if (radix && rest.startsWith("[" + radix)) break;
    const optional = rest.startsWith("["),
      part = optional ? rest.slice(1) : rest,
      leadSep = optional && groups.length > 0 && isGroupSeparator(part[0]),
      count = readCount(leadSep ? part.slice(1) : part);
    if (count) {
      let after = count.rest;
      const trailSep = optional && !leadSep && isGroupSeparator(after[0]);
      if (trailSep) after = after.slice(1);
      if (optional && !after.startsWith("]")) break;

      if (leadSep) groupSep = part[0];
      if (leadSep || groups.length === 0) groups.push(count.n);
      else groups[groups.length - 1] += count.n;
      if (trailSep) {
        groupSep = count.rest[0];
        groups.push(0);
      }
      rest = optional ? after.slice(1) : after;
      continue;
    }
    const sep = rest[0];
    if (groups[groups.length - 1] > 0 && isGroupSeparator(sep)) {
      const next = rest.slice(1);
      if (
        next.startsWith("9") ||
        (next.startsWith("[9") && !(radix && next.startsWith("[" + radix)))
      ) {
        groupSep = sep;
        groups.push(0);
        rest = next;
        continue;
      }
    }
    break;
  }

  if (groups.length === 0 || groups[groups.length - 1] === 0) return null;
  const maxIntDigits = groups.reduce((a, b) => a + b, 0);

  let digits = 0,
    optFrac = false;
  if (radix && (rest.startsWith(radix) || rest.startsWith("[" + radix))) {
    optFrac = rest.startsWith("[");
    const fracRes = readCount(rest.slice((optFrac ? 1 : 0) + radix.length));
    if (!fracRes || (optFrac && !fracRes.rest.startsWith("]"))) return null;
    digits = fracRes.n;
    rest = optFrac ? fracRes.rest.slice(1) : fracRes.rest;
  }
  if (MASK_SYNTAX_RE.test(rest)) return null;
  // Without decimals only thousands groups (9,999 or 99,99,999) make a number.
  // Other groups can be a code, e.g. 999 99 99.
  if (
    groupSep &&
    digits === 0 &&
    (groups[groups.length - 1] !== 3 || groups[0] > groups[1])
  ) {
    return null;
  }
  return {
    prefix: mask.slice(0, prefixEnd),
    suffix: rest,
    maxIntDigits,
    digits,
    optFrac,
    groupSep,
    groupSizes: groupSep ? groups.slice(1).reverse() : undefined
  };
}

// Number aliases backed by the dedicated semantic numeric engine.
const numericAlias = {
    createEngine: function (inputmask) {
      let maskSpec = null;
      if (inputmask.opts.mask) {
        maskSpec = parseNumericMask(inputmask.opts.mask, inputmask.opts);
        if (!maskSpec) {
          if (
            inputmask.userOptions?.placeholder === undefined &&
            inputmask.opts.placeholder === "0"
          ) {
            inputmask.opts.placeholder = "";
          }
          inputmask.opts._isCompleteFallback = isFallbackNumericComplete;
          return undefined;
        }
      }
      const engine = createNumericEngine(inputmask, {
        definitions,
        keys,
        defaultOnUnMask: defaultNumericOnUnMask,
        maskSpec
      });
      inputmask.maskset = {
        get validPositions() {
          return engine.getValidPositions();
        },
        get maskLength() {
          return engine.getDisplayValue().length;
        },
        p: 0
      };
      return engine;
    },
    groupSize: 3,
    digits: "*", // number of fractionalDigits
    digitsOptional: true,
    enforceDigitsOnBlur: false,
    radixPoint: ".",
    groupSeparator: "",
    allowMinus: true,
    negationSymbol: {
      front: "-", // "("
      back: "" // ")"
    },
    enforceNegative: false,
    prefix: "",
    suffix: "",
    min: null, // minimum value
    max: null, // maximum value
    setMinMaxOnOverflow: false,
    step: 1,
    inputType: "text", // number ~ specify that values which are set are in textform (radix point is same as in the options) or in numberform (radixpoint = .)
    unmaskAsNumber: false,
    roundingFN: Math.round, // Math.floor , fn(x)
    inputmode: "decimal",
    shortcuts: { k: "1000", m: "1000000" },
    // global options
    placeholder: "0",
    greedy: false,
    rightAlign: true,
    insertMode: true,
    autoUnmask: false,
    skipOptionalPartCharacter: "",
    stripLeadingZeroes: true,
    substituteRadixPoint: true,
    onUnMask: defaultNumericOnUnMask
  },
  currencyAlias = {
    prefix: "", // "$ ",
    groupSeparator: ",",
    // alias: "numeric",
    digits: 2,
    digitsOptional: false
  },
  decimalAlias = {
    // alias: "numeric"
  },
  integerAlias = {
    // alias: "numeric",
    inputmode: "numeric",
    digits: 0
  },
  percentageAlias = {
    // alias: "numeric",
    min: 0,
    max: 100,
    suffix: " %",
    digits: 0,
    allowMinus: false
  },
  indiannsAlias = {
    // indian numbering system
    // alias: "numeric",
    groupSizes: [3, 2],
    groupSeparator: ",",
    radixPoint: ".",
    placeholder: "0",
    digits: 2,
    digitsOptional: false
  };

export {
  numeric,
  currency,
  decimal,
  integer,
  percentage,
  indianns,
  registerNumeric
};

/**
 * @param {import("../core/defaults.js").InputmaskOptions} [options]
 * @returns {import("../core/defaults.js").InputmaskOptions}
 */
function numeric(options) {
  return $.extend(true, {}, numericAlias, options);
}

/**
 * @param {import("../core/defaults.js").InputmaskOptions} [options]
 * @returns {import("../core/defaults.js").InputmaskOptions}
 */
function currency(options) {
  return $.extend(true, {}, numericAlias, currencyAlias, options);
}

/**
 * @param {import("../core/defaults.js").InputmaskOptions} [options]
 * @returns {import("../core/defaults.js").InputmaskOptions}
 */
function decimal(options) {
  return $.extend(true, {}, numericAlias, decimalAlias, options);
}

/**
 * @param {import("../core/defaults.js").InputmaskOptions} [options]
 * @returns {import("../core/defaults.js").InputmaskOptions}
 */
function integer(options) {
  return $.extend(true, {}, numericAlias, integerAlias, options);
}

/**
 * @param {import("../core/defaults.js").InputmaskOptions} [options]
 * @returns {import("../core/defaults.js").InputmaskOptions}
 */
function percentage(options) {
  return $.extend(true, {}, numericAlias, percentageAlias, options);
}

/**
 * @param {import("../core/defaults.js").InputmaskOptions} [options]
 * @returns {import("../core/defaults.js").InputmaskOptions}
 */
function indianns(options) {
  return $.extend(true, {}, numericAlias, indiannsAlias, options);
}

function registerNumeric() {
  $.extend(true, aliases, {
    numeric: numericAlias,
    currency: { alias: "numeric", ...currencyAlias },
    decimal: { alias: "numeric", ...decimalAlias },
    integer: { alias: "numeric", ...integerAlias },
    percentage: { alias: "numeric", ...percentageAlias },
    indianns: { alias: "numeric", ...indiannsAlias }
  });
}
