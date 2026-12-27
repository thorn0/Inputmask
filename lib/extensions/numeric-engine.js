/*
 Dedicated semantic editing engine for Inputmask numeric aliases.

 State is stored as structured numeric components (entered, negative,
 intDigits, hasRadix, fracSlots) independently of presentation (affixes,
 grouping, negation symbols, placeholders). Formatting is a pure projection
 that also produces exact bidirectional display <-> model coordinate maps.
 */
import {
  ZERO,
  absDecimal,
  addDecimal,
  compareDecimal,
  compareUint,
  isZeroDecimal,
  multiplyDecimal,
  negateDecimal,
  normalizeDecimal,
  parseDecimal,
  roundDecimal,
  toAsciiDigit,
  toAsciiDigits,
  trimLeadingZeros
} from "./numeric-decimal";

// Resolved dynamically so runtime Inputmask.extendDefinitions({ 9: ... }) works.
function isDigitChar(ch, definitions) {
  return Boolean(ch) && new RegExp(definitions["9"].validator, "u").test(ch);
}

function parseGroupSizes(opts) {
  if (Array.isArray(opts.groupSizes) && opts.groupSizes.length > 0) {
    return opts.groupSizes;
  }
  if (typeof opts._mask === "function") {
    // Indian numbering system: "(sep99){*|1}(sep999){1|1}" -> [3, 2]
    if (/99\)\{[^}]*\}\([^)]*999\)/.test(String(opts._mask(opts)))) {
      return [3, 2];
    }
  }
  if (typeof opts.groupSize === "number" && opts.groupSize > 0) {
    return [opts.groupSize];
  }
  return [3];
}

function parseBoundOption(raw, groupSeparator, radixPoint) {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") return parseDecimal(raw);
  let str = String(raw).trim();
  if (groupSeparator) str = str.split(groupSeparator).join("");
  if (radixPoint === ",") str = str.replace(",", ".");
  return parseDecimal(str);
}

function normalizeConfig(opts, userOptions, deps) {
  const { defaults, definitions, keys } = deps;
  const financeMode =
    userOptions?.numericInput === true || opts.__financeInput === true;
  const radixPoint = opts.radixPoint ?? ".";
  let groupSeparator = opts.groupSeparator ?? "";

  if (
    groupSeparator === radixPoint &&
    opts.digits !== undefined &&
    opts.digits !== 0 &&
    opts.digits !== "0"
  ) {
    groupSeparator = radixPoint === "." ? "," : radixPoint === "," ? "." : "";
  }

  let placeholder =
    opts.placeholder !== undefined ? String(opts.placeholder) : "0";
  if (placeholder.length > 1) placeholder = placeholder.charAt(0);

  let minDigits = 0;
  let maxDigits = 0;
  let digitsOptional = opts.digitsOptional !== false;
  let rangeDigits = false;

  if (financeMode) {
    digitsOptional = false;
    let d;
    if (opts.digits === undefined || isNaN(opts.digits)) {
      const s = String(opts.digits ?? "");
      d = s.indexOf(",") !== -1 ? parseInt(s.split(",")[0], 10) : 2;
    } else {
      d = parseInt(opts.digits, 10);
    }
    minDigits = maxDigits = isFinite(d) && d >= 0 ? d : 0;
  } else if (
    opts.digits === undefined ||
    opts.digits === 0 ||
    opts.digits === "0"
  ) {
    digitsOptional = true;
  } else {
    const rawDigits = String(opts.digits).trim();
    const parts = rawDigits.split(",");
    if (parts.length === 2 && isFinite(parts[0]) && parts[0] !== "") {
      minDigits = Math.max(0, parseInt(parts[0], 10));
      maxDigits =
        parts[1] === "*" || !isFinite(parts[1]) || parts[1] === ""
          ? Infinity
          : Math.max(minDigits, parseInt(parts[1], 10));
      digitsOptional = minDigits === 0;
      rangeDigits = true;
    } else if (rawDigits === "*" || isNaN(rawDigits)) {
      maxDigits = Infinity;
    } else {
      maxDigits = Math.max(0, parseInt(rawDigits, 10));
      minDigits = digitsOptional ? 0 : maxDigits;
    }
  }

  const hasDecimalPart = radixPoint !== "" && maxDigits > 0;
  if (!hasDecimalPart) {
    minDigits = 0;
    maxDigits = 0;
    rangeDigits = false;
  }
  const fixedDigits =
    hasDecimalPart &&
    !digitsOptional &&
    isFinite(maxDigits) &&
    maxDigits > 0 &&
    minDigits === maxDigits;

  if (!hasDecimalPart && userOptions?.inputmode === undefined) {
    opts.inputmode = "numeric";
  }

  let positionCaretOnClick = opts.positionCaretOnClick || "radixFocus";
  if (
    positionCaretOnClick === "radixFocus" &&
    (financeMode || placeholder === "")
  ) {
    positionCaretOnClick = "lvp";
  }

  const enforceNegative = Boolean(opts.enforceNegative);
  const allowMinus = opts.allowMinus !== false || enforceNegative;
  let min = parseBoundOption(opts.min, groupSeparator, radixPoint);
  let max = parseBoundOption(opts.max, groupSeparator, radixPoint);
  if (enforceNegative) {
    if (min !== null && compareDecimal(min, ZERO) > 0) min = null;
    if (max !== null && compareDecimal(max, ZERO) > 0) max = null;
  }

  const substitutes = { ...(opts.substitutes || {}) };
  if (radixPoint !== "" && opts.substituteRadixPoint !== false) {
    const other = radixPoint === "." ? "," : ".";
    if (substitutes[other] === undefined) substitutes[other] = radixPoint;
  }

  return {
    financeMode,
    radixPoint,
    groupSeparator,
    groupSizes: parseGroupSizes(opts),
    minDigits,
    maxDigits,
    digitsOptional,
    rangeDigits,
    hasDecimalPart,
    fixedDigits,
    placeholder,
    prefix: opts.prefix || "",
    suffix: opts.suffix || "",
    negFront: opts.negationSymbol?.front ?? "-",
    negBack: opts.negationSymbol?.back ?? "",
    allowMinus,
    enforceNegative,
    min,
    max,
    setMinMaxOnOverflow: Boolean(opts.setMinMaxOnOverflow),
    stripLeadingZeroes: opts.stripLeadingZeroes !== false,
    enforceDigitsOnBlur: Boolean(opts.enforceDigitsOnBlur),
    jitMasking: opts.jitMasking ?? false,
    clearMaskOnLostFocus: opts.clearMaskOnLostFocus !== false,
    clearIncomplete: Boolean(opts.clearIncomplete),
    showMaskOnFocus: opts.showMaskOnFocus !== false,
    showMaskOnHover: opts.showMaskOnHover !== false,
    nullable: opts.nullable !== false,
    autoUnmask: Boolean(opts.autoUnmask),
    unmaskAsNumber: Boolean(opts.unmaskAsNumber),
    inputType: opts.inputType || "text",
    roundingFN:
      typeof opts.roundingFN === "function" ? opts.roundingFN : Math.round,
    shortcuts: opts.shortcuts,
    step: opts.step ?? 1,
    positionCaretOnClick,
    positionCaretOnTab: opts.positionCaretOnTab !== false,
    insertMode: opts.insertMode !== false,
    substitutes,
    hasCustomOnBeforeMask: typeof opts.onBeforeMask === "function",
    hasCustomOnBeforePaste:
      typeof opts.onBeforePaste === "function" &&
      opts.onBeforePaste !== defaults.onBeforePaste,
    hasCustomOnUnMask:
      typeof opts.onUnMask === "function" &&
      opts.onUnMask !== deps.defaultOnUnMask,
    hasCustomIsComplete: typeof opts.isComplete === "function",
    hasPreValidation: typeof opts.preValidation === "function",
    hasPostValidation: typeof opts.postValidation === "function",
    hasOnBeforeWrite: typeof opts.onBeforeWrite === "function",
    definitions,
    keys,
    opts
  };
}

function emptyFracSlots(config) {
  return config.fixedDigits ? new Array(config.maxDigits).fill(null) : [];
}

function buildFixedSlots(fracStr, maxDigits, padChar = null) {
  const slots = new Array(maxDigits).fill(padChar);
  const len = Math.min(fracStr.length, maxDigits);
  for (let i = 0; i < len; i++) slots[i] = fracStr.charAt(i);
  return slots;
}

function createEmptyState(config) {
  return {
    entered: false,
    negative: false,
    intDigits: "",
    hasRadix: false,
    fracSlots: emptyFracSlots(config),
    jitSuffixShown: false,
    jitRadixShown: false
  };
}

function cloneState(state) {
  return { ...state, fracSlots: state.fracSlots.slice() };
}

function emptyProjection() {
  return {
    text: "",
    isEmpty: true,
    hasPlaceholderInt: false,
    spans: {
      negFront: [0, 0],
      prefix: [0, 0],
      intPart: [0, 0],
      radix: [0, 0],
      fracPart: [0, 0],
      suffix: [0, 0],
      negBack: [0, 0]
    },
    intCharPositions: [],
    fracCharPositions: []
  };
}

function endOfNumber(proj) {
  return proj.spans.fracPart[1] > proj.spans.fracPart[0]
    ? proj.spans.fracPart[1]
    : proj.spans.intPart[1];
}

function groupInteger(intStr, sep, groupSizes) {
  const len = intStr.length;
  if (!sep || len === 0) {
    const digitPositions = [];
    for (let i = 0; i < len; i++) digitPositions.push(i);
    return { text: intStr, digitPositions };
  }

  const breaks = new Set();
  let remaining = len;
  let sizeIdx = 0;
  while (remaining > 0) {
    remaining -= groupSizes[Math.min(sizeIdx, groupSizes.length - 1)];
    if (remaining > 0) breaks.add(remaining);
    sizeIdx++;
  }

  let text = "";
  const digitPositions = [];
  for (let i = 0; i < len; i++) {
    if (breaks.has(i)) text += sep;
    digitPositions.push(text.length);
    text += intStr.charAt(i);
  }
  return { text, digitPositions };
}

function stateHasEnteredDigits(state) {
  return (
    state.intDigits.length > 0 || state.fracSlots.some((slot) => slot !== null)
  );
}

function stateHasNonZeroDigit(state) {
  for (let i = 0; i < state.intDigits.length; i++) {
    const d = toAsciiDigit(state.intDigits.charAt(i));
    if (d !== "" && d !== "0") return true;
  }
  for (let i = 0; i < state.fracSlots.length; i++) {
    if (state.fracSlots[i] !== null) {
      const d = toAsciiDigit(state.fracSlots[i]);
      if (d !== "" && d !== "0") return true;
    }
  }
  return false;
}

/**
 * Convert the current semantic state to an exact Decimal, or null if no
 * numeric digits exist (so blank / lone-sign fields are never mistaken for 0, #2863).
 */
function stateToDecimal(state, config) {
  if (!stateHasEnteredDigits(state)) {
    return state.entered && state.hasRadix && config.placeholder === "0"
      ? ZERO
      : null;
  }
  const intAscii = toAsciiDigits(state.intDigits) || "0";
  let fracAscii = "";
  for (let i = 0; i < state.fracSlots.length; i++) {
    const slot = state.fracSlots[i];
    if (slot !== null) fracAscii += toAsciiDigit(slot);
    else if (config.fixedDigits) fracAscii += "0";
  }
  return normalizeDecimal(state.negative, intAscii, fracAscii);
}

function applyDecimalConstraints(
  dec,
  config,
  { round = true, clamp = true, negToZero = false } = {}
) {
  if (config.enforceNegative && !isZeroDecimal(dec) && !dec.neg) {
    dec = negateDecimal(dec);
  }
  if (round && isFinite(config.maxDigits)) {
    dec = roundDecimal(dec, config.maxDigits, config.roundingFN);
  }
  let clamped = false;
  if (clamp) {
    if (config.min !== null && compareDecimal(dec, config.min) < 0) {
      dec = config.min;
      clamped = true;
    } else if (config.max !== null && compareDecimal(dec, config.max) > 0) {
      dec = config.max;
      clamped = true;
    }
  }
  const hasNegBound =
    (config.min !== null && config.min.neg) ||
    (config.max !== null && config.max.neg);
  if (
    !clamped &&
    !config.allowMinus &&
    !config.enforceNegative &&
    !hasNegBound &&
    dec.neg
  ) {
    dec = negToZero ? ZERO : absDecimal(dec);
    if (clamp) {
      if (config.min !== null && compareDecimal(dec, config.min) < 0) {
        dec = config.min;
      } else if (config.max !== null && compareDecimal(dec, config.max) > 0) {
        dec = config.max;
      }
    }
  }
  return dec;
}

function decimalToState(dec, config, { forcePad = false, padTo = 0 } = {}) {
  const state = createEmptyState(config);
  state.entered = true;
  state.negative = dec.neg;
  state.intDigits = dec.int;
  state.jitSuffixShown = config.jitMasking !== false;
  state.jitRadixShown = true;

  if (config.hasDecimalPart) {
    if (config.fixedDigits) {
      state.hasRadix = true;
      state.fracSlots = buildFixedSlots(dec.frac, config.maxDigits, "0");
    } else {
      let frac =
        isFinite(config.maxDigits) && dec.frac.length > config.maxDigits
          ? dec.frac.slice(0, config.maxDigits)
          : dec.frac;
      const targetLen = forcePad
        ? Math.max(frac.length, padTo, config.minDigits)
        : Math.max(frac.length, config.minDigits);
      if (isFinite(targetLen) && targetLen > frac.length) {
        frac = frac.padEnd(targetLen, "0");
      }
      if (frac.length > 0 || config.minDigits > 0) {
        state.hasRadix = true;
        state.fracSlots = frac.split("");
      }
    }
  }
  return state;
}

/**
 * Pure projection of `state` into display text plus exact spans and character
 * coordinate maps.
 */
function project(state, config, { showEmptyMask = false } = {}) {
  const isJit = config.jitMasking !== false;

  if (!state.entered) {
    if (
      !showEmptyMask ||
      (isJit && typeof config.jitMasking !== "number") ||
      (config.placeholder === "" &&
        config.prefix === "" &&
        config.suffix === "" &&
        !config.rangeDigits)
    ) {
      return emptyProjection();
    }

    let text = "";
    const prefixStart = text.length;
    if (!isJit) text += config.prefix;
    const prefixEnd = text.length;

    const intStart = text.length;
    const hasPlaceholderInt = config.placeholder !== "";
    if (hasPlaceholderInt) text += config.placeholder;
    const intEnd = text.length;

    const showEmptyRadix =
      config.hasDecimalPart &&
      (config.fixedDigits || config.rangeDigits) &&
      (config.placeholder !== "" || config.rangeDigits);
    const radixStart = text.length;
    if (showEmptyRadix) text += config.radixPoint;
    const radixEnd = text.length;

    const fracStart = text.length;
    const fracCharPositions = [];
    const fracCount =
      showEmptyRadix && config.placeholder !== ""
        ? config.fixedDigits
          ? config.maxDigits
          : config.minDigits
        : 0;
    for (let i = 0; i < fracCount; i++) {
      fracCharPositions.push(text.length);
      text += config.placeholder;
    }
    const fracEnd = text.length;

    const suffixStart = text.length;
    if (!isJit) text += config.suffix;
    const suffixEnd = text.length;

    return {
      text,
      isEmpty: true,
      hasPlaceholderInt,
      spans: {
        negFront: [0, 0],
        prefix: [prefixStart, prefixEnd],
        intPart: [intStart, intEnd],
        radix: [radixStart, radixEnd],
        fracPart: [fracStart, fracEnd],
        suffix: [suffixStart, suffixEnd],
        negBack: [text.length, text.length]
      },
      intCharPositions: [],
      fracCharPositions
    };
  }

  const jitNum = typeof config.jitMasking === "number" ? config.jitMasking : 0;
  const showPrefix =
    config.prefix !== "" && (!isJit || config.groupSeparator === "");
  const showFixedFraction =
    config.fixedDigits && (!isJit || state.hasRadix || state.jitRadixShown);
  const showRadix =
    config.hasDecimalPart &&
    (showFixedFraction ||
      state.hasRadix ||
      state.fracSlots.some((s) => s !== null) ||
      (config.rangeDigits &&
        (!isJit || jitNum >= config.suffix.length + 1) &&
        state.intDigits.length > 0));
  const showSuffix =
    config.suffix !== "" &&
    (!isJit ||
      jitNum >= 1 ||
      state.jitSuffixShown ||
      showRadix ||
      state.hasRadix ||
      (state.negative && config.negBack !== ""));

  let text = "";
  const negFrontStart = text.length;
  if (state.negative && config.negFront !== "") text += config.negFront;
  const negFrontEnd = text.length;

  const prefixStart = text.length;
  if (showPrefix) text += config.prefix;
  const prefixEnd = text.length;

  const intStart = text.length;
  let intCharPositions = [];
  let hasPlaceholderInt = false;
  if (state.intDigits.length > 0) {
    const grouped = groupInteger(
      state.intDigits,
      config.groupSeparator,
      config.groupSizes
    );
    intCharPositions = grouped.digitPositions.map((p) => intStart + p);
    text += grouped.text;
  } else if (
    config.placeholder !== "" &&
    (showRadix ||
      showFixedFraction ||
      state.jitSuffixShown ||
      (state.negative && (config.fixedDigits || config.prefix !== "")))
  ) {
    hasPlaceholderInt = true;
    text += config.placeholder;
  }
  const intEnd = text.length;

  const radixStart = text.length;
  if (showRadix) text += config.radixPoint;
  const radixEnd = text.length;

  const fracStart = text.length;
  const fracCharPositions = [];
  if (showRadix) {
    const count = config.fixedDigits
      ? config.maxDigits
      : Math.max(
          state.fracSlots.length,
          config.minDigits > 0 && !isJit ? config.minDigits : 0
        );
    for (let i = 0; i < count; i++) {
      const slot = state.fracSlots[i] ?? null;
      if (slot !== null) {
        fracCharPositions.push(text.length);
        text += slot;
      } else if (config.placeholder !== "" && (!config.fixedDigits || !isJit)) {
        fracCharPositions.push(text.length);
        text += config.placeholder;
      }
    }
  }
  const fracEnd = text.length;

  const suffixStart = text.length;
  if (showSuffix) text += config.suffix;
  const suffixEnd = text.length;

  const negBackStart = text.length;
  if (state.negative && config.negBack !== "") text += config.negBack;
  const negBackEnd = text.length;

  return {
    text,
    isEmpty: false,
    hasPlaceholderInt,
    spans: {
      negFront: [negFrontStart, negFrontEnd],
      prefix: [prefixStart, prefixEnd],
      intPart: [intStart, intEnd],
      radix: [radixStart, radixEnd],
      fracPart: [fracStart, fracEnd],
      suffix: [suffixStart, suffixEnd],
      negBack: [negBackStart, negBackEnd]
    },
    intCharPositions,
    fracCharPositions
  };
}

function displayToModel(displayPos, proj, state) {
  const { spans, intCharPositions, fracCharPositions } = proj;
  const pos = Math.max(0, Math.min(displayPos, proj.text.length));

  if (pos < spans.intPart[0]) {
    return { zone: "int", index: 0 };
  }
  if (pos <= spans.intPart[1]) {
    let idx = 0;
    for (let i = 0; i < intCharPositions.length; i++) {
      if (intCharPositions[i] < pos) idx = i + 1;
    }
    return { zone: "int", index: idx };
  }
  if (spans.radix[1] > spans.radix[0] && pos >= spans.radix[1]) {
    if (pos <= spans.fracPart[1]) {
      let idx = 0;
      for (let i = 0; i < fracCharPositions.length; i++) {
        if (fracCharPositions[i] < pos) idx = i + 1;
      }
      return { zone: "frac", index: idx };
    }
    return { zone: "frac", index: fracCharPositions.length };
  }
  return { zone: "int", index: state.intDigits.length };
}

function modelToDisplay(modelPos, proj) {
  const { spans, intCharPositions, fracCharPositions } = proj;
  if (modelPos.zone === "frac" && spans.radix[1] > spans.radix[0]) {
    const idx = Math.max(0, Math.min(modelPos.index, fracCharPositions.length));
    if (idx === 0) return spans.fracPart[0];
    return idx >= fracCharPositions.length
      ? spans.fracPart[1]
      : fracCharPositions[idx];
  }
  if (intCharPositions.length === 0) return spans.intPart[1];
  const idx = Math.max(0, Math.min(modelPos.index, intCharPositions.length));
  if (idx === 0) return spans.intPart[0];
  return idx >= intCharPositions.length
    ? spans.intPart[1]
    : intCharPositions[idx - 1] + 1;
}

function analyzeSelection(selBegin, selEnd, proj) {
  const { spans, intCharPositions, fracCharPositions } = proj;
  const begin = Math.min(selBegin, selEnd);
  const end = Math.max(selBegin, selEnd);
  const overlaps = ([s, e]) => e > s && begin < e && end > s;

  let intStart = -1;
  let intEnd = -1;
  for (let i = 0; i < intCharPositions.length; i++) {
    if (intCharPositions[i] >= begin && intCharPositions[i] < end) {
      if (intStart === -1) intStart = i;
      intEnd = i + 1;
    }
  }

  let fracStart = -1;
  let fracEnd = -1;
  for (let i = 0; i < fracCharPositions.length; i++) {
    if (fracCharPositions[i] >= begin && fracCharPositions[i] < end) {
      if (fracStart === -1) fracStart = i;
      fracEnd = i + 1;
    }
  }

  return {
    begin,
    end,
    isCollapsed: begin === end,
    coversNegFront: overlaps(spans.negFront),
    coversNegBack: overlaps(spans.negBack),
    coversRadix: overlaps(spans.radix),
    intStart,
    intEnd,
    fracStart,
    fracEnd,
    hasIntSelection: intStart !== -1,
    hasFracSelection: fracStart !== -1,
    coversPlaceholderInt: proj.hasPlaceholderInt && overlaps(spans.intPart)
  };
}

function stripLeadingZerosWithCaret(intDigits, caretIdx, config) {
  if (!config.stripLeadingZeroes || intDigits.length <= 1) {
    return { intDigits, caretIdx };
  }
  let stripped = 0;
  while (
    stripped < intDigits.length - 1 &&
    toAsciiDigit(intDigits.charAt(stripped)) === "0"
  ) {
    stripped++;
  }
  return stripped === 0
    ? { intDigits, caretIdx }
    : {
        intDigits: intDigits.slice(stripped),
        caretIdx: Math.max(0, caretIdx - stripped)
      };
}

function isNumericOrSignAffix(s) {
  return s !== "" && /^[\d.,+-]+$/.test(s);
}

function looksLikeRawNumber(str, config) {
  if (!str) return false;
  let s = str;
  if (s.startsWith("-") || s.startsWith("+")) s = s.slice(1);
  if (!s) return false;
  const radix = config.radixPoint;
  let sawRadix = false;
  let sawDigit = false;
  for (let i = 0; i < s.length;) {
    if (radix !== "" && s.startsWith(radix, i)) {
      if (sawRadix) return false;
      sawRadix = true;
      i += radix.length;
    } else if (isDigitChar(s.charAt(i), config.definitions)) {
      sawDigit = true;
      i++;
    } else {
      return false;
    }
  }
  return sawDigit;
}

/**
 * Anchored envelope matching: checks `negFront + effPrefix ... effSuffix + negBack`
 * before `effPrefix ... effSuffix` so negation symbols can never collide with
 * characters inside prefix/suffix (e.g. `( )` with suffix ` (USD)` or `-` with
 * prefix `-USD `).
 */
function matchWrapper(str, config, { allowOmittedJitSuffix = false } = {}) {
  const isJit = config.jitMasking !== false;
  const effPrefix = isJit && config.groupSeparator !== "" ? "" : config.prefix;
  const effSuffix = config.suffix;
  const { negFront, negBack } = config;
  const hasNegSpec = negFront !== "" || negBack !== "";

  const tryEnv = (left, right, negative, hasPrefix, hasSuffix) => {
    if (str.length < left.length + right.length) return null;
    if (left !== "" && !str.startsWith(left)) return null;
    if (right !== "" && !str.endsWith(right)) return null;
    return {
      matched: true,
      negative,
      body: str.slice(left.length, str.length - right.length),
      hasPrefix,
      hasSuffix,
      effPrefix,
      effSuffix
    };
  };

  if (hasNegSpec) {
    const negFull = tryEnv(
      negFront + effPrefix,
      effSuffix + negBack,
      true,
      effPrefix !== "",
      effSuffix !== ""
    );
    if (negFull) return negFull;
    if (allowOmittedJitSuffix && isJit && effSuffix !== "" && negBack === "") {
      const negNoSuf = tryEnv(
        negFront + effPrefix,
        "",
        true,
        effPrefix !== "",
        false
      );
      if (negNoSuf) return negNoSuf;
    }
  }

  if (effPrefix !== "" || effSuffix !== "") {
    const posFull = tryEnv(
      effPrefix,
      effSuffix,
      false,
      effPrefix !== "",
      effSuffix !== ""
    );
    if (posFull) return posFull;
    if (allowOmittedJitSuffix && isJit && effSuffix !== "") {
      const posNoSuf = tryEnv(effPrefix, "", false, effPrefix !== "", false);
      if (posNoSuf) return posNoSuf;
    }
  }

  return {
    matched: false,
    negative: false,
    body: str,
    hasPrefix: false,
    hasSuffix: false,
    effPrefix,
    effSuffix
  };
}

function isValidGrouping(intText, config) {
  const sep = config.groupSeparator;
  if (!sep || !intText.includes(sep)) return true;
  const digits = intText.split(sep).join("");
  if (digits.length === 0) return false;
  for (let i = 0; i < digits.length; i++) {
    if (!isDigitChar(digits.charAt(i), config.definitions)) return false;
  }
  return groupInteger(digits, sep, config.groupSizes).text === intText;
}

/**
 * Strictly validate a formatted display string for `Inputmask.isValid(str)`.
 */
function validateFormattedString(value, config) {
  if (value === null || value === undefined) return false;
  const raw = String(value);
  if (raw === "") return false;

  const { radixPoint } = config;
  const isJit = config.jitMasking !== false;
  const wrapped = matchWrapper(raw, config, { allowOmittedJitSuffix: true });

  if (
    !wrapped.matched &&
    (wrapped.effPrefix !== "" || (wrapped.effSuffix !== "" && !isJit))
  ) {
    return false;
  }

  const negative = wrapped.negative;
  const s = wrapped.body;
  if (s === "") return false;

  const hasNegBound =
    (config.min !== null && config.min.neg) ||
    (config.max !== null && config.max.neg);
  if (
    negative &&
    !config.allowMinus &&
    !config.enforceNegative &&
    !hasNegBound
  ) {
    return false;
  }

  let intPart = s;
  let fracPart = null;
  if (config.hasDecimalPart && radixPoint !== "" && s.includes(radixPoint)) {
    const idx = s.indexOf(radixPoint);
    if (s.indexOf(radixPoint, idx + radixPoint.length) !== -1) return false;
    intPart = s.slice(0, idx);
    fracPart = s.slice(idx + radixPoint.length);
  }

  let intDigits = "";
  if (intPart === "") {
    if (config.placeholder !== "" || fracPart === null || fracPart === "") {
      return false;
    }
  } else {
    if (!isValidGrouping(intPart, config)) return false;
    intDigits = config.groupSeparator
      ? intPart.split(config.groupSeparator).join("")
      : intPart;
    if (intDigits === "") return false;
    for (let i = 0; i < intDigits.length; i++) {
      if (!isDigitChar(intDigits.charAt(i), config.definitions)) return false;
    }
  }

  let fracDigits = "";
  if (fracPart !== null) {
    if (fracPart === "" && !config.rangeDigits) return false;
    for (let i = 0; i < fracPart.length; i++) {
      const ch = fracPart.charAt(i);
      if (isDigitChar(ch, config.definitions)) fracDigits += ch;
      else if (config.placeholder !== "" && ch === config.placeholder) {
        fracDigits += "0";
      } else return false;
    }
    if (isFinite(config.maxDigits) && fracPart.length > config.maxDigits) {
      return false;
    }
    if (config.minDigits > 0 && !isJit && fracPart.length < config.minDigits) {
      return false;
    }
  } else if (config.hasDecimalPart && config.minDigits > 0 && !isJit) {
    return false;
  }

  const dec = normalizeDecimal(
    negative,
    toAsciiDigits(intDigits) || "0",
    toAsciiDigits(fracDigits)
  );
  if (config.enforceNegative && !isZeroDecimal(dec) && !negative) return false;
  if (config.min !== null && compareDecimal(dec, config.min) < 0) return false;
  if (config.max !== null && compareDecimal(dec, config.max) > 0) return false;
  return true;
}

/**
 * Parse an incoming raw or formatted value into a NumericState.
 */
function parseExternalValue(
  rawValue,
  config,
  { isMasked, clamp = true, round = true } = {}
) {
  if (rawValue === null || rawValue === undefined) {
    return createEmptyState(config);
  }

  // 1. JS number: unambiguous raw numeric value (never has affixes).
  if (typeof rawValue === "number") {
    let dec = parseDecimal(rawValue);
    if (!dec) return createEmptyState(config);
    dec = applyDecimalConstraints(dec, config, { round, clamp });
    const strNum = String(rawValue);
    const hadFrac = strNum.includes(".") || /[eE]-/.test(strNum);
    return decimalToState(dec, config, {
      forcePad: config.fixedDigits,
      padTo: hadFrac ? dec.frac.length : 0
    });
  }

  const str = String(rawValue);
  if (str.trim() === "") return createEmptyState(config);

  // 2. inputType === "number": raw canonical numeric string with "." radix.
  if (config.inputType === "number" && isMasked !== true) {
    let dec = parseDecimal(str);
    if (dec) {
      const rawFracLen = str.includes(".")
        ? str.split(".")[1].replace(/[^0-9]/g, "").length
        : 0;
      dec = applyDecimalConstraints(dec, config, { round, clamp });
      return decimalToState(dec, config, {
        forcePad: config.fixedDigits || rawFracLen > 0,
        padTo: Math.min(rawFracLen, config.maxDigits)
      });
    }
  }

  // 3. Unwrap display affixes via anchored envelope matching (respecting
  //    ambiguous numeric/sign-only prefixes like "0." or "-").
  const wrapped = matchWrapper(str, config, { allowOmittedJitSuffix: true });
  const effPrefix = wrapped.effPrefix;
  const effSuffix = wrapped.effSuffix;
  const affixAmbiguous =
    wrapped.matched &&
    (wrapped.hasPrefix || wrapped.hasSuffix) &&
    (effPrefix === "" || isNumericOrSignAffix(effPrefix)) &&
    (effSuffix === "" || isNumericOrSignAffix(effSuffix)) &&
    looksLikeRawNumber(str, config);

  let body = str;
  let negative = false;
  let unwrapped = false;
  const shouldUnwrap =
    wrapped.matched &&
    (isMasked === true ||
      !affixAmbiguous ||
      (effPrefix !== "" && !/\d/.test(effPrefix)
        ? isMasked !== false && !config.autoUnmask
        : !config.autoUnmask &&
          (config.digitsOptional ||
            !isFinite(config.maxDigits) ||
            config.maxDigits === 0) &&
          !config.rangeDigits));

  if (shouldUnwrap) {
    negative = wrapped.negative;
    body = wrapped.body;
    unwrapped = true;
  }

  // Strip trimmed non-numeric prefix/suffix variants (e.g. "$123.22", "$-123.22").
  const trimmedPrefix = config.prefix.trim();
  const trimmedSuffix = config.suffix.trim();
  const nonNumericAffix = (s) => s !== "" && !/^[\d.,-]+$/.test(s);
  if (!unwrapped) {
    if (
      !negative &&
      nonNumericAffix(trimmedPrefix) &&
      body.startsWith(trimmedPrefix)
    ) {
      body = body.slice(trimmedPrefix.length);
    }
    if (nonNumericAffix(trimmedSuffix) && body.endsWith(trimmedSuffix)) {
      body = body.slice(0, body.length - trimmedSuffix.length);
    }
  }

  body = body.trim();
  if (!unwrapped) {
    if (body.startsWith("-")) {
      negative = true;
      body = body.slice(1);
    } else if (config.negFront !== "" && body.startsWith(config.negFront)) {
      negative = true;
      body = body.slice(config.negFront.length);
    }
    if (config.negBack !== "" && body.endsWith(config.negBack)) {
      negative = true;
      body = body.slice(0, body.length - config.negBack.length);
    }
    if (nonNumericAffix(trimmedPrefix) && body.startsWith(trimmedPrefix)) {
      body = body.slice(trimmedPrefix.length).trim();
    }
  } else if (!negative && body.startsWith("-")) {
    // Allow pasted currency with minus between prefix and digits (e.g. "$ -5.00").
    negative = true;
    body = body.slice(1).trim();
  }

  const groupEqDot =
    !config.hasDecimalPart &&
    config.groupSeparator === "." &&
    (config.radixPoint === "" || config.radixPoint === ".") &&
    body.includes(".");
  const dotIsGrouping = groupEqDot && isValidGrouping(body, config);
  if (config.groupSeparator && (!groupEqDot || dotIsGrouping)) {
    body = body.split(config.groupSeparator).join("");
  }

  const radix = config.radixPoint;
  const splitSep =
    radix !== "" &&
    body.includes(radix) &&
    (config.hasDecimalPart || radix !== config.groupSeparator || !dotIsGrouping)
      ? radix
      : !config.hasDecimalPart && !dotIsGrouping && body.includes(".")
        ? "."
        : "";
  const splitIdx = splitSep ? body.indexOf(splitSep) : -1;
  const rawIntPart = splitIdx === -1 ? body : body.slice(0, splitIdx);
  const rawFracPart =
    splitIdx === -1 ? "" : body.slice(splitIdx + splitSep.length);
  let hadRadix = splitIdx !== -1;

  let intRaw = "";
  for (let i = 0; i < rawIntPart.length; i++) {
    const ch = rawIntPart.charAt(i);
    if (isDigitChar(ch, config.definitions)) intRaw += ch;
    else if (ch === "-" && intRaw === "") negative = true;
  }
  let fracRaw = "";
  for (let i = 0; i < rawFracPart.length; i++) {
    const ch = rawFracPart.charAt(i);
    if (isDigitChar(ch, config.definitions)) fracRaw += ch;
    else if (config.placeholder !== "" && ch === config.placeholder) {
      fracRaw += "0";
    }
  }

  // Bare "-" (e.g. Inputmask.format("-", { alias: "integer" }) -> "0").
  if (intRaw === "" && fracRaw === "") {
    if (!negative) return createEmptyState(config);
    return decimalToState(ZERO, config, { forcePad: config.fixedDigits });
  }

  const hasNonAsciiDigits =
    /[^\x30-\x39]/.test(intRaw) || /[^\x30-\x39]/.test(fracRaw);
  let intAscii = toAsciiDigits(intRaw) || "0";
  const fracAscii = toAsciiDigits(fracRaw);
  const originalFracLen = fracRaw.length;

  if (config.stripLeadingZeroes) {
    intAscii = trimLeadingZeros(intAscii);
    if (!hasNonAsciiDigits) intRaw = intAscii;
    else {
      let strip = 0;
      while (
        strip < intRaw.length - 1 &&
        toAsciiDigit(intRaw.charAt(strip)) === "0"
      ) {
        strip++;
      }
      intRaw = intRaw.slice(strip);
    }
  }

  let dec = normalizeDecimal(negative, intAscii, fracAscii);
  if (config.enforceNegative && !isZeroDecimal(dec) && !dec.neg) {
    dec = negateDecimal(dec);
    negative = true;
  }

  let rounded = false;
  if (
    round &&
    isFinite(config.maxDigits) &&
    fracAscii.length > config.maxDigits
  ) {
    dec = roundDecimal(dec, config.maxDigits, config.roundingFN);
    negative = dec.neg;
    rounded = true;
  } else if (config.maxDigits === 0) {
    dec = normalizeDecimal(dec.neg, dec.int, "");
    hadRadix = false;
  }

  let clamped = false;
  if (clamp) {
    if (config.min !== null && compareDecimal(dec, config.min) < 0) {
      dec = config.min;
      negative = dec.neg;
      clamped = true;
    } else if (config.max !== null && compareDecimal(dec, config.max) > 0) {
      dec = config.max;
      negative = dec.neg;
      clamped = true;
    }
  }
  const hasNegBound =
    (config.min !== null && config.min.neg) ||
    (config.max !== null && config.max.neg);
  if (
    !clamped &&
    !config.allowMinus &&
    !config.enforceNegative &&
    !hasNegBound &&
    dec.neg
  ) {
    dec = absDecimal(dec);
    negative = false;
    if (clamp) {
      if (config.min !== null && compareDecimal(dec, config.min) < 0) {
        dec = config.min;
        negative = dec.neg;
        clamped = true;
      } else if (config.max !== null && compareDecimal(dec, config.max) > 0) {
        dec = config.max;
        negative = dec.neg;
        clamped = true;
      }
    }
  }
  if (isZeroDecimal(dec)) negative = false;

  const state = createEmptyState(config);
  state.entered = true;
  state.negative = negative;
  state.jitSuffixShown = config.jitMasking !== false;
  state.jitRadixShown = true;
  state.intDigits =
    !clamped && !rounded && (hasNonAsciiDigits || !config.stripLeadingZeroes)
      ? intRaw || "0"
      : dec.int;

  if (config.hasDecimalPart) {
    let fracStr = clamped || rounded ? dec.frac : fracRaw;
    if (config.fixedDigits) {
      state.hasRadix = true;
      state.fracSlots = buildFixedSlots(fracStr, config.maxDigits, "0");
    } else {
      const targetLen = clamped
        ? hadRadix && originalFracLen > 0
          ? Math.min(
              Math.max(fracStr.length, originalFracLen, config.minDigits),
              config.maxDigits
            )
          : Math.max(fracStr.length, config.minDigits)
        : Math.min(
            Math.max(
              fracStr.length,
              hadRadix ? originalFracLen : 0,
              config.minDigits
            ),
            config.maxDigits
          );
      if (isFinite(targetLen) && fracStr.length < targetLen) {
        fracStr = fracStr.padEnd(targetLen, "0");
      }
      if (
        fracStr.length > 0 ||
        (config.minDigits > 0 && !config.digitsOptional)
      ) {
        state.hasRadix = true;
        state.fracSlots = fracStr.split("");
      } else if (hadRadix && !clamped && !rounded && originalFracLen === 0) {
        state.hasRadix = true;
        state.fracSlots = [];
      }
    }
  }

  return state;
}

/**
 * Create a NumericEngine bound to an Inputmask instance.
 */
export function createNumericEngine(inputmask, deps) {
  const config = normalizeConfig(inputmask.opts, inputmask.userOptions, deps);
  const { definitions, keys } = deps;
  let state = createEmptyState(config);
  let showEmptyMask = !config.clearMaskOnLostFocus;

  function currentProj(overrideShowEmpty) {
    return project(state, config, {
      showEmptyMask:
        overrideShowEmpty !== undefined ? overrideShowEmpty : showEmptyMask
    });
  }

  function reject(prevText, sel) {
    return { changed: false, accepted: false, value: prevText, caret: sel };
  }

  function accept(prevText, caretFn, showEmpty = true) {
    const nextProj = currentProj(showEmpty);
    const pos = typeof caretFn === "function" ? caretFn(nextProj) : caretFn;
    return {
      changed: nextProj.text !== prevText,
      accepted: true,
      value: nextProj.text,
      caret: typeof pos === "object" ? pos : { begin: pos, end: pos }
    };
  }

  function clearToEmpty(prevText, showEmpty) {
    state = createEmptyState(config);
    return accept(
      prevText,
      (p) => (p.spans.intPart[1] > p.spans.intPart[0] ? p.spans.intPart[1] : 0),
      showEmpty
    );
  }

  function runBeforeMask(value, isMasked) {
    if (config.hasCustomOnBeforeMask && typeof value !== "number") {
      const pre = config.opts.onBeforeMask.call(
        inputmask,
        value,
        config.opts,
        isMasked
      );
      if (pre !== undefined && pre !== null) return pre;
    }
    return value;
  }

  function maxLengthExceeded(candidateState) {
    return (
      inputmask.maxLength !== undefined &&
      project(candidateState, config, { showEmptyMask: true }).text.length >
        inputmask.maxLength
    );
  }

  function applyEnforceNegative(candidate) {
    if (config.enforceNegative && stateHasNonZeroDigit(candidate)) {
      candidate.negative = true;
    }
    return candidate;
  }

  function clampStateToBound(bound) {
    return decimalToState(bound, config, { forcePad: config.fixedDigits });
  }

  function checkInteractiveBounds(candidate, { isRadix = false } = {}) {
    if (config.min === null && config.max === null) {
      return { ok: true, state: candidate };
    }
    const dec = stateToDecimal(candidate, config);
    if (dec === null) return { ok: true, state: candidate };

    if (config.min !== null && compareDecimal(dec, config.min) < 0) {
      const decStr =
        (dec.neg ? "-" : "") + dec.int + (dec.frac ? "." + dec.frac : "");
      const minStr =
        (config.min.neg ? "-" : "") +
        config.min.int +
        (config.min.frac ? "." + config.min.frac : "");
      const radixImpossible =
        isRadix &&
        compareDecimal(config.min, ZERO) > 0 &&
        compareUint(dec.int, config.min.int) < 0;
      if (dec.neg || radixImpossible || decStr.length > minStr.length) {
        if (dec.neg && config.setMinMaxOnOverflow) {
          return {
            ok: true,
            clamped: true,
            state: clampStateToBound(config.min)
          };
        }
        return { ok: false };
      }
    }

    // Only enforce positive/zero max during typing; negative max lets users
    // type digits on their way to a negative number (#2796).
    if (
      config.max !== null &&
      compareDecimal(config.max, ZERO) >= 0 &&
      compareDecimal(dec, config.max) > 0
    ) {
      if (config.setMinMaxOnOverflow) {
        return {
          ok: true,
          clamped: true,
          state: clampStateToBound(config.max)
        };
      }
      return { ok: false };
    }

    return { ok: true, state: candidate };
  }

  // ---- Finance mode helpers (numericInput: true) ----

  function financeDigitMap(proj, st) {
    let digits = "";
    const positions = [];
    if (st.intDigits.length > 0) {
      digits += st.intDigits;
      for (let i = 0; i < proj.intCharPositions.length; i++) {
        positions.push(proj.intCharPositions[i]);
      }
    } else if (proj.hasPlaceholderInt) {
      digits += "0";
      positions.push(proj.spans.intPart[0]);
    }
    if (config.hasDecimalPart && proj.spans.radix[1] > proj.spans.radix[0]) {
      for (let i = 0; i < proj.fracCharPositions.length; i++) {
        const slot = st.fracSlots[i] ?? null;
        digits += slot !== null ? slot : config.placeholder !== "" ? "0" : "";
        positions.push(proj.fracCharPositions[i]);
      }
    }
    return { digits, positions };
  }

  function financePosToIndex(displayPos, positions) {
    let idx = 0;
    for (let i = 0; i < positions.length; i++) {
      if (positions[i] < displayPos) idx = i + 1;
    }
    return idx;
  }

  function financeIndexToDisplay(digitIdx, nextProj, nextState) {
    const { positions } = financeDigitMap(nextProj, nextState);
    if (positions.length === 0) return endOfNumber(nextProj);
    const clamped = Math.max(0, Math.min(digitIdx, positions.length));
    if (clamped === 0) return positions[0];
    if (clamped >= positions.length) return endOfNumber(nextProj);
    return positions[clamped - 1] + 1;
  }

  function financeStateFromDigits(digits, negative) {
    const next = createEmptyState(config);
    if (digits.length === 0) return next;
    let clean = digits;
    if (config.stripLeadingZeroes) {
      let i = 0;
      while (i < clean.length - 1 && toAsciiDigit(clean.charAt(i)) === "0") i++;
      clean = clean.slice(i);
      if (clean === "0" && negative) return next;
    }
    next.entered = true;
    next.negative = negative;
    next.jitSuffixShown = config.jitMasking !== false;
    next.jitRadixShown = true;

    const d = config.maxDigits;
    if (d === 0) {
      next.intDigits = clean;
      return next;
    }
    next.hasRadix = true;
    const slots = new Array(d).fill(null);
    if (clean.length <= d) {
      const offset = d - clean.length;
      for (let i = 0; i < clean.length; i++)
        slots[offset + i] = clean.charAt(i);
    } else {
      const split = clean.length - d;
      next.intDigits = clean.slice(0, split);
      for (let i = 0; i < d; i++) slots[i] = clean.charAt(split + i);
    }
    next.fracSlots = slots;
    return next;
  }

  function financeInputDigit(ch, sel) {
    const proj = currentProj(true);
    const prevText = proj.text;
    const selInfo = analyzeSelection(sel.begin, sel.end, proj);
    const { digits, positions } = financeDigitMap(proj, state);

    let first = financePosToIndex(selInfo.begin, positions);
    let last = financePosToIndex(selInfo.end, positions);
    let neg = state.negative;
    if (
      !selInfo.isCollapsed &&
      (selInfo.coversNegFront || selInfo.coversNegBack)
    ) {
      neg = false;
    }

    const baseDigits = state.entered ? digits : "";
    if (!state.entered) {
      first = 0;
      last = 0;
    }

    const atEnd = last >= baseDigits.length;
    const updated = baseDigits.slice(0, first) + ch + baseDigits.slice(last);
    let stripped = 0;
    if (config.stripLeadingZeroes) {
      while (
        stripped < updated.length - 1 &&
        toAsciiDigit(updated.charAt(stripped)) === "0"
      ) {
        stripped++;
      }
    }

    const candidate = applyEnforceNegative(
      financeStateFromDigits(updated, neg)
    );
    if (maxLengthExceeded(candidate)) return reject(prevText, sel);
    const boundRes = checkInteractiveBounds(candidate);
    if (!boundRes.ok) return reject(prevText, sel);
    state = boundRes.state;
    return accept(prevText, (p) => {
      if (atEnd || boundRes.clamped) return endOfNumber(p);
      const nextMap = financeDigitMap(p, state);
      const target =
        first +
        1 -
        stripped +
        (nextMap.digits.length - (updated.length - stripped));
      return financeIndexToDisplay(target, p, state);
    });
  }

  function financeDelete(direction, sel) {
    const proj = currentProj(true);
    const prevText = proj.text;
    const selInfo = analyzeSelection(sel.begin, sel.end, proj);

    const signOnly =
      state.negative &&
      ((!selInfo.isCollapsed &&
        (selInfo.coversNegFront || selInfo.coversNegBack) &&
        !selInfo.hasIntSelection &&
        !selInfo.hasFracSelection) ||
        (selInfo.isCollapsed &&
          proj.spans.negFront[1] > proj.spans.negFront[0] &&
          ((direction === "delete" &&
            selInfo.begin <= proj.spans.negFront[0]) ||
            (direction === "backspace" &&
              selInfo.begin === proj.spans.negFront[1]))));
    if (signOnly) return handleSignRemoval(proj, sel, selInfo);
    if (!state.entered) return reject(prevText, sel);

    const { digits, positions } = financeDigitMap(proj, state);

    if (!selInfo.isCollapsed) {
      const first = financePosToIndex(selInfo.begin, positions);
      const last = financePosToIndex(selInfo.end, positions);
      const neg =
        state.negative && !selInfo.coversNegFront && !selInfo.coversNegBack;
      const updated = digits.slice(0, first) + digits.slice(last);
      const hasNonZero = /[1-9]/.test(toAsciiDigits(updated));
      if (!hasNonZero) {
        return clearToEmpty(prevText, neg ? false : showEmptyMask);
      }
      state = financeStateFromDigits(updated, neg);
      return accept(prevText, (p) => {
        if (last >= digits.length) return endOfNumber(p);
        return financeIndexToDisplay(first, p, state);
      });
    }

    // Collapsed backspace with a non-zero integer part shifts digits right.
    const hasNonZeroInt =
      state.intDigits !== "" && /[1-9]/.test(toAsciiDigits(state.intDigits));
    if (
      direction === "backspace" &&
      hasNonZeroInt &&
      selInfo.begin >= proj.spans.intPart[0]
    ) {
      const first = financePosToIndex(selInfo.begin, positions);
      if (first === 0) return reject(prevText, sel);
      const atEnd = first >= digits.length;
      const updated = digits.slice(0, first - 1) + digits.slice(first);
      const hasNonZero = /[1-9]/.test(toAsciiDigits(updated));
      if (!hasNonZero) {
        return clearToEmpty(prevText, state.negative ? false : showEmptyMask);
      }
      const next = financeStateFromDigits(updated, state.negative);
      state = next;
      return accept(prevText, (p) =>
        atEnd ? endOfNumber(p) : financeIndexToDisplay(first - 1, p, state)
      );
    }

    // When integer part is 0 (e.g. "-0.52-" -> "-0.50-") or forward Delete is
    // used, edit the digit in place via standard fixed-digits deletion.
    return null;
  }

  // ---- Sign removal / toggle ----

  function handleSignRemoval(proj, sel, selInfo) {
    const prevText = proj.text;
    if (
      config.negFront !== "" &&
      config.negBack !== "" &&
      !(selInfo.coversNegFront && selInfo.coversNegBack)
    ) {
      return clearToEmpty(prevText, false);
    }
    if (config.enforceNegative) return reject(prevText, sel);
    if (!stateHasEnteredDigits(state)) return clearToEmpty(prevText, false);

    const candidate = cloneState(state);
    candidate.negative = false;
    const dec = stateToDecimal(candidate, config);
    // Pure sign removal crossing max: setMinMaxOnOverflow sets max at once (#2846).
    state =
      config.setMinMaxOnOverflow &&
      config.max !== null &&
      dec !== null &&
      compareDecimal(dec, config.max) > 0
        ? clampStateToBound(config.max)
        : candidate;
    return accept(prevText, (p) => p.spans.intPart[0]);
  }

  function toggleSign(sel) {
    const proj = currentProj(true);
    const prevText = proj.text;
    if (!config.allowMinus && !config.enforceNegative) {
      return reject(prevText, sel);
    }

    const modelPos = displayToModel(sel.begin, proj, state);
    const dec = stateToDecimal(state, config);

    if (state.negative) {
      if (config.enforceNegative) return reject(prevText, sel);
      if (
        dec !== null &&
        config.max !== null &&
        compareDecimal(absDecimal(dec), config.max) > 0
      ) {
        if (!config.setMinMaxOnOverflow) return reject(prevText, sel);
        state = clampStateToBound(config.max);
        return accept(prevText, (p) => p.spans.intPart[1]);
      }
      state = cloneState(state);
      state.negative = false;
      return accept(prevText, (p) => modelToDisplay(modelPos, p));
    }

    if (
      !config.setMinMaxOnOverflow &&
      config.min !== null &&
      compareDecimal(config.min, ZERO) >= 0
    ) {
      return reject(prevText, sel);
    }
    if (
      dec !== null &&
      config.min !== null &&
      compareDecimal(negateDecimal(absDecimal(dec)), config.min) < 0
    ) {
      if (!config.setMinMaxOnOverflow) return reject(prevText, sel);
      state = clampStateToBound(config.min);
      return accept(prevText, (p) => p.spans.intPart[1]);
    }

    const candidate = cloneState(state);
    candidate.entered = true;
    candidate.negative = true;
    if (maxLengthExceeded(candidate)) return reject(prevText, sel);
    state = candidate;
    return accept(prevText, (p) => modelToDisplay(modelPos, p));
  }

  function removeSelectionFromState(
    baseState,
    selInfo,
    { stripLeading = true } = {}
  ) {
    const next = cloneState(baseState);
    let caretModel = { zone: "int", index: 0 };

    if (
      (selInfo.coversNegFront || selInfo.coversNegBack) &&
      !config.enforceNegative
    ) {
      next.negative = false;
    }

    if (selInfo.hasIntSelection) {
      next.intDigits =
        next.intDigits.slice(0, selInfo.intStart) +
        next.intDigits.slice(selInfo.intEnd);
      caretModel = { zone: "int", index: selInfo.intStart };
    } else if (selInfo.coversPlaceholderInt) {
      next.intDigits = "";
    }

    if (selInfo.hasFracSelection) {
      if (config.fixedDigits) {
        const kept = [];
        for (let i = 0; i < config.maxDigits; i++) {
          if (i < selInfo.fracStart || i >= selInfo.fracEnd) {
            kept.push(next.fracSlots[i]);
          }
        }
        while (kept.length < config.maxDigits) kept.push(null);
        next.fracSlots = kept;
      } else {
        next.fracSlots.splice(
          selInfo.fracStart,
          selInfo.fracEnd - selInfo.fracStart
        );
      }
      if (!selInfo.hasIntSelection && !selInfo.coversRadix) {
        caretModel = { zone: "frac", index: selInfo.fracStart };
      }
    }

    if (selInfo.coversRadix) {
      if (config.fixedDigits) {
        caretModel = { zone: "int", index: next.intDigits.length };
      } else {
        if (next.fracSlots.length > 0) {
          next.intDigits += next.fracSlots.join("");
          next.fracSlots = [];
        }
        next.hasRadix = false;
        caretModel = {
          zone: "int",
          index: selInfo.hasIntSelection
            ? selInfo.intStart
            : next.intDigits.length
        };
      }
    }

    if (stripLeading && caretModel.zone === "int") {
      const stripped = stripLeadingZerosWithCaret(
        next.intDigits,
        caretModel.index,
        config
      );
      next.intDigits = stripped.intDigits;
      caretModel.index = stripped.caretIdx;
    }

    return { state: next, caretModel };
  }

  // ---- Interactive inputChar ----

  function inputChar(rawChar, sel) {
    if (!rawChar) return reject(currentProj().text, sel);

    let ch = config.substitutes[rawChar] || rawChar;
    const proj = currentProj(true);
    const prevText = proj.text;

    if (config.hasPreValidation) {
      const preRes = config.opts.preValidation.call(
        inputmask,
        prevText.split(""),
        sel.begin,
        ch,
        sel.begin !== sel.end,
        config.opts,
        inputmask.maskset,
        sel,
        false
      );
      if (preRes === false) return reject(prevText, sel);
      if (preRes && typeof preRes === "object" && preRes.c !== undefined) {
        ch = preRes.c;
      }
    }

    const prevSnap = config.hasPostValidation
      ? { state: cloneState(state), showEmptyMask }
      : null;
    const res = evalInputChar(ch, sel, proj, prevText);

    if (res.accepted && config.hasPostValidation) {
      const valObj = {
        pos: res.caret?.begin ?? 0,
        caret: res.caret?.begin ?? 0
      };
      const postRes = config.opts.postValidation.call(
        inputmask,
        res.value.split(""),
        sel,
        ch,
        valObj,
        config.opts,
        inputmask.maskset,
        false,
        false
      );
      if (postRes === false) {
        state = cloneState(prevSnap.state);
        showEmptyMask = prevSnap.showEmptyMask;
        return reject(prevText, sel);
      }
      if (postRes && typeof postRes === "object") {
        let outVal = res.value;
        let outCaret = res.caret;
        if (postRes.refreshFromBuffer) {
          const nextBuf = postRes.buffer || outVal.split("");
          outVal = setValue(nextBuf.join(""), { isMasked: true });
        }
        if (postRes.caret !== undefined) {
          outCaret =
            typeof postRes.caret === "object"
              ? postRes.caret
              : { begin: postRes.caret, end: postRes.caret };
        }
        return {
          changed: outVal !== prevText,
          accepted: true,
          value: outVal,
          caret: outCaret
        };
      }
    }

    return res;
  }

  function evalInputChar(ch, sel, proj, prevText) {
    if (ch === "-" || (config.negFront !== "" && ch === config.negFront)) {
      return toggleSign(sel);
    }
    if (config.groupSeparator !== "" && ch === config.groupSeparator) {
      return { changed: false, accepted: true, value: prevText, caret: sel };
    }

    // Typing the suffix first char on an empty jitMasking field (e.g. "%" -> "0%", #2561).
    if (
      config.jitMasking !== false &&
      !state.entered &&
      config.suffix !== "" &&
      ch === config.suffix.charAt(0) &&
      !isDigitChar(ch, definitions) &&
      ch !== config.radixPoint
    ) {
      state = createEmptyState(config);
      state.entered = true;
      state.intDigits = "0";
      state.jitSuffixShown = true;
      return accept(prevText, (p) => p.spans.intPart[1]);
    }

    if (config.financeMode) {
      return ch !== config.radixPoint && isDigitChar(ch, definitions)
        ? financeInputDigit(ch, sel)
        : reject(prevText, sel);
    }

    if (config.radixPoint !== "" && ch === config.radixPoint) {
      if (!config.hasDecimalPart) return reject(prevText, sel);
      const selInfo = analyzeSelection(sel.begin, sel.end, proj);
      const wasEntered = state.entered;
      const base = selInfo.isCollapsed
        ? {
            state: cloneState(state),
            caretModel: displayToModel(sel.begin, proj, state)
          }
        : removeSelectionFromState(state, selInfo);
      let candidate = base.state;

      if (
        selInfo.isCollapsed &&
        candidate.hasRadix &&
        proj.spans.radix[1] > proj.spans.radix[0]
      ) {
        const nextCaret = proj.spans.fracPart[0];
        return {
          changed: false,
          accepted: true,
          value: prevText,
          caret: { begin: nextCaret, end: nextCaret }
        };
      }

      // Typing radix inside integer digits splits them across integer and fraction.
      if (
        wasEntered &&
        !candidate.hasRadix &&
        base.caretModel.zone === "int" &&
        base.caretModel.index < candidate.intDigits.length
      ) {
        const left = candidate.intDigits.slice(0, base.caretModel.index);
        const right = candidate.intDigits.slice(base.caretModel.index);
        const fracPart = isFinite(config.maxDigits)
          ? right.slice(0, config.maxDigits)
          : right;
        candidate.intDigits =
          left !== "" ? left : config.placeholder === "0" ? "0" : "";
        candidate.fracSlots = config.fixedDigits
          ? buildFixedSlots(fracPart, config.maxDigits, null)
          : fracPart.split("");
      }

      if (!candidate.entered) {
        candidate.entered = true;
        candidate.intDigits = config.placeholder === "0" ? "0" : "";
      } else if (
        candidate.intDigits === "" &&
        config.placeholder === "0" &&
        !stateHasEnteredDigits(candidate)
      ) {
        candidate.intDigits = "0";
      }

      candidate.hasRadix = true;
      candidate.jitSuffixShown = config.jitMasking !== false;
      candidate.jitRadixShown = true;

      const boundRes = checkInteractiveBounds(candidate, { isRadix: true });
      if (!boundRes.ok) return reject(prevText, sel);
      candidate = boundRes.state;
      if (maxLengthExceeded(candidate)) return reject(prevText, sel);

      state = candidate;
      return accept(prevText, (p) => p.spans.fracPart[0]);
    }

    if (!isDigitChar(ch, definitions)) return reject(prevText, sel);

    const selInfo = analyzeSelection(sel.begin, sel.end, proj);
    let candidate;
    let modelPos;
    if (!selInfo.isCollapsed) {
      const removed = removeSelectionFromState(state, selInfo, {
        stripLeading: false
      });
      candidate = removed.state;
      modelPos = removed.caretModel;
      // Full-field overwrite on optional-digit mask clears old fraction (#2189, #2893).
      if (
        config.digitsOptional &&
        selInfo.begin <= proj.spans.intPart[0] &&
        selInfo.end >= proj.spans.fracPart[1]
      ) {
        candidate.hasRadix = false;
        candidate.fracSlots = [];
        modelPos = { zone: "int", index: 0 };
      }
    } else {
      candidate = cloneState(state);
      modelPos = displayToModel(sel.begin, proj, state);
    }

    candidate.entered = true;

    if (modelPos.zone === "frac" && config.hasDecimalPart) {
      candidate.hasRadix = true;
      candidate.jitRadixShown = true;
      candidate.jitSuffixShown = config.jitMasking !== false;

      if (config.fixedDigits) {
        const idx = modelPos.index;
        if (idx >= config.maxDigits) return reject(prevText, sel);
        if (
          candidate.fracSlots[idx] !== null &&
          config.insertMode &&
          candidate.fracSlots[config.maxDigits - 1] === null
        ) {
          for (let i = config.maxDigits - 1; i > idx; i--) {
            candidate.fracSlots[i] = candidate.fracSlots[i - 1];
          }
        }
        candidate.fracSlots[idx] = ch;
        modelPos = { zone: "frac", index: idx + 1 };
      } else {
        const idx = Math.min(modelPos.index, candidate.fracSlots.length);
        if (
          isFinite(config.maxDigits) &&
          candidate.fracSlots.length >= config.maxDigits
        ) {
          if (idx >= config.maxDigits) return reject(prevText, sel);
          candidate.fracSlots[idx] = ch;
        } else if (!config.insertMode && idx < candidate.fracSlots.length) {
          candidate.fracSlots[idx] = ch;
        } else {
          candidate.fracSlots.splice(idx, 0, ch);
        }
        modelPos = { zone: "frac", index: idx + 1 };
      }
    } else {
      const idx = Math.min(modelPos.index, candidate.intDigits.length);
      candidate.intDigits =
        candidate.intDigits.slice(0, idx) +
        ch +
        candidate.intDigits.slice(
          !config.insertMode && idx < candidate.intDigits.length ? idx + 1 : idx
        );
      const stripped = stripLeadingZerosWithCaret(
        candidate.intDigits,
        idx + 1,
        config
      );
      candidate.intDigits = stripped.intDigits;
      modelPos = { zone: "int", index: stripped.caretIdx };
    }

    applyEnforceNegative(candidate);
    if (maxLengthExceeded(candidate)) return reject(prevText, sel);
    const boundRes = checkInteractiveBounds(candidate);
    if (!boundRes.ok) return reject(prevText, sel);

    state = boundRes.state;
    return accept(prevText, (p) =>
      boundRes.clamped ? p.spans.intPart[1] : modelToDisplay(modelPos, p)
    );
  }

  // ---- Interactive deleteRange (Backspace / Delete / Cut) ----

  function finalizeAfterDeletion(candidate, caretModel, prevText) {
    // Orphan sign with zero entered digits left -> clear completely (#2890).
    if (candidate.negative && !stateHasEnteredDigits(candidate)) {
      return clearToEmpty(prevText, false);
    }
    if (
      !candidate.negative &&
      !stateHasEnteredDigits(candidate) &&
      (!candidate.hasRadix || config.fixedDigits)
    ) {
      return clearToEmpty(prevText, showEmptyMask);
    }
    state = candidate;
    return accept(prevText, (p) => modelToDisplay(caretModel, p));
  }

  function deleteFixedFracSlot(slotIdx, caretFn, prevText) {
    const candidate = cloneState(state);
    candidate.fracSlots.splice(slotIdx, 1);
    candidate.fracSlots.push(null);
    if (
      config.financeMode &&
      candidate.negative &&
      !stateHasNonZeroDigit(candidate)
    ) {
      return clearToEmpty(prevText, false);
    }
    if (candidate.negative && !stateHasEnteredDigits(candidate)) {
      return clearToEmpty(prevText, false);
    }
    state = candidate;
    return accept(prevText, caretFn);
  }

  function removeOptionalRadix(prevText) {
    const candidate = cloneState(state);
    const intLen = candidate.intDigits.length;
    if (candidate.fracSlots.length > 0) {
      candidate.intDigits += candidate.fracSlots.join("");
      candidate.fracSlots = [];
    }
    candidate.hasRadix = false;
    const stripped = stripLeadingZerosWithCaret(
      candidate.intDigits,
      intLen,
      config
    );
    candidate.intDigits = stripped.intDigits;
    return finalizeAfterDeletion(
      candidate,
      { zone: "int", index: stripped.caretIdx },
      prevText
    );
  }

  function deleteRange(direction, sel) {
    if (config.financeMode) {
      const finRes = financeDelete(direction, sel);
      if (finRes !== null) return finRes;
    }

    const proj = currentProj(true);
    const prevText = proj.text;
    const selInfo = analyzeSelection(sel.begin, sel.end, proj);
    if (!state.entered) return reject(prevText, sel);

    if (!selInfo.isCollapsed) {
      if (
        state.negative &&
        (selInfo.coversNegFront || selInfo.coversNegBack) &&
        !selInfo.hasIntSelection &&
        !selInfo.hasFracSelection &&
        !selInfo.coversRadix
      ) {
        return handleSignRemoval(proj, sel, selInfo);
      }

      const coversAllInt =
        state.intDigits.length === 0 ||
        (selInfo.hasIntSelection &&
          selInfo.intStart === 0 &&
          selInfo.intEnd === state.intDigits.length);
      const hasAnyFrac = state.fracSlots.some((s) => s !== null);
      const coversAllFrac =
        !hasAnyFrac ||
        (selInfo.hasFracSelection &&
          selInfo.fracStart === 0 &&
          selInfo.fracEnd >= state.fracSlots.length);
      if (
        coversAllInt &&
        coversAllFrac &&
        (!state.hasRadix || selInfo.coversRadix || config.fixedDigits) &&
        (!state.negative || selInfo.coversNegFront || selInfo.coversNegBack)
      ) {
        return clearToEmpty(
          prevText,
          showEmptyMask && config.fixedDigits && config.placeholder !== ""
        );
      }

      const removed = removeSelectionFromState(state, selInfo);
      return finalizeAfterDeletion(removed.state, removed.caretModel, prevText);
    }

    const pos = selInfo.begin;
    const modelPos = displayToModel(pos, proj, state);

    if (direction === "backspace") {
      if (
        state.negative &&
        proj.spans.negFront[1] > proj.spans.negFront[0] &&
        (pos === proj.spans.negFront[1] ||
          (pos <= proj.spans.intPart[0] && pos > proj.spans.negFront[0]))
      ) {
        return handleSignRemoval(proj, sel, {
          ...selInfo,
          coversNegFront: true,
          coversNegBack: false
        });
      }
      if (
        state.negative &&
        proj.spans.negBack[1] > proj.spans.negBack[0] &&
        pos >= proj.spans.negBack[1]
      ) {
        return handleSignRemoval(proj, sel, {
          ...selInfo,
          coversNegFront: false,
          coversNegBack: true
        });
      }

      if (modelPos.zone === "frac") {
        const idx = modelPos.index;
        if (idx > 0) {
          if (config.fixedDigits) {
            return deleteFixedFracSlot(
              idx - 1,
              (p) => modelToDisplay({ zone: "frac", index: idx - 1 }, p),
              prevText
            );
          }
          const candidate = cloneState(state);
          candidate.fracSlots.splice(idx - 1, 1);
          return finalizeAfterDeletion(
            candidate,
            { zone: "frac", index: idx - 1 },
            prevText
          );
        }
        if (config.fixedDigits) {
          const nextCaret = proj.spans.intPart[1];
          return {
            changed: false,
            accepted: true,
            value: prevText,
            caret: { begin: nextCaret, end: nextCaret }
          };
        }
        return removeOptionalRadix(prevText);
      }

      if (modelPos.index > 0) {
        const candidate = cloneState(state);
        const delIdx = modelPos.index - 1;
        candidate.intDigits =
          candidate.intDigits.slice(0, delIdx) +
          candidate.intDigits.slice(delIdx + 1);
        const stripped = stripLeadingZerosWithCaret(
          candidate.intDigits,
          delIdx,
          config
        );
        candidate.intDigits = stripped.intDigits;
        return finalizeAfterDeletion(
          candidate,
          { zone: "int", index: stripped.caretIdx },
          prevText
        );
      }

      if (state.negative && proj.spans.negFront[1] > proj.spans.negFront[0]) {
        return handleSignRemoval(proj, sel, {
          ...selInfo,
          coversNegFront: true,
          coversNegBack: false
        });
      }
      return reject(prevText, sel);
    }

    // Forward delete.
    if (
      state.negative &&
      proj.spans.negFront[1] > proj.spans.negFront[0] &&
      pos <= proj.spans.negFront[0]
    ) {
      return handleSignRemoval(proj, sel, {
        ...selInfo,
        coversNegFront: true,
        coversNegBack: false
      });
    }

    if (modelPos.zone === "int") {
      if (modelPos.index < state.intDigits.length) {
        const candidate = cloneState(state);
        const delIdx = modelPos.index;
        candidate.intDigits =
          candidate.intDigits.slice(0, delIdx) +
          candidate.intDigits.slice(delIdx + 1);
        const stripped = stripLeadingZerosWithCaret(
          candidate.intDigits,
          delIdx,
          config
        );
        candidate.intDigits = stripped.intDigits;
        // On fixed-digits masks keep the caret left of the radix point (#1351).
        const caretIdx =
          config.fixedDigits && candidate.intDigits.length === 0
            ? 0
            : stripped.caretIdx;
        return finalizeAfterDeletion(
          candidate,
          { zone: "int", index: caretIdx },
          prevText
        );
      }
      if (proj.spans.radix[1] > proj.spans.radix[0]) {
        if (config.fixedDigits) {
          // Delete across fixed radix drops frac[0] and repads right (#1351).
          return deleteFixedFracSlot(0, (p) => p.spans.intPart[1], prevText);
        }
        return removeOptionalRadix(prevText);
      }
      return reject(prevText, sel);
    }

    const idx = modelPos.index;
    if (config.fixedDigits) {
      if (idx < config.maxDigits) {
        return deleteFixedFracSlot(
          idx,
          (p) => modelToDisplay({ zone: "frac", index: idx }, p),
          prevText
        );
      }
    } else if (idx < state.fracSlots.length) {
      const candidate = cloneState(state);
      candidate.fracSlots.splice(idx, 1);
      // Keep forward Delete within a shortening fractional run (#2801).
      const nextIdx =
        candidate.fracSlots.length > 0 && idx >= candidate.fracSlots.length
          ? candidate.fracSlots.length - 1
          : idx;
      return finalizeAfterDeletion(
        candidate,
        { zone: "frac", index: nextIdx },
        prevText
      );
    }

    return reject(prevText, sel);
  }

  // ---- Exact decimal arithmetic shortcuts ----

  function applyArithmetic(op, operandRaw, sel) {
    const prevText = currentProj(true).text;
    const current = stateToDecimal(state, config);
    const operand =
      operandRaw && typeof operandRaw === "object"
        ? operandRaw
        : parseDecimal(operandRaw);
    if (current === null || operand === null) return reject(prevText, sel);

    const nextDec = applyDecimalConstraints(
      op === "add"
        ? addDecimal(current, operand)
        : multiplyDecimal(current, operand),
      config,
      { round: true, clamp: true, negToZero: true }
    );
    const nextState = decimalToState(nextDec, config, {
      forcePad: config.fixedDigits
    });
    if (maxLengthExceeded(nextState)) return reject(prevText, sel);
    state = nextState;
    return accept(prevText, endOfNumber);
  }

  function handleKeyDown(e, sel) {
    if (!e) return undefined;
    const shortcut = e.location !== 3 && config.shortcuts?.[e.key];
    if (shortcut !== undefined && String(shortcut).length > 1) {
      return applyArithmetic("mul", shortcut, sel);
    }
    if (e.ctrlKey && (e.key === keys.ArrowUp || e.key === keys.ArrowDown)) {
      const stepDec = parseDecimal(config.step);
      if (stepDec === null) return undefined;
      return applyArithmetic(
        "add",
        e.key === keys.ArrowUp ? stepDec : negateDecimal(stepDec),
        sel
      );
    }
    return undefined;
  }

  // ---- Paste & raw input fallback ----

  function paste(pastedText, sel) {
    const proj = currentProj(true);
    const prevText = proj.text;
    if (pastedText === undefined || pastedText === null) {
      return reject(prevText, sel);
    }

    const text = String(pastedText);
    const selInfo = analyzeSelection(sel.begin, sel.end, proj);
    const isFullReplace =
      !state.entered ||
      (!selInfo.isCollapsed &&
        selInfo.begin <= proj.spans.intPart[0] &&
        selInfo.end >= proj.spans.fracPart[1]);

    if (isFullReplace) {
      state = parseExternalValue(runBeforeMask(text, true), config);
      return accept(prevText, endOfNumber);
    }

    let curSel = sel;
    let changed = false;
    if (!selInfo.isCollapsed) {
      const removed = removeSelectionFromState(state, selInfo, {
        stripLeading: text.length === 0
      });
      state = removed.state;
      const cPos = modelToDisplay(removed.caretModel, currentProj(true));
      curSel = { begin: cPos, end: cPos };
      changed = true;
    }
    for (let i = 0; i < text.length; i++) {
      const r = inputChar(text.charAt(i), curSel);
      if (r.accepted) {
        changed = changed || r.changed;
        curSel = r.caret;
      }
    }
    const nextProj = currentProj(true);
    return {
      changed: changed || nextProj.text !== prevText,
      accepted: true,
      value: nextProj.text,
      caret: curSel
    };
  }

  function applyRawInput(nativeVal, nativeCaret, inputType) {
    const oldVal = currentProj(true).text;
    if (nativeVal === oldVal) {
      return {
        changed: false,
        accepted: true,
        value: oldVal,
        caret: nativeCaret
      };
    }

    if (
      inputType === "insertReplacementText" ||
      (oldVal === "" && nativeVal.length > 1)
    ) {
      state = parseExternalValue(nativeVal, config);
      return accept(oldVal, endOfNumber);
    }

    const caretPos = nativeCaret.begin ?? nativeVal.length;
    const insLen = Math.max(0, nativeVal.length - oldVal.length);
    let prefixLen = 0;
    const maxPrefix = Math.min(
      oldVal.length,
      nativeVal.length,
      Math.max(0, caretPos - insLen)
    );
    while (
      prefixLen < maxPrefix &&
      oldVal.charAt(prefixLen) === nativeVal.charAt(prefixLen)
    ) {
      prefixLen++;
    }

    let suffixLen = 0;
    const maxSuffix = Math.min(
      oldVal.length - prefixLen,
      nativeVal.length - prefixLen,
      nativeVal.length - caretPos
    );
    while (
      suffixLen < maxSuffix &&
      oldVal.charAt(oldVal.length - 1 - suffixLen) ===
        nativeVal.charAt(nativeVal.length - 1 - suffixLen)
    ) {
      suffixLen++;
    }

    const oldStart = prefixLen;
    const oldEnd = oldVal.length - suffixLen;
    const inserted = nativeVal.slice(prefixLen, nativeVal.length - suffixLen);

    if (inserted.length === 0 && oldEnd > oldStart) {
      if (oldEnd - oldStart === 1) {
        return inputType === "deleteContentForward"
          ? deleteRange("delete", { begin: oldStart, end: oldStart })
          : deleteRange("backspace", { begin: oldEnd, end: oldEnd });
      }
      return deleteRange("backspace", { begin: oldStart, end: oldEnd });
    }

    if (inserted.length === 1) {
      const shortcut = config.shortcuts?.[inserted];
      if (shortcut !== undefined && String(shortcut).length > 1) {
        return applyArithmetic("mul", shortcut, {
          begin: oldStart,
          end: oldEnd
        });
      }
      return inputChar(inserted, { begin: oldStart, end: oldEnd });
    }

    return paste(inserted, { begin: oldStart, end: oldEnd });
  }

  // ---- Focus / Blur / Caret ----

  function getEmptyMask() {
    return project(createEmptyState(config), config, {
      showEmptyMask: true
    }).text;
  }

  function getInitialCaret() {
    const proj = currentProj(true);
    return !state.entered && config.financeMode
      ? endOfNumber(proj)
      : proj.spans.intPart[1];
  }

  function getClickCaret(sel, tabbed) {
    if (tabbed) sel = { begin: sel.end, end: sel.end };
    if (sel.begin !== sel.end) return undefined;

    const proj = currentProj(true);
    const maxPos = endOfNumber(proj);
    switch (config.positionCaretOnClick) {
      case "none":
        return undefined;
      case "select":
        return { begin: 0, end: proj.text.length };
      case "ignore":
        return { begin: maxPos, end: maxPos };
      case "radixFocus":
        if (inputmask.clicked > 1 && !state.entered) return undefined;
        if (
          !state.entered ||
          (config.hasDecimalPart &&
            config.placeholder !== "" &&
            (state.intDigits === "" ||
              state.intDigits === config.placeholder) &&
            sel.begin <= proj.spans.intPart[1])
        ) {
          return { begin: proj.spans.intPart[1], end: proj.spans.intPart[1] };
        }
        return sel.begin > maxPos
          ? { begin: maxPos, end: maxPos }
          : { begin: sel.begin, end: sel.begin };
      default: {
        const p = Math.max(proj.spans.negFront[0], Math.min(sel.begin, maxPos));
        return { begin: p, end: p };
      }
    }
  }

  function onFocus() {
    showEmptyMask = config.showMaskOnFocus || !config.clearMaskOnLostFocus;
    return { value: currentProj(showEmptyMask).text, caret: getInitialCaret() };
  }

  function onBlur() {
    showEmptyMask = !config.clearMaskOnLostFocus;
    if (!state.entered) {
      return { value: currentProj(showEmptyMask).text, incomplete: false };
    }

    if (!stateHasEnteredDigits(state)) {
      if (state.hasRadix && config.placeholder === "0") {
        state.intDigits = "0";
      } else {
        state = createEmptyState(config);
        return { value: currentProj(showEmptyMask).text, incomplete: false };
      }
    }

    const dec = stateToDecimal(state, config);
    if (dec !== null) {
      if (config.min !== null && compareDecimal(dec, config.min) < 0) {
        state = clampStateToBound(config.min);
      } else if (config.max !== null && compareDecimal(dec, config.max) > 0) {
        state = clampStateToBound(config.max);
      }
    }

    if (state.negative && !stateHasNonZeroDigit(state)) state.negative = false;
    applyEnforceNegative(state);

    const hasAnyFracDigit = state.fracSlots.some((s) => s !== null);
    const shouldPadDigits =
      config.hasDecimalPart &&
      isFinite(config.maxDigits) &&
      config.maxDigits > 0 &&
      !(config.financeMode && config.placeholder === "") &&
      (config.enforceDigitsOnBlur ||
        (config.fixedDigits && config.jitMasking === false));

    if (shouldPadDigits) {
      state.hasRadix = true;
      state.jitRadixShown = true;
      state.jitSuffixShown = config.jitMasking !== false;
      if (state.intDigits === "" && config.placeholder !== "") {
        state.intDigits = "0";
      }
      if (config.fixedDigits) {
        for (let i = 0; i < config.maxDigits; i++) {
          if (state.fracSlots[i] === null) state.fracSlots[i] = "0";
        }
      } else {
        while (state.fracSlots.length < config.maxDigits) {
          state.fracSlots.push("0");
        }
      }
    } else if (
      config.hasDecimalPart &&
      config.minDigits > 0 &&
      !config.fixedDigits &&
      !(config.financeMode && config.placeholder === "")
    ) {
      state.hasRadix = true;
      state.jitRadixShown = true;
      state.jitSuffixShown = config.jitMasking !== false;
      if (state.intDigits === "" && config.placeholder !== "") {
        state.intDigits = "0";
      }
      while (state.fracSlots.length < config.minDigits) {
        state.fracSlots.push("0");
      }
    } else if (state.hasRadix && !hasAnyFracDigit && !config.rangeDigits) {
      state.hasRadix = false;
      state.fracSlots = emptyFracSlots(config);
    }

    const complete = isComplete();
    if (!complete && config.clearIncomplete) {
      state = createEmptyState(config);
      return { value: currentProj(showEmptyMask).text, incomplete: true };
    }
    return { value: currentProj(showEmptyMask).text, incomplete: !complete };
  }

  // ---- Unmask / IsComplete / Format / IsValid / SetValue ----

  function getUnmaskedValue() {
    if (!state.entered) {
      return config.nullable ? "" : config.unmaskAsNumber ? NaN : "";
    }

    let rawInt = state.intDigits;
    let rawFrac = "";
    const showFixed =
      config.fixedDigits &&
      (config.jitMasking === false || state.hasRadix || state.jitRadixShown);

    if (showFixed) {
      for (let i = 0; i < config.maxDigits; i++) {
        rawFrac += state.fracSlots[i] !== null ? state.fracSlots[i] : "0";
      }
    } else if (
      state.hasRadix ||
      (config.minDigits > 0 && config.jitMasking === false)
    ) {
      for (let i = 0; i < state.fracSlots.length; i++) {
        if (state.fracSlots[i] !== null) rawFrac += state.fracSlots[i];
      }
      if (
        config.minDigits > 0 &&
        config.placeholder !== "" &&
        config.jitMasking === false
      ) {
        while (rawFrac.length < config.minDigits) rawFrac += "0";
      }
    }

    if (rawInt === "" && rawFrac === "" && !state.hasRadix) {
      return config.unmaskAsNumber
        ? NaN
        : state.negative
          ? config.negFront + config.negBack
          : "";
    }
    if (
      rawInt === "" &&
      config.placeholder !== "" &&
      (state.hasRadix || showFixed)
    ) {
      rawInt = "0";
    }

    let result;
    if (config.unmaskAsNumber) {
      const dec = stateToDecimal(state, config);
      result =
        dec === null
          ? NaN
          : Number(
              (dec.neg ? "-" : "") + dec.int + (dec.frac ? "." + dec.frac : "")
            );
    } else {
      const radixOut =
        state.hasRadix || (showFixed && rawFrac.length > 0)
          ? config.radixPoint
          : "";
      result =
        (state.negative ? config.negFront : "") +
        rawInt +
        radixOut +
        rawFrac +
        (state.negative ? config.negBack : "");
    }

    return config.hasCustomOnUnMask
      ? config.opts.onUnMask.call(
          inputmask,
          currentProj().text,
          result,
          config.opts
        )
      : result;
  }

  function isComplete() {
    if (config.hasCustomIsComplete) {
      return config.opts.isComplete(currentProj().text.split(""), config.opts);
    }
    return state.entered && stateHasEnteredDigits(state);
  }

  function setValue(
    value,
    { isMasked, fromSetValue = false, fromInitial = false } = {}
  ) {
    if (value === null || value === undefined || String(value).trim() === "") {
      state = createEmptyState(config);
      showEmptyMask = !config.clearMaskOnLostFocus;
      return currentProj(showEmptyMask).text;
    }

    state = parseExternalValue(runBeforeMask(value, isMasked), config, {
      isMasked,
      clamp: true,
      round: true
    });
    if (
      (fromSetValue || fromInitial) &&
      state.entered &&
      state.negative &&
      !stateHasNonZeroDigit(state)
    ) {
      state.negative = false;
    }
    return currentProj(showEmptyMask).text;
  }

  function format(value) {
    state = parseExternalValue(runBeforeMask(value, false), config, {
      isMasked: false,
      clamp: true,
      round: true
    });
    if (
      state.entered &&
      state.hasRadix &&
      !config.fixedDigits &&
      !state.fracSlots.some((s) => s !== null) &&
      !config.rangeDigits
    ) {
      state.hasRadix = false;
    }
    return currentProj(false).text;
  }

  function isValid(value) {
    return value === undefined
      ? isComplete()
      : validateFormattedString(runBeforeMask(value, true), config);
  }

  function unmask(value) {
    state = parseExternalValue(runBeforeMask(value, true), config, {
      isMasked: true,
      clamp: false,
      round: false
    });
    if (config.hasOnBeforeWrite) {
      applyBeforeWrite(undefined, currentProj().text, 0);
    }
    return getUnmaskedValue();
  }

  function applyBeforeWrite(event, value, caretPos) {
    if (!config.hasOnBeforeWrite) return { value, caret: caretPos };
    const buf = String(value ?? "").split("");
    const res = config.opts.onBeforeWrite.call(
      inputmask,
      event,
      buf,
      caretPos,
      config.opts
    );
    let outVal = buf.join("");
    let outCaret = caretPos;
    if (res) {
      if (res.refreshFromBuffer) {
        const nextBuf = res.buffer || buf;
        outVal = setValue(nextBuf.join(""), { isMasked: true });
      }
      if (res.caret !== undefined) {
        outCaret =
          typeof res.caret === "object"
            ? res.caret
            : { begin: res.caret, end: res.caret };
      }
    }
    return { value: outVal, caret: outCaret };
  }

  return {
    config,
    getDisplayValue: () => currentProj().text,
    getEmptyMask,
    hasValue: () => state.entered,
    getUnmaskedValue,
    isComplete,
    snapshot: () => ({
      state: cloneState(state),
      showEmptyMask,
      display: currentProj().text
    }),
    restore: (snap) => {
      if (!snap) return;
      state = cloneState(snap.state);
      showEmptyMask = snap.showEmptyMask;
    },
    getInitialCaret,
    getClickCaret,
    getEndCaret: () => endOfNumber(currentProj(true)),
    getHomeCaret: () => 0,
    setValue,
    format,
    isValid,
    unmask,
    applyBeforeWrite,
    inputChar,
    deleteRange,
    paste,
    applyRawInput,
    handleKeyDown,
    onFocus,
    onBlur
  };
}
