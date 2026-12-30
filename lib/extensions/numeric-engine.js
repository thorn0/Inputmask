/*
 Dedicated semantic editing engine for Inputmask numeric aliases.

 State is a plain decimal value `{ neg, int, frac }` (`frac === null` means no
 radix; `frac === ""` means a trailing radix). Formatting is a pure projection
 that emits display text plus a single logical-character offset table (`charPos`)
 used for all caret, selection, and finance-mode edits.
 */
import {
  ZERO,
  absDecimal,
  calculateDecimal,
  compareDecimal,
  dec,
  hasDigits,
  isZeroDecimal,
  negateDecimal,
  normalizeDecimal,
  parseDecimal,
  roundDecimal,
  toAsciiDigits
} from "./numeric-decimal";

export { toAsciiDigits };

// Resolved dynamically so runtime Inputmask.extendDefinitions({ 9: ... }) works,
// caching the compiled RegExp while the validator string is unchanged.
let lastDigitValidator, lastDigitRe;
function isDigitChar(ch, definitions) {
  if (!ch) return false;
  const validator = definitions["9"].validator;
  if (validator !== lastDigitValidator) {
    lastDigitValidator = validator;
    lastDigitRe = new RegExp(validator, "u");
  }
  return lastDigitRe.test(ch);
}

function groupInteger(intStr, sep, groupSizes, pos, offset) {
  const len = intStr.length;
  if (!sep || (groupSizes[0] > 0 && len <= groupSizes[0])) {
    if (pos) {
      for (let i = 0; i < len; i++) pos.push(offset + i);
    }
    return intStr;
  }
  const breaks = [];
  let rem = len,
    idx = 0;
  while (rem > 0) {
    rem -= groupSizes[Math.min(idx++, groupSizes.length - 1)];
    if (rem > 0) breaks.push(rem);
  }
  let text = "",
    b = breaks.length - 1;
  for (let i = 0; i < len; i++) {
    if (b >= 0 && breaks[b] === i) {
      text += sep;
      b--;
    }
    if (pos) pos.push(offset + text.length);
    text += intStr.charAt(i);
  }
  return text;
}

function isEmptyState(st) {
  return !st.neg && !st.int && st.frac === null;
}

function decimalString(d) {
  return (d.neg ? "-" : "") + d.int + (d.frac ? "." + d.frac : "");
}

function financeIndex(v, idx) {
  return idx - Number(v.hasPoint && idx > v.intLen);
}

/**
 * Create a NumericEngine bound to an Inputmask instance.
 */
export function createNumericEngine(inputmask, deps) {
  const opts = inputmask.opts,
    userOptions = inputmask.userOptions,
    { definitions, keys, maskSpec } = deps;

  const financeMode = userOptions?.numericInput === true,
    radixPoint = opts.radixPoint ?? ".",
    maxIntDigits = maskSpec?.maxIntDigits ?? Infinity,
    placeholder =
      opts.placeholder !== undefined ? String(opts.placeholder).charAt(0) : "0";

  let minDigits = 0,
    maxDigits = 0,
    rangeDigits = false;

  if (maskSpec) {
    maxDigits = maskSpec.digits;
    minDigits =
      maxDigits > 0 &&
      (financeMode || (!maskSpec.optFrac && opts.digitsOptional === false))
        ? maxDigits
        : 0;
  } else if (financeMode) {
    const raw = String(opts.digits ?? ""),
      d =
        opts.digits === undefined || isNaN(opts.digits)
          ? raw.includes(",")
            ? parseInt(raw.split(",")[0], 10)
            : 2
          : parseInt(opts.digits, 10);
    minDigits = maxDigits = isFinite(d) && d >= 0 ? d : 0;
  } else if (
    opts.digits !== undefined &&
    opts.digits !== 0 &&
    opts.digits !== "0"
  ) {
    const raw = String(opts.digits).trim(),
      parts = raw.split(",");
    if (parts.length === 2 && isFinite(parts[0]) && parts[0] !== "") {
      minDigits = Math.max(0, parseInt(parts[0], 10));
      maxDigits =
        parts[1] === "*" || !isFinite(parts[1]) || parts[1] === ""
          ? Infinity
          : Math.max(minDigits, parseInt(parts[1], 10));
      rangeDigits = true;
    } else if (raw === "*" || isNaN(raw)) {
      maxDigits = Infinity;
    } else {
      maxDigits = Math.max(0, parseInt(raw, 10));
      minDigits = opts.digitsOptional === false ? maxDigits : 0;
    }
  }

  const hasDecimal = radixPoint !== "" && maxDigits > 0;
  if (!hasDecimal) {
    minDigits = maxDigits = 0;
    rangeDigits = false;
  }
  let groupSep = maskSpec
    ? (userOptions?.groupSeparator ?? maskSpec.groupSep ?? "")
    : (opts.groupSeparator ?? "");
  if (groupSep === radixPoint && hasDecimal) {
    groupSep = radixPoint === "." ? "," : radixPoint === "," ? "." : "";
  }
  const fixedDigits = hasDecimal && minDigits === maxDigits;
  if (!hasDecimal && userOptions?.inputmode === undefined) {
    opts.inputmode = "numeric";
  }

  let clickMode =
    userOptions?.positionCaretOnClick !== undefined
      ? userOptions.positionCaretOnClick
      : opts.positionCaretOnClick === "lvp"
        ? "radixFocus"
        : opts.positionCaretOnClick || "radixFocus";
  if (clickMode === "radixFocus" && (financeMode || placeholder === "")) {
    clickMode = "lvp";
  }

  const escChar = opts.escapeChar ?? "\\",
    unescapeAffix = (s) => {
      if (!s || !escChar || !s.includes(escChar)) return s || "";
      let out = "";
      for (let i = 0; i < s.length; i++) {
        if (s.charAt(i) === escChar && i + 1 < s.length) {
          out += s.charAt(++i);
        } else {
          out += s.charAt(i);
        }
      }
      return out;
    },
    groupSizes =
      Array.isArray(opts.groupSizes) && opts.groupSizes.length > 0
        ? opts.groupSizes
        : maskSpec?.groupSizes
          ? maskSpec.groupSizes
          : typeof opts.groupSize === "number" && opts.groupSize > 0
            ? [opts.groupSize]
            : [3],
    prefix = unescapeAffix(
      maskSpec ? (userOptions?.prefix ?? maskSpec.prefix) : opts.prefix || ""
    ),
    suffix = unescapeAffix(
      maskSpec ? (userOptions?.suffix ?? maskSpec.suffix) : opts.suffix || ""
    ),
    isJit = opts.jitMasking !== false && opts.jitMasking !== undefined,
    jitNum = typeof opts.jitMasking === "number" ? opts.jitMasking : 0,
    effPrefix = isJit && groupSep ? "" : prefix,
    negFront = opts.negationSymbol?.front ?? "-",
    negBack = opts.negationSymbol?.back ?? "",
    enforceNegative = Boolean(opts.enforceNegative),
    hasCustomOnUnMask =
      typeof opts.onUnMask === "function" &&
      opts.onUnMask !== deps.defaultOnUnMask;

  function parseBound(raw) {
    if (raw === null || raw === undefined || raw === "") return null;
    if (typeof raw === "number") return parseDecimal(raw);
    let s = String(raw).trim();
    if (groupSep) s = s.split(groupSep).join("");
    if (radixPoint === ",") s = s.replace(",", ".");
    return parseDecimal(s);
  }

  let min = parseBound(opts.min),
    max = parseBound(opts.max);
  if (enforceNegative) {
    if (min && compareDecimal(min, ZERO) > 0) min = null;
    if (max && compareDecimal(max, ZERO) > 0) max = null;
  }
  if (max?.neg && min && isZeroDecimal(min)) min = null;
  const hasNegBound = Boolean(min?.neg || max?.neg),
    minPositive = Boolean(min && compareDecimal(min, ZERO) > 0),
    minNonNeg = Boolean(min && compareDecimal(min, ZERO) >= 0),
    maxNonNeg = Boolean(max && compareDecimal(max, ZERO) >= 0),
    stripZeros =
      maskSpec && !financeMode
        ? userOptions?.stripLeadingZeroes === true
        : opts.stripLeadingZeroes !== false,
    allowMinus =
      (maskSpec
        ? userOptions?.allowMinus === true
        : opts.allowMinus !== false) ||
      enforceNegative ||
      hasNegBound;

  const substitutes = { ...(opts.substitutes || {}) };
  if (radixPoint !== "" && opts.substituteRadixPoint !== false) {
    const other = radixPoint === "." ? "," : ".";
    if (substitutes[other] === undefined) substitutes[other] = radixPoint;
  }

  let state = dec(),
    showEmpty = opts.clearMaskOnLostFocus === false,
    committed = false,
    jitSuffix = false;

  function editState(next, nextJitSuffix = jitSuffix) {
    state = next;
    committed = false;
    jitSuffix = nextJitSuffix;
  }

  function commitState(next, nextJitSuffix) {
    state = next;
    committed = !isEmptyState(next);
    jitSuffix = nextJitSuffix ?? (committed && isJit);
  }

  const isDigit = (ch) => isDigitChar(ch, definitions);

  function stripLeading(intStr, caretIdx) {
    if (!stripZeros || intStr.length <= 1) {
      return [intStr, caretIdx];
    }
    let s = 0;
    while (s < intStr.length - 1 && toAsciiDigits(intStr.charAt(s)) === "0") {
      s++;
    }
    return s === 0
      ? [intStr, caretIdx]
      : [intStr.slice(s), Math.max(0, caretIdx - s)];
  }

  function parseGroupedInt(intText) {
    const hasSep = Boolean(groupSep && intText.includes(groupSep)),
      digits = hasSep ? intText.split(groupSep).join("") : intText;
    if (!digits) return null;
    for (let i = 0; i < digits.length; i++) {
      if (!isDigit(digits.charAt(i))) return null;
    }
    return !hasSep || groupInteger(digits, groupSep, groupSizes) === intText
      ? digits
      : null;
  }

  function parseFraction(text, strict) {
    let digits = "";
    for (let i = 0; i < text.length; i++) {
      const ch = text.charAt(i);
      if (isDigit(ch)) digits += ch;
      else if (ch === placeholder) digits += "0";
      else if (strict) return null;
    }
    return digits;
  }

  // ---- Pure projection + single logical-character offset table ----

  let renderCache = null;

  function render(st = state, allowEmpty = showEmpty, isCommitted = committed) {
    const empty = isEmptyState(st),
      effAllow = empty ? allowEmpty : true;
    if (
      renderCache &&
      renderCache.st === st &&
      renderCache.allow === effAllow &&
      renderCache.committed === isCommitted &&
      renderCache.jit === jitSuffix &&
      renderCache.enf === opts.enforceDigitsOnBlur
    ) {
      return renderCache.view;
    }

    let view;
    if (
      empty &&
      (!allowEmpty ||
        (isJit && typeof opts.jitMasking !== "number") ||
        (placeholder === "" && !prefix && !suffix && !rangeDigits))
    ) {
      view = {
        text: "",
        empty: true,
        start: 0,
        wholeEnd: 0,
        end: 0,
        intLen: 0,
        hasPoint: false,
        placeholderInt: false,
        charPos: [],
        negFrontLen: 0,
        negBackLen: 0,
        index: () => 0,
        offset: () => 0
      };
    } else {
      const hasPoint =
          hasDecimal &&
          (empty
            ? rangeDigits || (fixedDigits && placeholder !== "")
            : st.frac !== null ||
              (minDigits > 0 && (!isJit || isCommitted)) ||
              (rangeDigits &&
                (!isJit || jitNum >= suffix.length + 1) &&
                st.int.length > 0)),
        showSuffix =
          suffix !== "" &&
          (empty
            ? !isJit
            : !isJit ||
              jitNum >= 1 ||
              isCommitted ||
              jitSuffix ||
              hasPoint ||
              (st.neg && negBack !== "")),
        negFrontLen = st.neg ? negFront.length : 0,
        negBackLen = st.neg ? negBack.length : 0,
        left = empty
          ? isJit
            ? ""
            : prefix
          : (st.neg ? negFront : "") + effPrefix,
        placeholderInt =
          st.int === "" &&
          placeholder !== "" &&
          (empty ||
            hasPoint ||
            isCommitted ||
            jitSuffix ||
            (st.neg && (fixedDigits || effPrefix !== ""))),
        start = left.length,
        charPos = [];

      let text = left;
      if (st.int !== "") {
        text += groupInteger(st.int, groupSep, groupSizes, charPos, start);
      } else if (placeholderInt) {
        charPos.push(start);
        text += placeholder;
      }

      const wholeEnd = text.length,
        intLen = charPos.length;

      if (hasPoint) {
        charPos.push(text.length);
        text += radixPoint;
        const rawFrac = st.frac || "",
          padTarget = empty
            ? placeholder !== ""
              ? minDigits
              : 0
            : isCommitted
              ? opts.enforceDigitsOnBlur && isFinite(maxDigits)
                ? maxDigits
                : minDigits
              : isJit
                ? 0
                : minDigits,
          padChar =
            !empty && isCommitted && placeholder !== "" ? "0" : placeholder,
          fracText =
            padChar && rawFrac.length < padTarget
              ? rawFrac.padEnd(padTarget, padChar)
              : rawFrac;
        for (let i = 0; i < fracText.length; i++) {
          charPos.push(text.length);
          text += fracText.charAt(i);
        }
      }

      const end = text.length;
      text += (showSuffix ? suffix : "") + (st.neg ? negBack : "");

      view = {
        text,
        empty,
        start,
        wholeEnd,
        end,
        intLen,
        hasPoint,
        placeholderInt,
        charPos,
        negFrontLen,
        negBackLen,
        index(pos) {
          let i = 0;
          while (i < charPos.length && charPos[i] < pos) i++;
          return i;
        },
        offset(idx) {
          if (idx <= 0) return start;
          if (idx >= charPos.length) return end;
          const prev = idx - 1;
          return (
            charPos[prev] +
            (hasPoint && prev === intLen ? radixPoint.length : 1)
          );
        }
      };
    }

    renderCache = {
      st,
      allow: effAllow,
      committed: isCommitted,
      jit: jitSuffix,
      enf: opts.enforceDigitsOnBlur,
      view
    };
    return view;
  }

  const emptyMask = render(dec(), true, false).text;

  // ---- Anchored wrapper matching, strict isValid, and external parsing ----

  function stripRawSign(str) {
    if (
      (negFront || negBack) &&
      str.length >= negFront.length + negBack.length &&
      (!negFront || str.startsWith(negFront)) &&
      (!negBack || str.endsWith(negBack))
    ) {
      return {
        neg: true,
        body: str.slice(negFront.length, str.length - negBack.length)
      };
    }
    if (str.startsWith("-")) return { neg: true, body: str.slice(1) };
    if (str.startsWith("+")) return { neg: false, body: str.slice(1) };
    return { neg: false, body: str };
  }

  function parseRawNumber(str) {
    const raw = stripRawSign(str),
      s = raw.body,
      sep =
        opts.inputType === "number"
          ? "."
          : hasDecimal || groupSep !== radixPoint
            ? radixPoint
            : "";
    let sawRadix = false,
      sawDigit = false;
    for (let i = 0; i < s.length;) {
      if (sep !== "" && s.startsWith(sep, i)) {
        if (sawRadix) return null;
        sawRadix = true;
        i += sep.length;
      } else if (isDigit(s.charAt(i))) {
        sawDigit = true;
        i++;
      } else {
        return null;
      }
    }
    return sawDigit ? raw : null;
  }

  function matchWrapper(str, allowOmittedJitSuffix) {
    const tryEnv = (left, right, neg) =>
      str.length >= left.length + right.length &&
      (!left || str.startsWith(left)) &&
      (!right || str.endsWith(right))
        ? {
            matched: true,
            neg,
            body: str.slice(left.length, str.length - right.length)
          }
        : null;

    if (negFront || negBack) {
      const m =
        tryEnv(negFront + effPrefix, suffix + negBack, true) ||
        (allowOmittedJitSuffix && isJit && suffix && !negBack
          ? tryEnv(negFront + effPrefix, "", true)
          : null);
      if (m) return m;
    }

    if (effPrefix || suffix) {
      const m =
        tryEnv(effPrefix, suffix, false) ||
        (allowOmittedJitSuffix && isJit && suffix
          ? tryEnv(effPrefix, "", false)
          : null);
      if (m) return m;
    }

    return { matched: false, neg: false, body: str };
  }

  // A number has no text format to check: it only has to fit the mask unchanged.
  function validateNumber(value) {
    const p = parseDecimal(value);
    if (!p || (p.neg && !allowMinus)) return false;
    const { d, adjusted } = constrain(p);
    return !adjusted && d.neg === p.neg && d.int.length <= maxIntDigits;
  }

  function validateFormatted(value) {
    if (value == null) return false;
    if (typeof value === "number") return validateNumber(value);
    const raw = String(value);
    if (!raw) return false;

    const w = matchWrapper(raw, true);
    if (!w.matched && (effPrefix || (suffix && !isJit))) return false;
    const s = w.body;
    if (!s || (w.neg && !allowMinus)) {
      return false;
    }

    let intPart = s,
      fracPart = null;
    if (hasDecimal && radixPoint && s.includes(radixPoint)) {
      const idx = s.indexOf(radixPoint);
      if (s.indexOf(radixPoint, idx + radixPoint.length) !== -1) return false;
      intPart = s.slice(0, idx);
      fracPart = s.slice(idx + radixPoint.length);
    }

    let intDigits = "";
    if (intPart === "") {
      if (placeholder !== "" || !fracPart) return false;
    } else {
      intDigits = parseGroupedInt(intPart);
      if (intDigits === null || intDigits.length > maxIntDigits) {
        return false;
      }
    }

    let fracDigits = "";
    if (fracPart !== null) {
      if (fracPart === "" && !rangeDigits) return false;
      fracDigits = parseFraction(fracPart, true);
      if (
        fracDigits === null ||
        fracPart.length > maxDigits ||
        (minDigits > 0 && !isJit && fracPart.length < minDigits)
      ) {
        return false;
      }
    } else if (hasDecimal && minDigits > 0 && !isJit) {
      return false;
    }

    const d = normalizeDecimal(w.neg, intDigits, fracDigits);
    if (enforceNegative && !isZeroDecimal(d) && !w.neg) return false;
    return !exceededBound(d);
  }

  function exceededBound(d) {
    if (min && compareDecimal(d, min) < 0) return min;
    if (max && compareDecimal(d, max) > 0) return max;
    return null;
  }

  function constrain(d, negToZero = false) {
    let out = applyEnforceNeg(d);
    const rounded = out.frac?.length > maxDigits;
    if (rounded) out = roundDecimal(out, maxDigits, opts.roundingFN);

    // Clamp a negative value before stripping its sign (e.g. percentage).
    let bound = exceededBound(out);
    if (!bound && !allowMinus && out.neg) {
      out = negToZero ? ZERO : absDecimal(out);
      bound = exceededBound(out);
    }
    if (bound) out = bound;
    return { d: isZeroDecimal(out) ? ZERO : out, adjusted: rounded || !!bound };
  }

  function fromDecimal(d, padTo = 0, keepEmptyRadix = false) {
    const intOut = d.int;
    if (!hasDecimal) return dec(d.neg, intOut, null);
    let frac = (d.frac || "").slice(0, maxDigits);
    const target = Math.min(Math.max(padTo, minDigits), maxDigits);
    if (isFinite(target) && frac.length < target) {
      frac = frac.padEnd(target, "0");
    }
    return dec(
      d.neg,
      intOut,
      frac.length > 0 || minDigits > 0 || keepEmptyRadix ? frac : null
    );
  }

  function clampFinance(digits, neg) {
    const fitted = financeFromDigits(digits, neg),
      bound = exceededBound(stateToDecimal(fitted));
    return bound ? fromDecimal(bound) : fitted;
  }

  function parseBody(body, neg, isRaw = false, fitOverflow = false) {
    if (
      !isRaw &&
      groupSep &&
      body.includes(groupSep) &&
      (hasDecimal ||
        groupSep !== "." ||
        (radixPoint !== "" && radixPoint !== ".") ||
        parseGroupedInt(body) !== null)
    ) {
      body = body.split(groupSep).join("");
    }

    const splitSep =
        radixPoint !== "" && body.includes(radixPoint)
          ? radixPoint
          : !hasDecimal && body.includes(".")
            ? "."
            : "",
      splitIdx = splitSep ? body.indexOf(splitSep) : -1,
      rawInt = splitIdx === -1 ? body : body.slice(0, splitIdx),
      rawFrac = splitIdx === -1 ? "" : body.slice(splitIdx + splitSep.length),
      hadRadix = splitIdx !== -1 && hasDecimal;

    let intRaw = "";
    for (let i = 0; i < rawInt.length; i++) {
      const ch = rawInt.charAt(i);
      if (isDigit(ch)) intRaw += ch;
      else if (ch === "-" && !intRaw) neg = true;
    }
    const fracRaw = parseFraction(rawFrac, false);

    if (!intRaw && !fracRaw) return neg ? fromDecimal(ZERO) : dec();

    [intRaw] = stripLeading(intRaw, 0);

    const rawNorm = normalizeDecimal(neg, intRaw, fracRaw),
      { d: out, adjusted } = constrain(rawNorm);
    let target = adjusted ? out : dec(out.neg, intRaw || "0", fracRaw);
    if (fitOverflow && out.int.length > maxIntDigits) {
      if (financeMode) {
        const rawDigits =
          (rawNorm.int === "0" && rawNorm.frac ? "" : rawNorm.int) +
          (rawNorm.frac || "");
        return clampFinance(
          rawDigits.slice(0, maxIntDigits + maxDigits),
          out.neg
        );
      }
      target = dec(out.neg, out.int.slice(0, maxIntDigits), out.frac);
    }
    // Rounding or clamping replaces the digits. A sign change preserves them.
    return fromDecimal(
      target,
      hadRadix ? fracRaw.length : 0,
      hadRadix && !adjusted
    );
  }

  // The method decides what a string means:
  // - masked === true: display text (unmask, formatted buffer re-entry).
  // - masked === false: value (format, setValue) — plain number literally, else display.
  // - masked === undefined: DOM value / initial / paste — value when autoUnmask or
  //   inputType "number", otherwise display text (requires complete prefix & suffix).
  function parseExternal(rawValue, masked, fitOverflow = false) {
    if (rawValue == null) return dec();
    if (typeof rawValue === "number") {
      const p = parseDecimal(rawValue);
      return p ? fromDecimal(constrain(p).d) : dec();
    }

    const str = String(rawValue);
    if (str.trim() === "") return dec();

    if (
      opts.inputType === "number" &&
      masked !== true &&
      (!fitOverflow || !isFinite(maxIntDigits))
    ) {
      const p = parseDecimal(str);
      if (p) {
        const fracLen = str.includes(".")
          ? str.split(".")[1].replace(/[^0-9]/g, "").length
          : 0;
        return fromDecimal(constrain(p).d, fracLen);
      }
    }

    const raw =
      masked !== true &&
      (masked === false || opts.autoUnmask || opts.inputType === "number") &&
      parseRawNumber(str);
    let { neg, body, matched } = raw || matchWrapper(str, false);
    if (!raw && !matched) {
      const tPre = prefix.trim(),
        tSuf = suffix.trim(),
        nonNum = (s) => s !== "" && !/^[\d.,-]+$/.test(s);
      if (nonNum(tPre) && body.startsWith(tPre)) {
        body = body.slice(tPre.length);
      }
      if (nonNum(tSuf) && body.endsWith(tSuf)) {
        body = body.slice(0, body.length - tSuf.length);
      }
      body = body.trim();
      if (body.startsWith("-")) {
        neg = true;
        body = body.slice(1);
      } else if (negFront && body.startsWith(negFront)) {
        neg = true;
        body = body.slice(negFront.length);
      }
      if (negBack && body.endsWith(negBack)) {
        neg = true;
        body = body.slice(0, body.length - negBack.length);
      }
      if (nonNum(tPre) && body.startsWith(tPre)) {
        body = body.slice(tPre.length).trim();
      }
    } else if (matched) {
      body = body.trim();
      if (!neg && body.startsWith("-")) {
        neg = true;
        body = body.slice(1).trim();
      }
    }

    return parseBody(body, neg, Boolean(raw), fitOverflow);
  }

  // ---- Interactive editing helpers ----

  const reject = (prevText, sel) => ({
    changed: false,
    accepted: false,
    value: prevText,
    caret: sel
  });

  function accept(prevText, caretFn, allowEmpty = true) {
    const v = render(state, allowEmpty, committed),
      pos = caretFn(v);
    if (allowEmpty && v.empty && v.text !== "") showEmpty = true;
    return {
      changed: v.text !== prevText,
      accepted: true,
      value: v.text,
      caret: { begin: pos, end: pos }
    };
  }

  function clearToEmpty(prevText, allowEmpty) {
    commitState(dec());
    return accept(prevText, (v) => v.wholeEnd, allowEmpty);
  }

  function runBeforeMask(value, isMasked) {
    if (typeof opts.onBeforeMask === "function" && typeof value !== "number") {
      const pre = opts.onBeforeMask.call(inputmask, value, opts, isMasked);
      if (pre != null) return pre;
    }
    return value;
  }

  function parseValue(value, isMasked) {
    const input = runBeforeMask(value, isMasked);
    // JavaScript writes 0.0000005 as "5e-7", so a number reaches the field as
    // that text when jQuery, a framework or an attribute sets the value.
    if (
      /\de[+-]?\d+$/i.test(input) &&
      !((effPrefix || suffix) && matchWrapper(String(input), false).matched)
    ) {
      const p = parseDecimal(
        radixPoint ? String(input).replace(radixPoint, ".") : input
      );
      // Keep as many decimals as the same number written out: 0.00, not 0.
      if (p) return fromDecimal(constrain(p).d, p.frac?.length);
    }
    return parseExternal(input, isMasked);
  }

  function stateToDecimal(st) {
    if (!hasDigits(st)) {
      return st.frac !== null && placeholder === "0" ? ZERO : null;
    }
    return normalizeDecimal(st.neg, st.int, st.frac);
  }

  function maxLengthExceeded(candidate, nextCommitted = false) {
    return (
      candidate.int.length > maxIntDigits ||
      (inputmask.maxLength !== undefined &&
        render(candidate, true, nextCommitted).text.length >
          inputmask.maxLength)
    );
  }

  function applyEnforceNeg(st) {
    return enforceNegative && !st.neg && !isZeroDecimal(st)
      ? dec(true, st.int, st.frac)
      : st;
  }

  function checkBounds(candidate, isRadix = false, inFrac = false) {
    if (!min && !max) return { ok: true, state: candidate };
    const d = stateToDecimal(candidate);
    if (!d) return { ok: true, state: candidate };
    if (min && compareDecimal(d, min) < 0) {
      const radixTooSmall =
        isRadix &&
        minPositive &&
        compareDecimal(dec(false, d.int), dec(false, min.int)) < 0;
      if (
        d.neg ||
        radixTooSmall ||
        (inFrac && decimalString(d).length > decimalString(min).length)
      ) {
        return d.neg && opts.setMinMaxOnOverflow
          ? { ok: true, clamped: true, state: fromDecimal(min) }
          : { ok: false };
      }
    }
    if (maxNonNeg && compareDecimal(d, max) > 0) {
      return opts.setMinMaxOnOverflow
        ? { ok: true, clamped: true, state: fromDecimal(max) }
        : { ok: false };
    }
    return { ok: true, state: candidate };
  }

  function joinedExceedsBound(st) {
    const d = stateToDecimal(st);
    return Boolean(
      d &&
      ((maxNonNeg && compareDecimal(d, max) > 0) ||
        (min && d.neg && compareDecimal(d, min) < 0))
    );
  }

  function analyzeSel(sel, v) {
    const begin = Math.min(sel.begin, sel.end),
      end = Math.max(sel.begin, sel.end);
    return {
      begin,
      end,
      collapsed: begin === end,
      bIdx: v.index(begin),
      eIdx: v.index(end),
      negFront: v.negFrontLen > 0 && begin < v.negFrontLen && end > 0,
      negBack:
        v.negBackLen > 0 &&
        end > v.text.length - v.negBackLen &&
        begin < v.text.length
    };
  }

  function erase(
    st,
    v,
    bIdx,
    eIdx,
    stripNeg,
    stripLead = true,
    keepRadix = false
  ) {
    const intLen = v.intLen,
      neg = st.neg && (enforceNegative || !stripNeg);
    let nextInt = v.placeholderInt
        ? ""
        : st.int.slice(0, bIdx) + st.int.slice(eIdx),
      nextFrac = st.frac;
    const coversRadix = v.hasPoint && bIdx <= intLen && eIdx > intLen;
    if (v.hasPoint && eIdx > intLen && nextFrac !== null) {
      nextFrac =
        nextFrac.slice(0, Math.max(0, bIdx - intLen - 1)) +
        nextFrac.slice(eIdx - intLen - 1);
    }

    let caretIdx;
    const keepDecimalPoint =
      coversRadix && keepRadix && nextFrac !== null && nextFrac !== "";
    if (coversRadix && minDigits === 0 && !keepDecimalPoint) {
      caretIdx = nextInt.length;
      nextInt += nextFrac || "";
      nextFrac = null;
    } else if (keepDecimalPoint && bIdx === intLen && eIdx > intLen + 1) {
      caretIdx = (nextInt.length || (v.placeholderInt ? 1 : 0)) + 1;
    } else {
      caretIdx = bIdx <= intLen ? Math.min(bIdx, nextInt.length) : bIdx;
    }

    if (stripLead && bIdx <= intLen) {
      [nextInt, caretIdx] = stripLeading(nextInt, caretIdx);
    }
    return { state: dec(neg, nextInt, nextFrac), caretIdx };
  }

  function financeDigits(st, v) {
    const intPart = st.int || (v.placeholderInt ? "0" : "");
    if (!v.hasPoint) return intPart;
    const rawFrac = st.frac || "",
      fracLen = v.charPos.length - v.intLen - 1;
    return (
      intPart + (placeholder !== "" ? rawFrac.padEnd(fracLen, "0") : rawFrac)
    );
  }

  function financeFromDigits(digits, neg) {
    if (!digits) return dec();
    let clean = digits;
    if (stripZeros) {
      [clean] = stripLeading(clean, 0);
      if (clean === "0" && neg) return dec();
    }
    if (maxDigits === 0) return dec(neg, clean, null);
    if (clean.length <= maxDigits) {
      return dec(
        neg,
        maskSpec && placeholder === "" ? "0" : "",
        clean.padStart(maxDigits, "0")
      );
    }
    const pt = clean.length - maxDigits;
    return dec(neg, clean.slice(0, pt), clean.slice(pt));
  }

  function financeEdit(ch, first, last, neg, digits, prevText, sel) {
    const atEnd = last >= digits.length,
      updated = digits.slice(0, first) + ch + digits.slice(last);
    if (ch === "" && !/[1-9]/.test(toAsciiDigits(updated))) {
      return clearToEmpty(prevText, neg ? false : showEmpty);
    }
    const candidate = applyEnforceNeg(financeFromDigits(updated, neg));
    if (ch !== "" && maxLengthExceeded(candidate)) return reject(prevText, sel);
    const bound =
      ch !== "" ? checkBounds(candidate) : { ok: true, state: candidate };
    if (!bound.ok) return reject(prevText, sel);
    editState(bound.state);
    return accept(prevText, (nv) => {
      if (atEnd || bound.clamped) return nv.end;
      const newLen = financeIndex(nv, nv.charPos.length),
        target = first + ch.length + newLen - updated.length;
      return nv.offset(target + Number(nv.hasPoint && target > nv.intLen));
    });
  }

  function handleSignRemoval(v, sel, coversFront, coversBack) {
    const prevText = v.text;
    if (negFront && negBack && !(coversFront && coversBack)) {
      return clearToEmpty(prevText, false);
    }
    if (enforceNegative) return reject(prevText, sel);
    if (!hasDigits(state)) return clearToEmpty(prevText, false);
    const candidate = dec(false, state.int, state.frac),
      d = stateToDecimal(candidate);
    editState(
      opts.setMinMaxOnOverflow && max && d && compareDecimal(d, max) > 0
        ? fromDecimal(max)
        : candidate
    );
    return accept(prevText, (nv) => nv.start);
  }

  function toggleSign(sel, v, prevText) {
    if (!allowMinus) return reject(prevText, sel);
    const d = stateToDecimal(state),
      logicalIdx = v.index(sel.begin);
    if (state.neg) {
      if (enforceNegative) return reject(prevText, sel);
      if (d && max && compareDecimal(absDecimal(d), max) > 0) {
        if (!opts.setMinMaxOnOverflow) return reject(prevText, sel);
        commitState(fromDecimal(max), jitSuffix);
        return accept(prevText, (nv) => nv.wholeEnd);
      }
      editState(dec(false, state.int, state.frac));
      return accept(prevText, (nv) => nv.offset(logicalIdx));
    }
    if (!opts.setMinMaxOnOverflow && minNonNeg) {
      return reject(prevText, sel);
    }
    if (d && min && compareDecimal(negateDecimal(d), min) < 0) {
      if (!opts.setMinMaxOnOverflow) return reject(prevText, sel);
      commitState(fromDecimal(min), jitSuffix);
      return accept(prevText, (nv) => nv.wholeEnd);
    }
    const candidate = dec(true, state.int, state.frac);
    if (maxLengthExceeded(candidate)) return reject(prevText, sel);
    editState(candidate);
    return accept(prevText, (nv) =>
      !hasDigits(state) && financeMode ? nv.end : nv.offset(logicalIdx)
    );
  }

  // Typing over a selection replaces it. When no digit is left, a new number
  // starts: its sign is the typed one, not the opposite of the old one.
  function replaceWithSign(sel, v, prevText) {
    const { bIdx, eIdx, end, negFront, negBack } = analyzeSel(sel, v);
    if (bIdx === eIdx && (negFront || negBack)) {
      return accept(prevText, () => end);
    }
    const snap = snapshot(),
      erased = isEmptyState(state)
        ? { accepted: true, caret: sel }
        : deleteRange("backspace", sel);
    if (erased.accepted) {
      if (!hasDigits(state)) commitState(dec());
      const res = toggleSign(erased.caret, render(state, true), prevText);
      if (res.accepted) return res;
    }
    restore(snap);
    return reject(prevText, sel);
  }

  // ---- Interactive inputChar & deleteRange ----

  function evalChar(ch, sel, v, prevText) {
    const isSign = ch === "-" || (negFront && ch === negFront);
    // In overwrite mode the caret is shown as one selected character. A digit
    // replaces it, a sign or a decimal point must not.
    if (
      (isSign || ch === radixPoint) &&
      !opts.insertMode &&
      opts.insertModeVisual &&
      sel.end - sel.begin === 1
    ) {
      const result = evalChar(ch, { ...sel, end: sel.begin }, v, prevText);
      return result.accepted ? result : reject(prevText, sel);
    }
    if (isSign) {
      return sel.begin === sel.end
        ? toggleSign(sel, v, prevText)
        : replaceWithSign(sel, v, prevText);
    }
    if (groupSep && ch === groupSep) {
      return { changed: false, accepted: true, value: prevText, caret: sel };
    }
    if (
      isJit &&
      isEmptyState(state) &&
      suffix &&
      ch === suffix.charAt(0) &&
      !isDigit(ch) &&
      ch !== radixPoint
    ) {
      editState(dec(false, "0", null), true);
      return accept(prevText, (nv) => nv.wholeEnd);
    }

    const info = analyzeSel(sel, v);
    if (financeMode) {
      if (ch === radixPoint || !isDigit(ch)) return reject(prevText, sel);
      const empty = isEmptyState(state) || (stripZeros && isZeroDecimal(state)),
        digits = empty ? "" : financeDigits(state, v),
        first = empty ? 0 : financeIndex(v, info.bIdx),
        last = empty ? 0 : financeIndex(v, info.eIdx),
        neg = state.neg && (info.collapsed || !(info.negFront || info.negBack));
      return financeEdit(ch, first, last, neg, digits, prevText, sel);
    }

    const isRadix = Boolean(radixPoint && ch === radixPoint);
    if (isRadix ? !hasDecimal : !isDigit(ch)) return reject(prevText, sel);

    let baseState = state,
      idx = info.bIdx;
    if (!info.collapsed) {
      ({ state: baseState, caretIdx: idx } = erase(
        state,
        v,
        info.bIdx,
        info.eIdx,
        info.negFront || info.negBack,
        isRadix,
        !isRadix
      ));
    }

    let nextInt = baseState.int,
      nextFrac = baseState.frac;
    if (isRadix) {
      if (
        info.collapsed &&
        (nextFrac !== null || (isEmptyState(state) && !minPositive)) &&
        v.hasPoint
      ) {
        return accept(prevText, (nv) => nv.offset(nv.intLen + 1));
      }
      if (
        nextFrac === null &&
        idx < nextInt.length &&
        !(
          info.collapsed &&
          (v.hasPoint || (stripZeros && isZeroDecimal(baseState)))
        )
      ) {
        nextFrac = nextInt.slice(idx, idx + maxDigits);
        nextInt = nextInt.slice(0, idx) || (placeholder === "0" ? "0" : "");
      } else {
        if (placeholder === "0" && !hasDigits(baseState)) nextInt = "0";
        nextFrac = nextFrac ?? "";
      }
      const bound = checkBounds(dec(baseState.neg, nextInt, nextFrac), true);
      if (!bound.ok || maxLengthExceeded(bound.state)) {
        return reject(prevText, sel);
      }
      editState(bound.state, isJit);
      return accept(prevText, (nv) => nv.offset(nv.intLen + 1));
    }

    let nextIdx;
    const intBoundary = info.collapsed
        ? v.intLen
        : nextInt.length || (v.placeholderInt ? 1 : 0),
      inFrac = hasDecimal && idx > intBoundary;

    if (inFrac) {
      const place = idx - intBoundary - 1;
      if (place >= maxDigits) return reject(prevText, sel);
      const cur = nextFrac || "",
        padded = place > cur.length ? cur.padEnd(place, "0") : cur,
        overwrite = !opts.insertMode || padded.length >= maxDigits;
      nextFrac = (
        padded.slice(0, place) +
        ch +
        padded.slice(place + Number(overwrite))
      ).slice(0, maxDigits);
      nextIdx = (nextInt.length || (placeholder ? 1 : 0)) + 1 + place + 1;
    } else {
      const iPos = Math.min(idx, nextInt.length),
        replaceZero =
          info.collapsed &&
          stripZeros &&
          iPos === 0 &&
          nextInt === "0" &&
          isZeroDecimal(baseState),
        overwrite =
          replaceZero ||
          (!opts.insertMode && info.collapsed && iPos < nextInt.length);
      [nextInt, nextIdx] = stripLeading(
        nextInt.slice(0, iPos) + ch + nextInt.slice(iPos + Number(overwrite)),
        iPos + 1
      );
    }

    const candidate = applyEnforceNeg(dec(baseState.neg, nextInt, nextFrac));
    if (maxLengthExceeded(candidate)) return reject(prevText, sel);
    const bound = checkBounds(candidate, false, inFrac);
    if (!bound.ok) return reject(prevText, sel);
    editState(bound.state);
    return accept(prevText, (nv) =>
      bound.clamped ? nv.wholeEnd : nv.offset(nextIdx)
    );
  }

  function inputChar(rawChar, sel) {
    if (!rawChar) return reject(render().text, sel);
    let ch = substitutes[rawChar] || rawChar;
    const v = render(state, true),
      prevText = render().text;

    if (typeof opts.preValidation === "function") {
      const pre = opts.preValidation.call(
        inputmask,
        prevText.split(""),
        sel.begin,
        ch,
        sel.begin !== sel.end,
        opts,
        inputmask.maskset,
        sel,
        false
      );
      if (pre === false) return reject(prevText, sel);
      if (pre && typeof pre === "object" && pre.c !== undefined) ch = pre.c;
    }

    const snap = typeof opts.postValidation === "function" ? snapshot() : null,
      res = evalChar(ch, sel, v, prevText);

    if (res.accepted && snap) {
      const pos = res.caret?.begin ?? 0,
        post = opts.postValidation.call(
          inputmask,
          res.value.split(""),
          sel,
          ch,
          { pos, caret: pos },
          opts,
          inputmask.maskset,
          false,
          false
        );
      if (post === false) {
        restore(snap);
        return reject(prevText, sel);
      }
      if (post && typeof post === "object") {
        const outVal = post.refreshFromBuffer
            ? setValue((post.buffer || res.value.split("")).join(""), true)
            : res.value,
          outCaret =
            post.caret === undefined
              ? res.caret
              : typeof post.caret === "object"
                ? post.caret
                : { begin: post.caret, end: post.caret };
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

  function deleteRange(direction, sel) {
    const v = render(state, true),
      prevText = render().text,
      info = analyzeSel(sel, v),
      backward = direction === "backspace",
      // Backspace steps back over a fixed decimal point, even in an empty field.
      stepOverPoint =
        backward &&
        info.collapsed &&
        v.hasPoint &&
        info.bIdx === v.intLen + 1 &&
        minDigits > 0
          ? {
              changed: false,
              accepted: true,
              value: prevText,
              caret: { begin: v.wholeEnd, end: v.wholeEnd }
            }
          : null;
    if (isEmptyState(state) || (direction === "cut" && info.collapsed)) {
      return stepOverPoint ?? reject(prevText, sel);
    }

    if (
      state.neg &&
      !info.collapsed &&
      (info.negFront || info.negBack) &&
      info.bIdx === info.eIdx
    ) {
      return handleSignRemoval(v, sel, info.negFront, info.negBack);
    }

    // Finance mode: selection edits & collapsed Backspace/Delete with non-zero integer.
    if (financeMode) {
      if (info.collapsed && state.neg && v.negFrontLen > 0) {
        if (
          backward ? info.begin === v.negFrontLen : info.begin < v.negFrontLen
        ) {
          return handleSignRemoval(v, sel, true, false);
        }
      }
      if (!info.collapsed) {
        const first = financeIndex(v, info.bIdx),
          last = financeIndex(v, info.eIdx);
        return financeEdit(
          "",
          first,
          last,
          state.neg && !(info.negFront || info.negBack),
          financeDigits(state, v),
          prevText,
          sel
        );
      }
      if (
        state.int !== "" &&
        /[1-9]/.test(toAsciiDigits(state.int)) &&
        (!backward || info.begin >= v.start)
      ) {
        const digits = financeDigits(state, v),
          idx = financeIndex(v, info.bIdx),
          first = backward ? idx - 1 : idx;
        return first >= 0 && first < digits.length
          ? financeEdit("", first, first + 1, state.neg, digits, prevText, sel)
          : reject(prevText, sel);
      }
    }

    // Normalize collapsed Backspace / forward Delete into a 1-slot range [b, e].
    const stripNeg = info.negFront || info.negBack;
    let b = info.bIdx,
      e = info.eIdx,
      stayBeforeRadix = false;

    if (info.collapsed) {
      const pos = info.begin;
      if (backward) {
        if (state.neg && v.negFrontLen > 0 && pos > 0 && pos <= v.start) {
          return handleSignRemoval(v, sel, true, false);
        }
        if (state.neg && v.negBackLen > 0 && pos === v.text.length) {
          return handleSignRemoval(v, sel, false, true);
        }
        if (stepOverPoint) return stepOverPoint;
        if (b === 0 || (b <= v.intLen && v.placeholderInt)) {
          return state.neg && v.negFrontLen > 0
            ? handleSignRemoval(v, sel, true, false)
            : reject(prevText, sel);
        }
        b--;
      } else {
        if (state.neg && v.negFrontLen > 0 && pos < v.negFrontLen) {
          return handleSignRemoval(v, sel, true, false);
        }
        if (b < v.intLen && v.placeholderInt) b = v.intLen;
        if (v.hasPoint && b === v.intLen && minDigits > 0) {
          // Delete across fixed radix drops frac[0] and keeps caret left of radix (#1351).
          b = v.intLen + 1;
          stayBeforeRadix = true;
        } else {
          if (b >= v.charPos.length) return reject(prevText, sel);
          if (
            !fixedDigits &&
            v.hasPoint &&
            b > v.intLen &&
            b - v.intLen - 1 >= (state.frac?.length || 0)
          ) {
            return reject(prevText, sel);
          }
        }
        e = b + 1;
      }
    }

    let erased = erase(state, v, b, e, stripNeg);
    let next = erased.state;
    const joinedRadix =
        v.hasPoint && b <= v.intLen && e > v.intLen && minDigits === 0,
      joinInvalid = (st) =>
        (st.int.length > maxIntDigits && st.int.length > state.int.length) ||
        (joinedRadix && joinedExceedsBound(st));
    if (joinInvalid(next)) {
      if (info.collapsed || !joinedRadix) return reject(prevText, sel);
      erased = erase(state, v, b, e, stripNeg, true, true);
      next = erased.state;
      if (joinInvalid(next)) return reject(prevText, sel);
    }
    if (
      (next.neg && !hasDigits(next)) ||
      // The zeros of .02 were not typed, they go with the last digit.
      (financeMode &&
        (next.neg ||
          (placeholder === "" && !state.int && e >= v.charPos.length)) &&
        isZeroDecimal(next))
    ) {
      return clearToEmpty(prevText, false);
    }
    if (
      !next.neg &&
      !hasDigits(next) &&
      (next.frac === null || (fixedDigits && !info.collapsed))
    ) {
      return clearToEmpty(
        prevText,
        showEmpty && (!fixedDigits || placeholder !== "")
      );
    }

    const keepAtWholeEnd =
      stayBeforeRadix ||
      (fixedDigits && next.int === "" && placeholder !== "" && b < v.intLen);
    // Keep forward Delete within a shortening optional fractional run (#2801).
    let targetIdx = erased.caretIdx;
    if (
      info.collapsed &&
      !backward &&
      !fixedDigits &&
      v.hasPoint &&
      b > v.intLen &&
      next.frac &&
      b - v.intLen - 1 >= next.frac.length
    ) {
      targetIdx =
        (next.int.length || (v.placeholderInt ? 1 : 0)) + next.frac.length;
    }

    editState(next);
    return accept(prevText, (nv) =>
      keepAtWholeEnd ? nv.wholeEnd : nv.offset(targetIdx)
    );
  }

  // ---- Arithmetic shortcuts, paste, raw input diff ----

  function applyArithmetic(multiply, operandRaw, sel) {
    const prevText = render(state, true).text,
      cur = stateToDecimal(state),
      operand =
        operandRaw && typeof operandRaw === "object"
          ? operandRaw
          : parseDecimal(operandRaw);
    if (!cur || !operand) return reject(prevText, sel);
    const { d } = constrain(calculateDecimal(cur, operand, multiply), true),
      next = fromDecimal(d);
    if (maxLengthExceeded(next, true)) return reject(prevText, sel);
    commitState(next);
    return accept(prevText, (nv) => nv.end);
  }

  function handleKeyDown(e, sel) {
    if (!e) return undefined;
    const shortcut = e.location !== 3 ? opts.shortcuts?.[e.key] : undefined;
    if (shortcut !== undefined && String(shortcut).length > 1) {
      return applyArithmetic(true, shortcut, sel);
    }
    if (e.ctrlKey && (e.key === keys.ArrowUp || e.key === keys.ArrowDown)) {
      const step = parseDecimal(opts.step ?? 1);
      return step
        ? applyArithmetic(
            false,
            e.key === keys.ArrowUp ? step : negateDecimal(step),
            sel
          )
        : undefined;
    }
    return undefined;
  }

  function paste(pastedText, sel, inputType) {
    const v = render(state, true),
      prevText = render().text;
    if (pastedText == null) return reject(prevText, sel);
    const text = String(pastedText),
      hasText = text.trim() !== "",
      info = analyzeSel(sel, v),
      empty = isEmptyState(state),
      collapsedZero =
        !empty && info.collapsed && stripZeros && isZeroDecimal(state);
    if (
      empty ||
      (collapsedZero && !state.neg && info.bIdx <= v.intLen && hasText) ||
      (!info.collapsed &&
        info.begin <= v.start &&
        info.end >= v.end &&
        (!state.neg || info.negFront || info.negBack))
    ) {
      const input = runBeforeMask(text, true),
        parsed = parseExternal(input, undefined, true);
      if (!empty && hasText && !hasDigits(parsed)) {
        return reject(prevText, sel);
      }
      commitState(parsed);
      const keepBeforeRadix =
        (inputType === "insertCompositionText" || inputType === "insertText") &&
        !financeMode &&
        hasDecimal &&
        /^\s*-?\p{Nd}+\s*$/u.test(input);
      return accept(prevText, (nv) => (keepBeforeRadix ? nv.wholeEnd : nv.end));
    }

    if (text === "") {
      return !info.collapsed
        ? deleteRange("backspace", sel)
        : reject(prevText, sel);
    }

    let plain = "";
    for (let i = 0; i < v.charPos.length; i++) {
      plain += v.text.charAt(v.charPos[i]);
    }
    const eIdx =
      collapsedZero && info.bIdx === 0 && v.intLen > 0 ? v.intLen : info.eIdx;
    let neg = state.neg && !(info.negFront || info.negBack),
      body = (plain.slice(0, info.bIdx) + text + plain.slice(eIdx)).trim();
    if (!neg && body.startsWith("-")) {
      neg = true;
      body = body.slice(1).trim();
    }
    const parsed = body || neg ? parseBody(body, neg) : dec();
    if (!hasDigits(parsed)) return reject(prevText, sel);

    let next = parsed;
    if (parsed.int.length > maxIntDigits) {
      if (financeMode) {
        let digits = "";
        for (let i = 0; i < text.length; i++) {
          const ch = text.charAt(i);
          if (isDigit(ch)) digits += ch;
        }
        if (!digits) return reject(prevText, sel);
        const cur = financeDigits(state, v),
          first = financeIndex(v, info.bIdx),
          last = financeIndex(v, info.eIdx);
        let lead = 0;
        if (stripZeros) {
          while (lead < cur.length && toAsciiDigits(cur.charAt(lead)) === "0") {
            lead++;
          }
        }
        const used = Math.max(0, cur.length - Math.min(lead, first)),
          room = maxIntDigits + maxDigits - used + (last - first);
        if (room <= 0) return reject(prevText, sel);
        next = clampFinance(
          cur.slice(0, first) + digits.slice(0, room) + cur.slice(last),
          parsed.neg
        );
      } else {
        const selInt = Math.max(
            0,
            Math.min(info.eIdx, v.intLen) - Math.min(info.bIdx, v.intLen)
          ),
          intRoom = maxIntDigits - state.int.length + selInt;
        if (intRoom <= 0) return reject(prevText, sel);
        next = dec(parsed.neg, parsed.int.slice(0, maxIntDigits), parsed.frac);
      }
    }

    if (maxLengthExceeded(next, true)) return reject(prevText, sel);
    commitState(next);
    return accept(prevText, (nv) => nv.end);
  }

  function applyRawInput(diff, inputType) {
    const { begin, end, inserted } = diff;
    if (diff.action === "replace") {
      const oldVal = render().text;
      commitState(parseExternal(inserted));
      return accept(oldVal, (nv) => nv.end);
    }

    const sel = { begin, end };
    if (diff.action === "delete") {
      return end - begin === 1 && inputType === "deleteContentForward"
        ? deleteRange("delete", { begin, end: begin })
        : deleteRange("backspace", sel);
    }
    if (inserted.length === 1) {
      return handleKeyDown({ key: inserted }, sel) || inputChar(inserted, sel);
    }
    return paste(inserted, sel, inputType);
  }

  // ---- Focus, blur, caret, unmask, API ----

  function getClickCaret(sel, tabbed) {
    if (tabbed) sel = { begin: sel.end, end: sel.end };
    if (sel.begin !== sel.end) return undefined;
    const v = render(state, true);
    if (clickMode === "none") return undefined;
    if (clickMode === "select") return { begin: 0, end: v.text.length };
    if (clickMode === "ignore") return { begin: v.end, end: v.end };
    if (clickMode === "radixFocus") {
      if (inputmask.clicked > 1 && isEmptyState(state)) return undefined;
      if (
        isEmptyState(state) ||
        (hasDecimal &&
          placeholder !== "" &&
          (state.int === "" || state.int === placeholder) &&
          sel.begin <= v.wholeEnd)
      ) {
        return { begin: v.wholeEnd, end: v.wholeEnd };
      }
    }
    const p = Math.max(0, Math.min(sel.begin, v.end));
    return { begin: p, end: p };
  }

  function onBlur() {
    showEmpty = opts.clearMaskOnLostFocus === false;
    if (isEmptyState(state)) return { value: render().text, incomplete: false };
    let next = state;
    if (!hasDigits(next)) {
      if (next.frac !== null && placeholder === "0") {
        next = dec(next.neg, "0", next.frac);
      } else {
        commitState(dec());
        return { value: render().text, incomplete: false };
      }
    }

    const bound = exceededBound(stateToDecimal(next));
    if (bound) next = fromDecimal(bound);
    // ".23" becomes "0.23", the text the same value gets when it is assigned.
    if (!next.int) next = dec(next.neg, "0", next.frac);
    if (next.neg && isZeroDecimal(next)) {
      next = dec(false, next.int, next.frac);
    }
    next = applyEnforceNeg(next);

    const padLen = hasDecimal
      ? isFinite(maxDigits) && opts.enforceDigitsOnBlur
        ? maxDigits
        : minDigits
      : 0;
    if (padLen > 0) {
      next = dec(next.neg, next.int, (next.frac || "").padEnd(padLen, "0"));
    } else if (next.frac === "" && !rangeDigits) {
      next = dec(next.neg, next.int, null);
    }

    commitState(next);
    const complete = isComplete();
    if (!complete && opts.clearIncomplete) commitState(dec());
    return { value: render().text, incomplete: !complete };
  }

  function getUnmaskedValue() {
    if (isEmptyState(state)) {
      if (opts.nullable !== false) return "";
      if (opts.unmaskAsNumber) return 0;
      const rawInt = placeholder !== "" ? "0" : "",
        hasPt = hasDecimal && (minDigits > 0 || rangeDigits),
        result = rawInt + (hasPt ? radixPoint + "0".repeat(minDigits) : "");
      return hasCustomOnUnMask
        ? opts.onUnMask.call(inputmask, render().text, result, opts)
        : result;
    }
    const showFixed =
      fixedDigits && (!isJit || state.frac !== null || committed);
    let rawInt = state.int,
      rawFrac = state.frac || "";
    if (showFixed) rawFrac = rawFrac.padEnd(maxDigits, "0");
    else if (minDigits > 0 && placeholder !== "" && !isJit) {
      rawFrac = rawFrac.padEnd(minDigits, "0");
    }

    if (!rawInt && !rawFrac && state.frac === null && !showFixed) {
      return opts.unmaskAsNumber ? NaN : negFront + negBack;
    }
    if (!rawInt && placeholder !== "" && (state.frac !== null || showFixed)) {
      rawInt = "0";
    }

    let result;
    if (opts.unmaskAsNumber) {
      const d = stateToDecimal(state);
      result = d ? Number(decimalString(d)) : NaN;
    } else {
      result =
        (state.neg ? negFront : "") +
        rawInt +
        (rawFrac || state.frac !== null || showFixed ? radixPoint : "") +
        rawFrac +
        (state.neg ? negBack : "");
    }

    return hasCustomOnUnMask
      ? opts.onUnMask.call(inputmask, render().text, result, opts)
      : result;
  }

  function isComplete() {
    return typeof opts.isComplete === "function"
      ? opts.isComplete(render().text.split(""), opts)
      : hasDigits(state) && state.int.length <= maxIntDigits;
  }

  function setValue(value, isMasked) {
    if (value == null || String(value).trim() === "") {
      commitState(dec());
      showEmpty = opts.clearMaskOnLostFocus === false;
      return render().text;
    }
    if (
      isMasked === undefined &&
      !opts.autoUnmask &&
      !isEmptyState(state) &&
      typeof value === "string" &&
      value === render().text
    ) {
      return value;
    }
    commitState(parseValue(value, isMasked));
    return render().text;
  }

  function applyBeforeWrite(event, value, caretPos) {
    if (typeof opts.onBeforeWrite !== "function") {
      return { value, caret: caretPos };
    }
    const buf = String(value ?? "").split(""),
      res = opts.onBeforeWrite.call(inputmask, event, buf, caretPos, opts);
    let outVal = buf.join(""),
      outCaret = caretPos;
    if (res) {
      if (res.refreshFromBuffer) {
        outVal = setValue((res.buffer || buf).join(""), true);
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

  function snapshot() {
    return { state, showEmpty, committed, jitSuffix };
  }

  function restore(snap) {
    if (snap) ({ state, showEmpty, committed, jitSuffix } = snap);
  }

  return {
    getDisplayValue: () => render().text,
    getEmptyMask: () => emptyMask,
    getValidPositions() {
      const v = render(),
        positions = [];
      if (!v.empty) {
        for (let i = 0; i < v.charPos.length; i++) {
          const p = v.charPos[i];
          positions[p] = {
            input: v.text.charAt(p),
            match: { static: false }
          };
        }
      }
      return positions;
    },
    hasValue: () => !isEmptyState(state),
    getUnmaskedValue,
    isComplete,
    snapshot,
    restore,
    getInitialCaret() {
      const v = render(state, true);
      return isEmptyState(state) && financeMode ? v.end : v.wholeEnd;
    },
    getClickCaret,
    getEndCaret: () => render(state, true).end,
    setValue,
    format(value) {
      let next = parseValue(value, false);
      if (next.frac === "" && !fixedDigits && !rangeDigits) {
        next = dec(next.neg, next.int, null);
      }
      commitState(next);
      return render(state, true, committed).text;
    },
    isValid: (value) =>
      value === undefined
        ? isComplete()
        : validateFormatted(runBeforeMask(value, true)),
    unmask(value) {
      commitState(parseValue(value, true), jitSuffix);
      if (typeof opts.onBeforeWrite === "function") {
        applyBeforeWrite(undefined, render().text, 0);
      }
      return getUnmaskedValue();
    },
    applyBeforeWrite,
    inputChar,
    deleteRange,
    paste,
    applyRawInput,
    handleKeyDown,
    onFocus() {
      showEmpty =
        opts.showMaskOnFocus !== false || opts.clearMaskOnLostFocus === false;
      const v = render();
      return {
        value: v.text,
        caret: isEmptyState(state) && financeMode ? v.end : v.wholeEnd
      };
    },
    onBlur
  };
}
