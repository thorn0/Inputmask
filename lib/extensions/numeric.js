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
  const radix = opts.radixPoint ?? ".";
  const prefix = opts.prefix || "";
  const suffix = opts.suffix || "";
  let out = "";
  if (inputmask?.maskset?.validPositions) {
    const vps = inputmask.maskset.validPositions;
    const displayStr = String(maskedValue ?? "");
    const startLimit =
      prefix && displayStr.startsWith(prefix) ? prefix.length : 0;
    const endLimit =
      suffix && displayStr.endsWith(suffix)
        ? displayStr.length - suffix.length
        : vps.length;
    for (let i = 0; i < vps.length; i++) {
      const vp = vps[i];
      if (!vp || !vp.match) continue;
      if (vp.match.static !== true) {
        out += vp.input;
      } else if (
        radix !== "" &&
        vp.input === radix &&
        i >= startLimit &&
        i < endLimit
      ) {
        out += vp.input;
      }
    }
    if (inputmask.isRTL) out = out.split("").reverse().join("");
  } else {
    out = unmaskedValue;
  }
  return out;
}

function defaultNumericOnUnMask(maskedValue, unmaskedValue, opts) {
  if (this?.engine) {
    return this.engine.getUnmaskedValue();
  }
  if (unmaskedValue === "" && opts.nullable === true) {
    return unmaskedValue;
  }
  // Explicit custom mask (e.g. { alias: "decimal", mask: "9{1,3}[.99]" })
  // uses the general mask engine, whose default unmaskedvalue() strips static
  // literals including the radix point. Preserve radixPoint outside affixes.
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

function parseNumericMask(mask, opts) {
  if (typeof mask !== "string" || !mask) return null;
  if (opts.repeat && opts.repeat !== "0") return null;
  for (let i = 0; i < mask.length; i++) {
    const ch = mask.charAt(i);
    if (
      ch !== "9" &&
      (Object.prototype.hasOwnProperty.call(definitions, ch) ||
        (opts.definitions &&
          Object.prototype.hasOwnProperty.call(opts.definitions, ch)))
    ) {
      return null;
    }
  }
  const radix = opts.radixPoint ?? ".",
    lit = "[^9\\[\\]{}()\\\\?+|]*",
    countRe = /^(?:9\{\d+,(\d+)\}|9\{(\d+)\}|(9+))/,
    readCount = (s) => {
      const m = countRe.exec(s);
      if (!m) return null;
      const n = m[3] ? m[3].length : parseInt(m[1] ?? m[2], 10);
      return n > 0 ? { n, rest: s.slice(m[0].length) } : null;
    },
    prefix = new RegExp(`^(${lit})`).exec(mask)[1],
    intRes = readCount(mask.slice(prefix.length));
  if (!intRes) return null;
  let rest = intRes.rest,
    digits = 0,
    optFrac = false;
  if (radix && (rest.startsWith(radix) || rest.startsWith("[" + radix))) {
    optFrac = rest.startsWith("[");
    const fracRes = readCount(rest.slice((optFrac ? 1 : 0) + radix.length));
    if (!fracRes || (optFrac && !fracRes.rest.startsWith("]"))) return null;
    digits = fracRes.n;
    rest = optFrac ? fracRes.rest.slice(1) : fracRes.rest;
  }
  if (!new RegExp(`^${lit}$`).test(rest)) return null;
  return {
    prefix,
    suffix: rest,
    maxIntDigits: intRes.n,
    digits,
    optFrac
  };
}

// Number aliases backed by the dedicated semantic numeric engine.
const numericAlias = {
    createEngine: function (inputmask) {
      let maskSpec = null;
      if (inputmask.opts.mask !== null && inputmask.opts.mask !== undefined) {
        maskSpec = parseNumericMask(inputmask.opts.mask, inputmask.opts);
        if (!maskSpec) {
          if (
            inputmask.userOptions?.placeholder === undefined &&
            inputmask.userOptions?.jitMasking === undefined
          ) {
            inputmask.opts.jitMasking = true;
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

function numeric(options) {
  return $.extend(true, {}, numericAlias, options);
}

function currency(options) {
  return $.extend(true, {}, numericAlias, currencyAlias, options);
}

function decimal(options) {
  return $.extend(true, {}, numericAlias, decimalAlias, options);
}

function integer(options) {
  return $.extend(true, {}, numericAlias, integerAlias, options);
}

function percentage(options) {
  return $.extend(true, {}, numericAlias, percentageAlias, options);
}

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
