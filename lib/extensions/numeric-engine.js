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

// Resolved dynamically so runtime Inputmask.extendDefinitions({ 9: ... }) works.
function isDigitChar(ch, definitions) {
  return Boolean(ch) && new RegExp(definitions["9"].validator, "u").test(ch);
}

function parseGroupSizes(opts) {
  if (Array.isArray(opts.groupSizes) && opts.groupSizes.length > 0) {
    return opts.groupSizes;
  }
  if (
    typeof opts._mask === "function" &&
    /99\)\{[^}]*\}\([^)]*999\)/.test(String(opts._mask(opts)))
  ) {
    return [3, 2];
  }
  return typeof opts.groupSize === "number" && opts.groupSize > 0
    ? [opts.groupSize]
    : [3];
}

function groupInteger(intStr, sep, groupSizes) {
  const len = intStr.length;
  if (!sep || len === 0) {
    const pos = [];
    for (let i = 0; i < len; i++) pos.push(i);
    return { text: intStr, pos };
  }
  const breaks = new Set();
  let rem = len,
    idx = 0;
  while (rem > 0) {
    rem -= groupSizes[Math.min(idx++, groupSizes.length - 1)];
    if (rem > 0) breaks.add(rem);
  }
  let text = "";
  const pos = [];
  for (let i = 0; i < len; i++) {
    if (breaks.has(i)) text += sep;
    pos.push(text.length);
    text += intStr.charAt(i);
  }
  return { text, pos };
}

function isEmptyState(st) {
  return !st.neg && !st.int && st.frac === null;
}

/**
 * Create a NumericEngine bound to an Inputmask instance.
 */
export function createNumericEngine(inputmask, deps) {
  const opts = inputmask.opts,
    userOptions = inputmask.userOptions,
    { defaults, definitions, keys } = deps;

  const financeMode =
      userOptions?.numericInput === true || opts.__financeInput === true,
    radixPoint = opts.radixPoint ?? ".";
  let groupSep = opts.groupSeparator ?? "";
  if (
    groupSep === radixPoint &&
    opts.digits !== undefined &&
    opts.digits !== 0 &&
    opts.digits !== "0"
  ) {
    groupSep = radixPoint === "." ? "," : radixPoint === "," ? "." : "";
  }

  let placeholder =
    opts.placeholder !== undefined ? String(opts.placeholder) : "0";
  if (placeholder.length > 1) placeholder = placeholder.charAt(0);

  let minDigits = 0,
    maxDigits = 0,
    digitsOptional = opts.digitsOptional !== false,
    rangeDigits = false;

  if (financeMode) {
    digitsOptional = false;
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
      digitsOptional = minDigits === 0;
      rangeDigits = true;
    } else if (raw === "*" || isNaN(raw)) {
      maxDigits = Infinity;
    } else {
      maxDigits = Math.max(0, parseInt(raw, 10));
      minDigits = digitsOptional ? 0 : maxDigits;
    }
  } else {
    digitsOptional = true;
  }

  const hasDecimal = radixPoint !== "" && maxDigits > 0;
  if (!hasDecimal) {
    minDigits = maxDigits = 0;
    rangeDigits = false;
  }
  const fixedDigits =
    hasDecimal &&
    !digitsOptional &&
    isFinite(maxDigits) &&
    minDigits === maxDigits;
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
    groupSizes = parseGroupSizes(opts),
    prefix = unescapeAffix(opts.prefix || ""),
    suffix = unescapeAffix(opts.suffix || ""),
    isJit = opts.jitMasking !== false && opts.jitMasking !== undefined,
    jitNum = typeof opts.jitMasking === "number" ? opts.jitMasking : 0,
    effPrefix = isJit && groupSep ? "" : prefix,
    negFront = opts.negationSymbol?.front ?? "-",
    negBack = opts.negationSymbol?.back ?? "",
    enforceNegative = Boolean(opts.enforceNegative),
    hasCustomOnBeforePaste =
      typeof opts.onBeforePaste === "function" &&
      opts.onBeforePaste !== defaults.onBeforePaste,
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
  const hasNegBound = Boolean(min?.neg || max?.neg),
    allowMinus = opts.allowMinus !== false || enforceNegative || hasNegBound;

  const substitutes = { ...(opts.substitutes || {}) };
  if (radixPoint !== "" && opts.substituteRadixPoint !== false) {
    const other = radixPoint === "." ? "," : ".";
    if (substitutes[other] === undefined) substitutes[other] = radixPoint;
  }

  let state = dec(),
    showEmpty = opts.clearMaskOnLostFocus === false,
    committed = false,
    jitSuffix = false;

  const isDigit = (ch) => isDigitChar(ch, definitions);

  function stripLeading(intStr, caretIdx) {
    if (opts.stripLeadingZeroes === false || intStr.length <= 1) {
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

  function isValidGrouping(intText) {
    if (!groupSep || !intText.includes(groupSep)) return true;
    const digits = intText.split(groupSep).join("");
    if (!digits) return false;
    for (let i = 0; i < digits.length; i++) {
      if (!isDigit(digits.charAt(i))) return false;
    }
    return groupInteger(digits, groupSep, groupSizes).text === intText;
  }

  // ---- Pure projection + single logical-character offset table ----

  function render(st = state, allowEmpty = showEmpty, isCommitted = committed) {
    const empty = isEmptyState(st);
    if (
      empty &&
      (!allowEmpty ||
        (isJit && typeof opts.jitMasking !== "number") ||
        (placeholder === "" && !prefix && !suffix && !rangeDigits))
    ) {
      return {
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
    }

    const showFixed =
        fixedDigits &&
        (!empty ? !isJit || st.frac !== null || isCommitted : true),
      hasPoint =
        hasDecimal &&
        (empty
          ? (fixedDigits || rangeDigits) && (placeholder !== "" || rangeDigits)
          : showFixed ||
            st.frac !== null ||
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
      negFrontLen = !empty && st.neg ? negFront.length : 0,
      negBackLen = !empty && st.neg ? negBack.length : 0,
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
          showFixed ||
          isCommitted ||
          jitSuffix ||
          (st.neg && (fixedDigits || effPrefix !== ""))),
      start = left.length;

    let text = left,
      charPos;
    if (st.int !== "") {
      const grouped = groupInteger(st.int, groupSep, groupSizes);
      charPos = grouped.pos.map((p) => start + p);
      text += grouped.text;
    } else if (placeholderInt) {
      charPos = [start];
      text += placeholder;
    } else {
      charPos = [];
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
          financeMode && placeholder === ""
            ? ""
            : !empty && isCommitted && placeholder !== ""
              ? "0"
              : placeholder,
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
    text += (showSuffix ? suffix : "") + (!empty && st.neg ? negBack : "");

    return {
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
          charPos[prev] + (hasPoint && prev === intLen ? radixPoint.length : 1)
        );
      }
    };
  }

  // ---- Anchored wrapper matching, strict isValid, and external parsing ----

  function looksLikeRawNumber(str) {
    if (!str) return false;
    let s = str;
    if (
      (negFront || negBack) &&
      s.length >= negFront.length + negBack.length &&
      (!negFront || s.startsWith(negFront)) &&
      (!negBack || s.endsWith(negBack))
    ) {
      s = s.slice(negFront.length, s.length - negBack.length);
    } else if (s.startsWith("-") || s.startsWith("+")) {
      s = s.slice(1);
    }
    if (!s) return false;
    const sep =
      opts.inputType === "number"
        ? "."
        : hasDecimal || groupSep !== radixPoint
          ? radixPoint
          : "";
    let sawRadix = false,
      sawDigit = false;
    for (let i = 0; i < s.length;) {
      if (sep !== "" && s.startsWith(sep, i)) {
        if (sawRadix) return false;
        sawRadix = true;
        i += sep.length;
      } else if (isDigit(s.charAt(i))) {
        sawDigit = true;
        i++;
      } else {
        return false;
      }
    }
    return sawDigit;
  }

  function matchWrapper(str, allowOmittedJitSuffix) {
    const tryEnv = (left, right, neg, hasPrefix, hasSuffix) =>
      str.length >= left.length + right.length &&
      (!left || str.startsWith(left)) &&
      (!right || str.endsWith(right))
        ? {
            matched: true,
            neg,
            body: str.slice(left.length, str.length - right.length),
            hasPrefix,
            hasSuffix
          }
        : null;

    if (negFront || negBack) {
      const m =
        tryEnv(
          negFront + effPrefix,
          suffix + negBack,
          true,
          effPrefix !== "",
          suffix !== ""
        ) ||
        (allowOmittedJitSuffix && isJit && suffix && !negBack
          ? tryEnv(negFront + effPrefix, "", true, effPrefix !== "", false)
          : null);
      if (m) return m;
    }

    if (effPrefix || suffix) {
      const m =
        tryEnv(effPrefix, suffix, false, effPrefix !== "", suffix !== "") ||
        (allowOmittedJitSuffix && isJit && suffix
          ? tryEnv(effPrefix, "", false, effPrefix !== "", false)
          : null);
      if (m) return m;
    }

    return {
      matched: false,
      neg: false,
      body: str,
      hasPrefix: false,
      hasSuffix: false
    };
  }

  function validateFormatted(value) {
    if (value == null) return false;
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
      if (!isValidGrouping(intPart)) return false;
      intDigits = groupSep ? intPart.split(groupSep).join("") : intPart;
      if (!intDigits) return false;
      for (let i = 0; i < intDigits.length; i++) {
        if (!isDigit(intDigits.charAt(i))) return false;
      }
    }

    let fracDigits = "";
    if (fracPart !== null) {
      if (fracPart === "" && !rangeDigits) return false;
      for (let i = 0; i < fracPart.length; i++) {
        const ch = fracPart.charAt(i);
        if (isDigit(ch)) fracDigits += ch;
        else if (placeholder !== "" && ch === placeholder) fracDigits += "0";
        else return false;
      }
      if (
        (isFinite(maxDigits) && fracPart.length > maxDigits) ||
        (minDigits > 0 && !isJit && fracPart.length < minDigits)
      ) {
        return false;
      }
    } else if (hasDecimal && minDigits > 0 && !isJit) {
      return false;
    }

    const d = normalizeDecimal(w.neg, intDigits || "0", fracDigits);
    if (enforceNegative && !isZeroDecimal(d) && !w.neg) return false;
    if (min && compareDecimal(d, min) < 0) return false;
    if (max && compareDecimal(d, max) > 0) return false;
    return true;
  }

  function constrain(d, round, clamp, negToZero) {
    let out = d,
      rounded = false,
      clamped = false;
    if (enforceNegative && !isZeroDecimal(out) && !out.neg) {
      out = negateDecimal(out);
    }
    if (round && isFinite(maxDigits) && (out.frac?.length || 0) > maxDigits) {
      out = roundDecimal(out, maxDigits, opts.roundingFN);
      rounded = true;
    } else if (maxDigits === 0 && out.frac) {
      out = normalizeDecimal(out.neg, out.int, "");
    }

    const clampOnce = () => {
      if (min && compareDecimal(out, min) < 0) {
        out = min;
        clamped = true;
      } else if (max && compareDecimal(out, max) > 0) {
        out = max;
        clamped = true;
      }
    };
    if (clamp) clampOnce();
    if (!clamped && !allowMinus && out.neg) {
      out = negToZero ? ZERO : absDecimal(out);
      if (clamp) clampOnce();
    }
    if (isZeroDecimal(out)) out = ZERO;
    return { d: out, rounded, clamped };
  }

  function fromDecimal(d, padTo = 0) {
    if (!hasDecimal) return dec(d.neg, d.int, null);
    let frac = d.frac || "";
    if (isFinite(maxDigits) && frac.length > maxDigits) {
      frac = frac.slice(0, maxDigits);
    }
    const target = Math.min(Math.max(frac.length, padTo, minDigits), maxDigits);
    if (isFinite(target) && frac.length < target) {
      frac = frac.padEnd(target, "0");
    }
    return dec(d.neg, d.int, frac.length > 0 || minDigits > 0 ? frac : null);
  }

  // The method decides what a string means:
  // - masked === true: display text (unmask, formatted buffer re-entry).
  // - masked === false: value (format, setValue) — plain number literally, else display.
  // - masked === undefined: DOM value / initial / paste — value when autoUnmask or
  //   inputType "number", otherwise display text (requires complete prefix & suffix).
  function parseExternal(rawValue, masked, clamp = true, round = true) {
    if (rawValue == null) return dec();
    if (typeof rawValue === "number") {
      const p = parseDecimal(rawValue);
      if (!p) return dec();
      const { d } = constrain(p, round, clamp, false),
        s = String(rawValue);
      return fromDecimal(
        d,
        s.includes(".") || /[eE]-/.test(s) ? d.frac?.length || 0 : 0
      );
    }

    const str = String(rawValue);
    if (str.trim() === "") return dec();

    if (opts.inputType === "number" && masked !== true) {
      const p = parseDecimal(str);
      if (p) {
        const fracLen = str.includes(".")
          ? str.split(".")[1].replace(/[^0-9]/g, "").length
          : 0;
        return fromDecimal(
          constrain(p, round, clamp, false).d,
          Math.min(fracLen, maxDigits)
        );
      }
    }

    const w = matchWrapper(str, false),
      preferValue =
        masked !== true &&
        (masked === false || opts.autoUnmask || opts.inputType === "number") &&
        looksLikeRawNumber(str),
      unwrap = w.matched && !preferValue;

    let body = unwrap ? w.body : str,
      neg = unwrap ? w.neg : false;

    if (preferValue) {
      if (
        (negFront || negBack) &&
        body.length >= negFront.length + negBack.length &&
        (!negFront || body.startsWith(negFront)) &&
        (!negBack || body.endsWith(negBack))
      ) {
        neg = true;
        body = body.slice(negFront.length, body.length - negBack.length);
      } else if (body.startsWith("-")) {
        neg = true;
        body = body.slice(1);
      } else if (body.startsWith("+")) {
        body = body.slice(1);
      }
    } else if (!unwrap) {
      const tPre = prefix.trim(),
        tSuf = suffix.trim(),
        nonNum = (s) => s !== "" && !/^[\d.,-]+$/.test(s);
      if (!neg && nonNum(tPre) && body.startsWith(tPre)) {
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
    } else {
      body = body.trim();
      if (!neg && body.startsWith("-")) {
        neg = true;
        body = body.slice(1).trim();
      }
    }

    const groupEqDot =
        !preferValue &&
        !hasDecimal &&
        groupSep === "." &&
        (radixPoint === "" || radixPoint === ".") &&
        body.includes("."),
      dotIsGrouping = groupEqDot && isValidGrouping(body);
    if (!preferValue && groupSep && (!groupEqDot || dotIsGrouping)) {
      body = body.split(groupSep).join("");
    }

    const splitSep =
        radixPoint !== "" &&
        body.includes(radixPoint) &&
        (hasDecimal || radixPoint !== groupSep || !dotIsGrouping)
          ? radixPoint
          : !hasDecimal && !dotIsGrouping && body.includes(".")
            ? "."
            : "",
      splitIdx = splitSep ? body.indexOf(splitSep) : -1,
      rawInt = splitIdx === -1 ? body : body.slice(0, splitIdx),
      rawFrac = splitIdx === -1 ? "" : body.slice(splitIdx + splitSep.length),
      hadRadix = splitIdx !== -1 && hasDecimal;

    let intRaw = "",
      fracRaw = "";
    for (let i = 0; i < rawInt.length; i++) {
      const ch = rawInt.charAt(i);
      if (isDigit(ch)) intRaw += ch;
      else if (ch === "-" && !intRaw) neg = true;
    }
    for (let i = 0; i < rawFrac.length; i++) {
      const ch = rawFrac.charAt(i);
      if (isDigit(ch)) fracRaw += ch;
      else if (placeholder !== "" && ch === placeholder) fracRaw += "0";
    }

    if (!intRaw && !fracRaw) return neg ? fromDecimal(ZERO) : dec();

    const keepScript =
      /[^\x30-\x39]/.test(intRaw) ||
      /[^\x30-\x39]/.test(fracRaw) ||
      opts.stripLeadingZeroes === false;
    [intRaw] = stripLeading(intRaw, 0);

    const {
        d: out,
        rounded,
        clamped
      } = constrain(
        normalizeDecimal(neg, intRaw || "0", fracRaw),
        round,
        clamp,
        false
      ),
      intOut = !clamped && !rounded && keepScript ? intRaw || "0" : out.int;
    if (!hasDecimal) return dec(out.neg, intOut, null);

    let fracOut = clamped || rounded ? out.frac || "" : fracRaw;
    if (isFinite(maxDigits) && fracOut.length > maxDigits) {
      fracOut = fracOut.slice(0, maxDigits);
    }
    const target = Math.min(
      Math.max(
        fracOut.length,
        hadRadix && (!clamped || fracRaw.length > 0) ? fracRaw.length : 0,
        minDigits
      ),
      maxDigits
    );
    if (isFinite(target) && fracOut.length < target) {
      fracOut = fracOut.padEnd(target, "0");
    }
    return dec(
      out.neg,
      intOut,
      fracOut.length > 0 || minDigits > 0 || (hadRadix && !clamped && !rounded)
        ? fracOut
        : null
    );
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
      pos = typeof caretFn === "function" ? caretFn(v) : caretFn;
    return {
      changed: v.text !== prevText,
      accepted: true,
      value: v.text,
      caret: typeof pos === "object" ? pos : { begin: pos, end: pos }
    };
  }

  function clearToEmpty(prevText, allowEmpty) {
    state = dec();
    committed = false;
    jitSuffix = false;
    return accept(prevText, (v) => v.wholeEnd, allowEmpty);
  }

  function runBeforeMask(value, isMasked) {
    if (typeof opts.onBeforeMask === "function" && typeof value !== "number") {
      const pre = opts.onBeforeMask.call(inputmask, value, opts, isMasked);
      if (pre != null) return pre;
    }
    return value;
  }

  function stateToDecimal(st) {
    if (!hasDigits(st)) {
      return st.frac !== null && placeholder === "0" ? ZERO : null;
    }
    return normalizeDecimal(st.neg, st.int || "0", st.frac || "");
  }

  function maxLengthExceeded(candidate, nextCommitted = false) {
    return (
      inputmask.maxLength !== undefined &&
      render(candidate, true, nextCommitted).text.length > inputmask.maxLength
    );
  }

  function applyEnforceNeg(st) {
    return enforceNegative && !isZeroDecimal(st)
      ? dec(true, st.int, st.frac)
      : st;
  }

  function checkBounds(candidate, isRadix = false) {
    if (!min && !max) return { ok: true, state: candidate };
    const d = stateToDecimal(candidate);
    if (!d) return { ok: true, state: candidate };
    if (min && compareDecimal(d, min) < 0) {
      const dStr = (d.neg ? "-" : "") + d.int + (d.frac ? "." + d.frac : ""),
        mStr =
          (min.neg ? "-" : "") + min.int + (min.frac ? "." + min.frac : ""),
        radixTooSmall =
          isRadix &&
          compareDecimal(min, ZERO) > 0 &&
          compareDecimal(dec(false, d.int, null), dec(false, min.int, null)) <
            0;
      if (d.neg || radixTooSmall || dStr.length > mStr.length) {
        return d.neg && opts.setMinMaxOnOverflow
          ? { ok: true, clamped: true, state: fromDecimal(min) }
          : { ok: false };
      }
    }
    if (max && compareDecimal(max, ZERO) >= 0 && compareDecimal(d, max) > 0) {
      return opts.setMinMaxOnOverflow
        ? { ok: true, clamped: true, state: fromDecimal(max) }
        : { ok: false };
    }
    return { ok: true, state: candidate };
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

  function erase(st, v, bIdx, eIdx, stripNeg, stripLead = true) {
    const intLen = v.intLen,
      neg = st.neg && (enforceNegative || !stripNeg);
    let nextInt = v.placeholderInt
        ? ""
        : st.int.slice(0, Math.min(bIdx, st.int.length)) +
          st.int.slice(Math.min(eIdx, st.int.length)),
      nextFrac = st.frac;
    const coversRadix = v.hasPoint && bIdx <= intLen && eIdx > intLen;
    if (v.hasPoint && eIdx > intLen && nextFrac !== null) {
      nextFrac =
        nextFrac.slice(0, Math.max(0, bIdx - intLen - 1)) +
        nextFrac.slice(Math.max(0, eIdx - intLen - 1));
    }

    let caretIdx;
    if (coversRadix && !fixedDigits && minDigits === 0) {
      caretIdx = Math.min(bIdx, nextInt.length);
      nextInt += nextFrac || "";
      nextFrac = null;
    } else if (coversRadix) {
      caretIdx = nextInt.length;
    } else if (bIdx <= intLen) {
      caretIdx = Math.min(bIdx, nextInt.length);
    } else {
      caretIdx =
        (nextInt.length || (v.placeholderInt ? 1 : 0)) +
        1 +
        Math.max(0, bIdx - intLen - 1);
    }

    if (stripLead && caretIdx <= nextInt.length) {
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
    if (opts.stripLeadingZeroes !== false) {
      [clean] = stripLeading(clean, 0);
      if (clean === "0" && neg) return dec();
    }
    if (maxDigits === 0) return dec(neg, clean, null);
    if (clean.length <= maxDigits) {
      return dec(
        neg,
        "",
        placeholder !== "" ? clean.padStart(maxDigits, "0") : clean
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
    let stripped = 0;
    if (opts.stripLeadingZeroes !== false) {
      while (
        stripped < updated.length - 1 &&
        toAsciiDigits(updated.charAt(stripped)) === "0"
      ) {
        stripped++;
      }
    }
    const candidate = applyEnforceNeg(financeFromDigits(updated, neg));
    if (ch !== "" && maxLengthExceeded(candidate)) return reject(prevText, sel);
    const bound =
      ch !== "" ? checkBounds(candidate) : { ok: true, state: candidate };
    if (!bound.ok) return reject(prevText, sel);
    state = bound.state;
    committed = false;
    return accept(prevText, (nv) => {
      if (atEnd || bound.clamped) return nv.end;
      const newLen = financeDigits(state, nv).length,
        target =
          first + ch.length - stripped + (newLen - (updated.length - stripped));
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
    state =
      opts.setMinMaxOnOverflow && max && d && compareDecimal(d, max) > 0
        ? fromDecimal(max)
        : candidate;
    committed = false;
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
        state = fromDecimal(max);
        committed = true;
        return accept(prevText, (nv) => nv.wholeEnd);
      }
      state = dec(false, state.int, state.frac);
      committed = false;
      return accept(prevText, (nv) => nv.offset(logicalIdx));
    }
    if (!opts.setMinMaxOnOverflow && min && compareDecimal(min, ZERO) >= 0) {
      return reject(prevText, sel);
    }
    if (d && min && compareDecimal(negateDecimal(absDecimal(d)), min) < 0) {
      if (!opts.setMinMaxOnOverflow) return reject(prevText, sel);
      state = fromDecimal(min);
      committed = true;
      return accept(prevText, (nv) => nv.wholeEnd);
    }
    const candidate = dec(true, state.int, state.frac);
    if (maxLengthExceeded(candidate)) return reject(prevText, sel);
    state = candidate;
    committed = false;
    return accept(prevText, (nv) =>
      !hasDigits(state) && financeMode ? nv.end : nv.offset(logicalIdx)
    );
  }

  // ---- Interactive inputChar & deleteRange ----

  function evalChar(ch, sel, v, prevText) {
    if (ch === "-" || (negFront && ch === negFront)) {
      return toggleSign(sel, v, prevText);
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
      state = dec(false, "0", null);
      jitSuffix = true;
      committed = false;
      return accept(prevText, (nv) => nv.wholeEnd);
    }

    const info = analyzeSel(sel, v);
    if (financeMode) {
      if (ch === radixPoint || !isDigit(ch)) return reject(prevText, sel);
      const empty = isEmptyState(state),
        digits = empty ? "" : financeDigits(state, v),
        first = empty
          ? 0
          : info.bIdx - Number(v.hasPoint && info.bIdx > v.intLen),
        last = empty
          ? 0
          : info.eIdx - Number(v.hasPoint && info.eIdx > v.intLen),
        neg = state.neg && (info.collapsed || !(info.negFront || info.negBack));
      return financeEdit(ch, first, last, neg, digits, prevText, sel);
    }

    if (radixPoint && ch === radixPoint) {
      if (!hasDecimal) return reject(prevText, sel);
      const wasEmpty = isEmptyState(state),
        base = info.collapsed
          ? { state, caretIdx: info.bIdx }
          : erase(
              state,
              v,
              info.bIdx,
              info.eIdx,
              info.negFront || info.negBack
            );
      let nextInt = base.state.int,
        nextFrac = base.state.frac;
      if (info.collapsed && nextFrac !== null && v.hasPoint) {
        const pos = v.offset(v.intLen + 1);
        return {
          changed: false,
          accepted: true,
          value: prevText,
          caret: { begin: pos, end: pos }
        };
      }
      if (!wasEmpty && nextFrac === null && base.caretIdx < nextInt.length) {
        const right = nextInt.slice(base.caretIdx);
        nextInt =
          nextInt.slice(0, base.caretIdx) || (placeholder === "0" ? "0" : "");
        nextFrac = isFinite(maxDigits) ? right.slice(0, maxDigits) : right;
      } else {
        if (
          !nextInt &&
          placeholder === "0" &&
          (wasEmpty || !hasDigits(base.state))
        ) {
          nextInt = "0";
        }
        nextFrac = nextFrac ?? "";
      }
      const bound = checkBounds(dec(base.state.neg, nextInt, nextFrac), true);
      if (!bound.ok || maxLengthExceeded(bound.state)) {
        return reject(prevText, sel);
      }
      state = bound.state;
      committed = false;
      jitSuffix = isJit;
      return accept(prevText, (nv) => nv.offset(nv.intLen + 1));
    }

    if (!isDigit(ch)) return reject(prevText, sel);

    let baseState = state,
      idx = info.bIdx;
    const wasInFrac = v.hasPoint && info.bIdx > v.intLen;
    if (!info.collapsed) {
      const fullOverwrite =
          digitsOptional && info.begin <= v.start && info.end >= v.end,
        erased = erase(
          state,
          v,
          info.bIdx,
          info.eIdx,
          info.negFront || info.negBack,
          false
        );
      baseState = fullOverwrite
        ? dec(erased.state.neg, "", null)
        : erased.state;
      idx = fullOverwrite ? 0 : erased.caretIdx;
    }

    let nextInt = baseState.int,
      nextFrac = baseState.frac,
      nextIdx;
    const intBoundary = info.collapsed
      ? v.intLen
      : nextInt.length || (v.placeholderInt && !baseState.int ? 1 : 0);

    if (
      hasDecimal &&
      ((info.collapsed && wasInFrac) || (!info.collapsed && idx > intBoundary))
    ) {
      const place = idx - intBoundary - 1;
      if (isFinite(maxDigits) && place >= maxDigits) {
        return reject(prevText, sel);
      }
      const cur = nextFrac || "",
        padded = place > cur.length ? cur.padEnd(place, "0") : cur,
        overwrite =
          !opts.insertMode ||
          (isFinite(maxDigits) && padded.length >= maxDigits);
      nextFrac = (
        padded.slice(0, place) +
        ch +
        padded.slice(place + Number(overwrite))
      ).slice(0, maxDigits);
      nextIdx = (nextInt.length || (placeholder ? 1 : 0)) + 1 + place + 1;
    } else {
      const iPos = Math.min(idx, nextInt.length),
        overwrite = !opts.insertMode && info.collapsed && iPos < nextInt.length;
      [nextInt, nextIdx] = stripLeading(
        nextInt.slice(0, iPos) + ch + nextInt.slice(iPos + Number(overwrite)),
        iPos + 1
      );
    }

    const candidate = applyEnforceNeg(dec(baseState.neg, nextInt, nextFrac));
    if (maxLengthExceeded(candidate)) return reject(prevText, sel);
    const bound = checkBounds(candidate);
    if (!bound.ok) return reject(prevText, sel);
    state = bound.state;
    committed = false;
    return accept(prevText, (nv) =>
      bound.clamped ? nv.wholeEnd : nv.offset(nextIdx)
    );
  }

  function inputChar(rawChar, sel) {
    if (!rawChar) return reject(render().text, sel);
    let ch = substitutes[rawChar] || rawChar;
    const v = render(state, true),
      prevText = v.text;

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
            ? setValue((post.buffer || res.value.split("")).join(""), {
                isMasked: true
              })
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
      prevText = v.text,
      info = analyzeSel(sel, v);
    if (isEmptyState(state)) return reject(prevText, sel);

    const backward = direction === "backspace";
    if (
      state.neg &&
      !info.collapsed &&
      (info.negFront || info.negBack) &&
      info.bIdx === info.eIdx
    ) {
      return handleSignRemoval(v, sel, info.negFront, info.negBack);
    }

    // Finance mode: selection edits & collapsed Backspace with non-zero integer.
    if (financeMode) {
      if (
        info.collapsed &&
        state.neg &&
        v.negFrontLen > 0 &&
        ((!backward && info.begin < v.negFrontLen) ||
          (backward && info.begin === v.negFrontLen))
      ) {
        return handleSignRemoval(v, sel, true, false);
      }
      const digits = financeDigits(state, v);
      if (!info.collapsed) {
        const first = info.bIdx - Number(v.hasPoint && info.bIdx > v.intLen),
          last = info.eIdx - Number(v.hasPoint && info.eIdx > v.intLen);
        return financeEdit(
          "",
          first,
          last,
          state.neg && !(info.negFront || info.negBack),
          digits,
          prevText,
          sel
        );
      }
      if (
        backward &&
        state.int !== "" &&
        /[1-9]/.test(toAsciiDigits(state.int)) &&
        info.begin >= v.start
      ) {
        const first = info.bIdx - Number(v.hasPoint && info.bIdx > v.intLen);
        return first > 0
          ? financeEdit("", first - 1, first, state.neg, digits, prevText, sel)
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
        if (
          state.neg &&
          v.negFrontLen > 0 &&
          (pos === v.negFrontLen || (pos <= v.start && pos > 0))
        ) {
          return handleSignRemoval(v, sel, true, false);
        }
        if (state.neg && v.negBackLen > 0 && pos === v.text.length) {
          return handleSignRemoval(v, sel, false, true);
        }
        if (
          v.hasPoint &&
          b === v.intLen + 1 &&
          (fixedDigits || minDigits > 0)
        ) {
          return {
            changed: false,
            accepted: true,
            value: prevText,
            caret: { begin: v.wholeEnd, end: v.wholeEnd }
          };
        }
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
        if (v.hasPoint && b === v.intLen && (fixedDigits || minDigits > 0)) {
          // Delete across fixed radix drops frac[0] and keeps caret left of radix (#1351).
          b = v.intLen + 1;
          e = b + 1;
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
          e = b + 1;
        }
      }
    }

    const erased = erase(state, v, b, e, stripNeg);
    const next = erased.state;
    if (
      next.neg &&
      (!hasDigits(next) || (financeMode && isZeroDecimal(next)))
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
    if (
      !next.neg &&
      !hasDigits(next) &&
      fixedDigits &&
      !financeMode &&
      info.collapsed &&
      !v.hasPoint
    ) {
      return clearToEmpty(prevText, showEmpty);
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

    state = next;
    committed = false;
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
    const { d } = constrain(
        calculateDecimal(cur, operand, multiply),
        true,
        true,
        true
      ),
      next = fromDecimal(d);
    if (maxLengthExceeded(next, true)) return reject(prevText, sel);
    state = next;
    committed = true;
    jitSuffix = isJit;
    return accept(prevText, (nv) => nv.end);
  }

  function handleKeyDown(e, sel) {
    if (!e) return undefined;
    const shortcut = e.location !== 3 && opts.shortcuts?.[e.key];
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

  function paste(pastedText, sel) {
    const v = render(state, true),
      prevText = v.text;
    if (pastedText == null) return reject(prevText, sel);
    const text = String(pastedText),
      info = analyzeSel(sel, v);
    if (
      isEmptyState(state) ||
      (!info.collapsed &&
        info.begin <= v.start &&
        info.end >= v.end &&
        (!state.neg || info.negFront || info.negBack))
    ) {
      state = parseExternal(runBeforeMask(text, true), undefined, true, true);
      committed = !isEmptyState(state);
      jitSuffix = committed && isJit;
      return accept(prevText, (nv) => nv.end);
    }

    let curSel = sel,
      changed = false;
    if (!info.collapsed) {
      const erased = erase(
        state,
        v,
        info.bIdx,
        info.eIdx,
        info.negFront || info.negBack,
        text.length === 0
      );
      state = erased.state;
      committed = false;
      const cPos = render(state, true).offset(erased.caretIdx);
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
    const nextText = render(state, true).text;
    return {
      changed: changed || nextText !== prevText,
      accepted: true,
      value: nextText,
      caret: curSel
    };
  }

  function applyRawInput(nativeVal, nativeCaret, inputType) {
    const oldVal = render(state, true).text;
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
      state = parseExternal(nativeVal, undefined, true, true);
      committed = !isEmptyState(state);
      jitSuffix = committed && isJit;
      return accept(oldVal, (nv) => nv.end);
    }

    const caretPos = nativeCaret.begin ?? nativeVal.length,
      insLen = Math.max(0, nativeVal.length - oldVal.length),
      maxPre = Math.min(
        oldVal.length,
        nativeVal.length,
        Math.max(0, caretPos - insLen)
      );
    let pre = 0,
      suf = 0;
    while (pre < maxPre && oldVal.charAt(pre) === nativeVal.charAt(pre)) pre++;
    const maxSuf = Math.min(
      oldVal.length - pre,
      nativeVal.length - pre,
      nativeVal.length - caretPos
    );
    while (
      suf < maxSuf &&
      oldVal.charAt(oldVal.length - 1 - suf) ===
        nativeVal.charAt(nativeVal.length - 1 - suf)
    ) {
      suf++;
    }

    const oldEnd = oldVal.length - suf,
      inserted = nativeVal.slice(pre, nativeVal.length - suf);
    if (!inserted && oldEnd > pre) {
      return oldEnd - pre === 1 && inputType === "deleteContentForward"
        ? deleteRange("delete", { begin: pre, end: pre })
        : deleteRange("backspace", {
            begin: pre,
            end: oldEnd === pre + 1 ? pre + 1 : oldEnd
          });
    }
    if (inserted.length === 1) {
      const shortcut = opts.shortcuts?.[inserted];
      return shortcut !== undefined && String(shortcut).length > 1
        ? applyArithmetic(true, shortcut, { begin: pre, end: oldEnd })
        : inputChar(inserted, { begin: pre, end: oldEnd });
    }
    return paste(inserted, { begin: pre, end: oldEnd });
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
      const p = Math.min(sel.begin, v.end);
      return { begin: p, end: p };
    }
    const p = Math.max(0, Math.min(sel.begin, v.end));
    return { begin: p, end: p };
  }

  function onBlur() {
    showEmpty = opts.clearMaskOnLostFocus === false;
    if (isEmptyState(state)) return { value: render().text, incomplete: false };
    if (!hasDigits(state)) {
      if (state.frac !== null && placeholder === "0") {
        state = dec(state.neg, "0", state.frac);
      } else {
        state = dec();
        committed = false;
        jitSuffix = false;
        return { value: render().text, incomplete: false };
      }
    }

    const d = stateToDecimal(state);
    if (d) {
      if (min && compareDecimal(d, min) < 0) state = fromDecimal(min);
      else if (max && compareDecimal(d, max) > 0) state = fromDecimal(max);
    }
    if (state.neg && isZeroDecimal(state)) {
      state = dec(false, state.int, state.frac);
    }
    state = applyEnforceNeg(state);

    const padLen =
      hasDecimal && !(financeMode && placeholder === "")
        ? isFinite(maxDigits) &&
          (opts.enforceDigitsOnBlur || (fixedDigits && !isJit))
          ? maxDigits
          : minDigits
        : 0;
    if (padLen > 0) {
      state = dec(
        state.neg,
        !state.int && placeholder !== "" ? "0" : state.int,
        (state.frac || "").padEnd(padLen, "0")
      );
    } else if (state.frac === "" && !rangeDigits) {
      state = dec(state.neg, state.int, null);
    }

    committed = true;
    jitSuffix = isJit;
    const complete = isComplete();
    if (!complete && opts.clearIncomplete) {
      state = dec();
      committed = false;
      jitSuffix = false;
      return { value: render().text, incomplete: true };
    }
    return { value: render().text, incomplete: !complete };
  }

  function getUnmaskedValue() {
    if (isEmptyState(state)) {
      return opts.nullable !== false ? "" : opts.unmaskAsNumber ? NaN : "";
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
      return opts.unmaskAsNumber ? NaN : state.neg ? negFront + negBack : "";
    }
    if (!rawInt && placeholder !== "" && (state.frac !== null || showFixed)) {
      rawInt = "0";
    }

    const result = opts.unmaskAsNumber
      ? (() => {
          const d = stateToDecimal(state);
          return d
            ? Number((d.neg ? "-" : "") + d.int + (d.frac ? "." + d.frac : ""))
            : NaN;
        })()
      : (state.neg ? negFront : "") +
        rawInt +
        (state.frac !== null || (showFixed && rawFrac.length > 0)
          ? radixPoint
          : "") +
        rawFrac +
        (state.neg ? negBack : "");

    return hasCustomOnUnMask
      ? opts.onUnMask.call(inputmask, render().text, result, opts)
      : result;
  }

  function isComplete() {
    return typeof opts.isComplete === "function"
      ? opts.isComplete(render().text.split(""), opts)
      : hasDigits(state);
  }

  function setValue(
    value,
    { isMasked, fromSetValue = false, fromInitial = false } = {}
  ) {
    if (value == null || String(value).trim() === "") {
      state = dec();
      committed = false;
      jitSuffix = false;
      showEmpty = opts.clearMaskOnLostFocus === false;
      return render().text;
    }
    if (
      !fromInitial &&
      isMasked === undefined &&
      !opts.autoUnmask &&
      !isEmptyState(state) &&
      typeof value === "string" &&
      value === render().text
    ) {
      return render().text;
    }
    state = parseExternal(runBeforeMask(value, isMasked), isMasked, true, true);
    if ((fromSetValue || fromInitial) && state.neg && isZeroDecimal(state)) {
      state = dec(false, state.int, state.frac);
    }
    committed = !isEmptyState(state);
    jitSuffix = committed && isJit;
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
        outVal = setValue((res.buffer || buf).join(""), { isMasked: true });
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
    return { state, showEmpty, committed, jitSuffix, display: render().text };
  }

  function restore(snap) {
    if (snap) ({ state, showEmpty, committed, jitSuffix } = snap);
  }

  return {
    config: { hasCustomOnBeforePaste },
    getDisplayValue: () => render().text,
    getEmptyMask: () => render(dec(), true, false).text,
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
    getHomeCaret: () => 0,
    setValue,
    format(value) {
      state = parseExternal(runBeforeMask(value, false), false, true, true);
      if (state.frac === "" && !fixedDigits && !rangeDigits) {
        state = dec(state.neg, state.int, null);
      }
      committed = !isEmptyState(state);
      jitSuffix = committed && isJit;
      return render(state, true, committed).text;
    },
    isValid: (value) =>
      value === undefined
        ? isComplete()
        : validateFormatted(runBeforeMask(value, true)),
    unmask(value) {
      state = parseExternal(runBeforeMask(value, true), true, true, true);
      committed = !isEmptyState(state);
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
