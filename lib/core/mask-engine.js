import { clearOptionalTail } from "./inputHandling";
import { compileMask } from "./mask-graph";
import { generateMaskSet } from "./mask-lexer";
import { caret, getBufferTemplate } from "./positioning";
import { casing, seekNext } from "./rule-engine";

function locked(keep, pos) {
  return keep === true || (typeof keep === "number" && pos >= keep);
}

const RAW = -3,
  LOAD = -2,
  REMOVE = -1;

function better(a, b, finish) {
  if (a.lead !== b.lead) return a.lead > b.lead;
  if (a.splits !== b.splits) return a.splits < b.splits;
  if (finish && a.rank !== b.rank) return a.rank > b.rank;
  if (a.exact !== b.exact) return a.exact > b.exact;
  if (a.fixed !== b.fixed) return a.fixed > b.fixed;
  if (a.evidence !== b.evidence) return a.evidence > b.evidence;
  if (a.slots !== b.slots) return a.slots > b.slots;
  if (finish === null && a.full !== b.full) return a.full;
  if (a.current !== b.current) return a.current;
  if (a.order !== b.order) return a.order < b.order;
  return a.positions < b.positions;
}

function positions(path) {
  const out = [];
  for (let step = path; step?.node; step = step.prev) {
    const match = step.node.match;
    out[step.pos - 1] = {
      match,
      input: step.input ?? match.def,
      generatedInput: step.input === undefined
    };
  }
  return out;
}

function validate(im, path, match, ch, selection) {
  if (match.static) {
    return ch === match.def || match.fn?.test(ch) ? match.def : undefined;
  }
  let result;
  if (match.fn instanceof RegExp) {
    result = match.fn.test(ch);
  } else {
    const validPositions = positions(path);
    const buffer = validPositions.map((v) => v.input);
    const ms = { ...im.maskset, validPositions, buffer };
    result = match.fn.test(ch, ms, path.pos, false, im.opts, selection);
  }
  if (!result) return;
  const input = result.c ?? ch,
    { opts } = im;
  if (!opts.casing && !match.casing) return input;
  const context = { opts, maskset: { validPositions: positions(path) } };
  return casing.call(context, input, match, path.pos);
}

// Nodes have larger ids than all their successors. Each frontier is final
// when visited, including at joins reached through different length arms.
function search(im, graph, keys, old, at, sel, retained) {
  const pending = [],
    appending = at >= 0 && at === keys.length - 1 && sel.begin >= old.next,
    loading = at <= LOAD,
    finish = at === REMOVE ? null : loading || appending,
    keep = im.opts.keepStatic;
  let best;
  function send(node, path) {
    const raw = at === RAW && path.slots === path.used;
    if (!node.id) {
      if (path.used !== keys.length) return;
      // Without autoUnmask a field's value is its text: 12345 in 19999 stays,
      // though it also fits the slots of 299999. With it, the value is the data.
      const data = raw && (im.opts.autoUnmask ? 5 : 3),
        text = path.pos === path.used && 4,
        rank = Math.max(data, text, 2 - path.added);
      path.rank = path.full ? rank : 0;
      if (!best || better(path, best, finish)) best = path;
      return;
    }
    if (node === path.optional) path.optional = undefined;
    const bucket = (pending[node.id] ??= new Map());
    const state = path.pos * (keys.length + 1) + path.used;
    // Keep distinct prefixes only when their possible continuations differ.
    const flags =
      (path.full ? 1 : 0) +
      (path.current ? 2 : 0) +
      (path.owed ? 4 : 0) +
      (path.short ? 8 : 0) +
      (raw ? 16 : 0);
    const word = path.node?.code ? (path.input === undefined ? 1 : 2) : 0;
    let index =
      (state * 27 + path.exact * 9 + path.added * 3 + word) * 32 + flags;
    if (path.optional) index = index + "o" + path.optional.id;
    if (node.context && path.used < keys.length)
      index =
        index + "c" + path.order.length + ":" + path.order + path.positions;
    const other = bucket.get(index);
    if (!other || better(path, other, false)) bucket.set(index, path);
  }
  send(graph[graph.length - 1], {
    used: 0,
    splits: 0,
    added: 0,
    lead: 0,
    pos: 0,
    current: !!old,
    exact: at < 0 ? 0 : 1,
    fixed: 0,
    evidence: 0,
    slots: 0,
    full: true,
    owed: false,
    order: "",
    positions: ""
  });
  for (let id = graph.length - 1; id > 0; id--) {
    if (!pending[id]) continue;
    const node = graph[id];
    for (const path of pending[id].values()) {
      const { used, pos } = path,
        key = keys[used],
        lock = locked(keep, pos);
      if (node.arms) {
        for (let j = 0; j < node.arms.length; j++) {
          const order = path.order + String.fromCharCode(j);
          const arm = node.arms[j];
          if (!key && arm === node.take && !im.opts.greedy) continue;
          // A separator can end a group before its last optional slot.
          const short = arm === node.skip && arm.separator;
          const optional =
            path.optional ??
            (!key && arm === node.take ? node.skip : undefined);
          send(arm, {
            ...path,
            order,
            optional,
            short,
            stop: path.stop ?? (short && !key ? pos : undefined),
            trim: optional?.id === 0 ? (path.trim ?? pos) : undefined,
            current: path.current && old.order.startsWith(order)
          });
        }
        continue;
      }
      const { match, code, separator } = node,
        fixed = match.static;
      const open = !lock && (node.choice || node.boundary);
      const gap = path.owed && !!retained && key === retained && !fixed;
      const start = loading ? !path.node?.code : node.start;
      const automatic =
        separator && !node.branch && key?.pos === undefined && sel.begin > pos;
      if (
        key &&
        !automatic &&
        (!path.owed || separator || gap) &&
        (!code || start || path.input !== undefined) &&
        (!im.maxLength || im.maxLength < 0 || pos < im.maxLength)
      ) {
        const input = validate(im, path, match, key.ch, sel.begin !== sel.end);
        if (input !== undefined) {
          let exact = path.exact;
          if (used < at && (key.pos !== pos || key.fixed !== fixed)) exact = 0;
          if (used === at) {
            if (
              pos !== sel.begin ||
              (lock && !path.current && (!fixed || pos >= old.next))
            )
              exact = 0;
            else if (exact && fixed === old.cells[pos]?.match.static) exact = 2;
          }
          // After a typed +, read the code from the left, including shared digits.
          const leading = pos ? path.lead === pos : separator;
          const literal = !loading && leading && fixed && pos === used;
          const evidence =
            node.weight || (finish && node.specific && !path.slots);
          send(node.next, {
            node,
            lead: literal ? pos + 1 : path.lead,
            prev: path,
            input,
            pos: pos + 1,
            used: used + 1,
            exact,
            current: path.current,
            order: path.order,
            owed: false,
            splits: path.splits,
            added: path.added || +(code && appending),
            full: path.full && !gap,
            fixed: path.fixed + (fixed && key.fixed ? 1 : 0),
            evidence: path.evidence + (evidence ? 1 : 0),
            slots: path.slots + (fixed ? 0 : 1),
            positions: path.positions + String.fromCharCode(pos)
          });
        }
      }
      const unfinished =
        code &&
        path.node?.code &&
        path.input !== undefined &&
        (loading || (key && !path.node.freeTail));
      const reopening = open && node.choice && key && key === retained;
      if ((!key || fixed) && (!unfinished || reopening)) {
        const prior = appending && old.cells[pos];
        const added =
          appending && code && (!prior?.code || prior.match.def !== match.def);
        send(node.next, {
          ...path,
          node,
          prev: path,
          short: false,
          splits: path.splits + (path.short && key ? 1 : 0),
          input: undefined,
          pos: pos + 1,
          added: added ? 2 : path.added || +code,
          owed: path.owed || (open && node.choice),
          full: path.full && (!!path.optional || (fixed && !(open && !key)))
        });
      }
    }
    pending[id] = undefined;
  }
  return best;
}

function render(im, path, keys) {
  const { opts, maskset } = im,
    cells = [],
    placed = [],
    buffer = [],
    validPositions = [];
  let step = path,
    last = -1;
  while (step.node) {
    cells[step.pos - 1] = step.node;
    if (step.input !== undefined) {
      last = Math.max(last, step.pos - 1);
      placed[step.used - 1] = {
        ch: keys[step.used - 1].ch,
        input: step.input,
        pos: step.pos - 1,
        separator: step.node.separator && !step.prev.short,
        fixed: step.node.match.static
      };
    }
    step = step.prev;
  }
  let next = path.stop ?? cells.length,
    unresolved = false,
    unmasked = "",
    i = 0,
    chosen = false;
  for (let p = 0; p < cells.length; p++) {
    const n = cells[p],
      m = n.match,
      key = placed[i]?.pos === p ? placed[i++] : undefined;
    const open = !locked(opts.keepStatic, p);
    if (open && (n.choice || n.boundary) && p > last) unresolved = true;
    if (open && n.choice && !key && p < last) unresolved = !placed[i].fixed;
    if (open && n.stop && p > last) next = Math.min(next, p);
    if (!m.static) unresolved = false;
    const blank = !key && (!m.static || (unresolved && n.code));
    if (blank) next = Math.min(next, p);
    const input = key?.input ?? m.def;
    const placeholder =
      typeof opts.placeholder === "string"
        ? opts.placeholder.charAt(p % opts.placeholder.length)
        : (opts.placeholder?.[p] ?? "_");
    buffer.push(blank ? (m.static ? placeholder : m.placeholder) : input);
    if (p <= last && !blank) {
      validPositions[p] = { input, match: m, generatedInput: !key };
      const typedCode = open && n.code && Array.isArray(maskset.metadata);
      if (key ? !m.static || typedCode : typedCode && n.choice && !chosen)
        unmasked += input;
      if (n.choice && key) chosen = true;
    }
  }
  const full = path.full;
  if (opts.jitMasking !== false && !full) {
    let end = last + 1;
    while (
      last >= 0 &&
      cells[end]?.separator &&
      cells[end].match.def !== opts.groupSeparator
    )
      end++;
    const min = typeof opts.jitMasking === "number" ? opts.jitMasking : 0;
    buffer.length = Math.min(cells.length, Math.max(end, min));
  }
  return {
    order: path.order,
    lead: path.lead,
    keys: placed,
    cells,
    buffer,
    text: buffer.join(""),
    trim: path.trim,
    validPositions,
    full,
    next,
    unmasked
  };
}

// If the first symbol decides the branch, reuse the single-mask editor.
// This also preserves holes, optional tails and selection edits in mixed fields.
function singleEditor(im, graph) {
  const { opts } = im,
    masks = opts.mask,
    { arms, context } = graph[graph.length - 1];
  const same = new Set(masks.map((m) => m.mask ?? m)).size === 1;
  const labels = arms.every(
    (n) => n.choice && n.code && /^\p{L}$/u.test(n.match.def)
  );
  const starts = [];
  let prefixes = 0,
    probe;
  for (let n of arms) {
    const first = n;
    let path = { pos: 0 };
    while (n.match?.static) {
      if (!same && n.code && /\p{N}/u.test(n.match.def)) return;
      if (!labels && n.choice) return;
      path = { node: n, prev: path, pos: path.pos + 1 };
      n = n.next;
    }
    if (n !== first) prefixes++;
    starts.push((labels ? first : n).match?.fn);
    if (n.match && !(n.match.fn instanceof RegExp))
      probe = (c) => validate(im, path, n.match, c, false) !== undefined;
  }
  if (!same) {
    if (starts.some((t) => !t)) return;
    if (new Set(starts.map((t) => t.source)).size !== arms.length) return;
    if (labels) {
      if (context) return;
      // A label must end before the data, and no data field may accept it.
      const chars = graph.filter((n) => n.code).map((n) => n.match.def);
      for (let n of arms) {
        while (n.code) n = n.next;
        if (!n.match?.static) return;
      }
      for (const { match: m } of graph)
        if (m && !m.static && chars.some((c) => m.fn.test(c))) return;
    } else {
      if (prefixes > 1) return;
      // A function can overlap a regex. Only probe a finite ASCII class.
      for (const { source } of starts) {
        if (!source) continue;
        if (probe && !/^\[[^\]]+\]$/.test(source)) return;
        const ascii = probe ? source : source.replace(/\\p\{[NL]\}/g, "");
        if (/[^\x20-\x7e]|[\\^]/.test(ascii)) return;
      }
      for (let i = 0; i < 128; i++) {
        const c = String.fromCharCode(i);
        const hits = starts.filter((t) => t instanceof RegExp && t.test(c));
        if (hits.length > 1 || (hits.length && probe?.(c))) return;
      }
    }
  }
  const keepStatic = opts.keepStatic;
  function activate(index) {
    const mask = masks[index];
    const options = { ...opts, mask, keepStatic };
    im.maskset = generateMaskSet(options, im.noMasksCache);
    Object.assign(im.maskset, { metadata: mask, branch: index });
    im.hasAlternator = false;
  }
  function selectMask(text, pos) {
    const { branch, validPositions } = im.maskset;
    const outside = (v, p) =>
      v && !v.match.static && (p < pos.begin || p >= pos.end);
    if (same || !text?.length || (pos && validPositions.some(outside))) return;
    const ch = text[0];
    let index = starts.findIndex((t) => t instanceof RegExp && t.test(ch));
    if (index < 0) index = starts.findIndex((t) => !(t instanceof RegExp));
    if (index < 0 || index === branch) return;
    const inside = pos && pos.begin > 0 && pos.begin === pos.end;
    const prior = im.editor?.getInitialCaret?.();
    if (labels && inside && branch !== undefined) return;
    activate(index);
    if (!pos) return;
    const start = seekNext.call(im, -1);
    if (!labels) pos.begin = pos.end = start;
    else {
      const previous = im._valueGet(),
        value = getBufferTemplate.call(im).join("");
      if (previous || !im.el) im._valueSet(value);
      im.syncPlaceholder?.(value);
      const end = im.el && pos.begin > 0 && pos.begin === previous.length;
      const target = end && pos.begin !== prior ? value.length : start;
      const range = { begin: 0, end: value.length };
      caret.call(im, im.el, pos.begin === pos.end ? target : range);
    }
  }
  if (!labels || same) {
    activate(0);
    if (keepStatic === null) opts.keepStatic = false;
  }
  return {
    selectMask,
    activate,
    labels,
    context: !same && context,
    onBlur: () => ({ value: clearOptionalTail.call(im, []).join("") })
  };
}

export function createMaskEngine(im) {
  const { opts } = im,
    graph = compileMask(im);
  if (!graph) return;
  const list = Array.isArray(opts.mask);
  const direct = list && !opts.repeat && singleEditor(im, graph);
  if (im.maskset) return direct;
  if (opts.preValidation || opts.postValidation) return;
  if (opts.keepStatic === null) opts.keepStatic = list;
  im.maskset = {
    maskToken: [graph.tree],
    mask: list ? opts.mask.map((m) => m.mask ?? m).join("|") : opts.mask,
    metadata: opts.mask,
    validPositions: [],
    p: 0
  };
  const initial = im.maskset;
  const empty = render(im, search(im, graph, [], null, REMOVE, {}), []);
  let state = empty,
    hidden = !!im.el && opts.clearMaskOnLostFocus,
    trimmed = false;
  const hideEmpty = () => !state.keys.length && opts.clearMaskOnLostFocus;
  const display = () =>
    hidden ? "" : trimmed ? state.text.slice(0, state.trim) : state.text;
  function commit(next, hide = false) {
    state = next;
    hidden = hide;
    trimmed = false;
    Object.assign(im.maskset, {
      validPositions: state.validPositions,
      buffer: state.buffer,
      maskLength: state.cells.length,
      p: state.next
    });
    return display();
  }
  commit(empty, hidden);

  function edit(ch, sel, direction) {
    const { begin, end } = sel,
      removing = ch === null;
    const reject = { value: display(), caret: sel, accepted: false };
    const keys = state.keys.slice();
    let retained = keys.find((key) => key.pos > state.next && !key.fixed);
    let at = 0;
    while (at < keys.length && keys[at].pos < begin) at++;
    let count = 0;
    while (keys[at + count]?.pos < end) count++;
    if (removing && !count) {
      if (begin !== end) return reject;
      if (direction === "backspace") {
        const last = at;
        while (keys[at - 1]?.separator) at--;
        // An explicit skip can accept a default code until the next group starts.
        const skip =
          keys[last - 1]?.ch === opts.skipOptionalPartCharacter &&
          state.cells.some(
            (n, p) => n.choice && state.validPositions[p]?.generatedInput
          );
        if (at === last || !skip || last < keys.length) at--;
        if (at < 0) return reject;
        count = last - at;
      } else {
        while (keys[at + count]?.separator) count++;
        if (!keys[at + count]) return reject;
        count++;
      }
    }
    if (removing && at + count === keys.length) {
      while (keys[at - 1]?.separator) {
        at--;
        count++;
      }
    }
    // A code with a following value is one choice. Reopen it without
    // erasing the slots that come after it (#2648).
    const reopen = removing && count === 1 && opts.keepStatic === false;
    if (reopen && keys[at + 1] && state.cells[keys[at].pos].code) {
      let endCode = keys[at].pos + 1;
      while (state.cells[endCode]?.code) endCode++;
      let startCode = keys[at].pos;
      while (state.cells[startCode - 1]?.code) startCode--;
      while (at > 0 && keys[at - 1].pos >= startCode) at--;
      count = 0;
      while (keys[at + count]?.pos < endCode) count++;
      retained = keys[at + count];
    }
    const overwrite =
      !opts.insertMode && begin === end && keys[at]?.pos === begin;
    if (!removing && overwrite) count = 1;
    keys.splice(at, count, ...(removing ? [] : [{ ch }]));
    const index = removing ? REMOVE : at;
    const path = search(im, graph, keys, state, index, sel, retained);
    if (!path) return reject;
    const next = render(im, path, keys);
    const trailing = index === keys.length - 1 && next.keys[index]?.separator;
    if (trailing && path.lead < state.lead) return reject;
    let caret = removing
      ? Math.min(next.keys[at]?.pos ?? next.next, next.next)
      : next.keys[at].pos + 1;
    while (
      caret < next.next &&
      next.cells[caret].match.static &&
      next.validPositions[caret]?.generatedInput !== false
    )
      caret++;
    return { value: commit(next), caret, accepted: true };
  }
  const inputChar = (ch, sel) => edit(opts.substitutes[ch] ?? ch, sel);
  function deleteRange(direction, sel) {
    const visual = !opts.insertMode && opts.insertModeVisual;
    if (direction === "backspace" && visual && sel.end === sel.begin + 1)
      sel = { begin: sel.begin, end: sel.begin };
    return edit(null, sel, direction);
  }
  function feed(value, sel) {
    let result = { value: display(), caret: sel, accepted: false };
    for (const ch of String(value)) {
      const res = inputChar(ch, sel);
      if (res.accepted) {
        result = res;
        sel = { begin: res.caret, end: res.caret };
      }
    }
    return result;
  }
  function load(value, masked) {
    value = opts.onBeforeMask?.call(im, value, opts, masked) || value;
    const keys = Array.from(String(value ?? ""), (ch) => ({ ch }));
    const sel = { begin: 0, end: 0 };
    const path =
      keys.length && search(im, graph, keys, empty, masked ? LOAD : RAW, sel);
    commit(path ? render(im, path, keys) : empty);
    if (!path && keys.length) feed(value, sel);
    return { value: display(), caret: state.next, accepted: true };
  }
  function setValue(value, masked) {
    load(value, masked);
    hidden = hideEmpty();
    return display();
  }
  function paste(value, sel) {
    return sel.begin === 0 && sel.end >= display().length
      ? load(value, true)
      : feed(value, sel);
  }
  function isComplete() {
    return opts.isComplete ? opts.isComplete(state.buffer, opts) : state.full;
  }
  function getUnmaskedValue() {
    const { text, unmasked } = state;
    return im.formatOutput(
      opts.onUnMask?.call(im, text, unmasked, opts) ?? unmasked
    );
  }
  return {
    ...direct,
    inputChar,
    deleteRange,
    paste,
    setValue,
    isComplete,
    getUnmaskedValue,
    format: (value) => load(value, false).value,
    unmask(value) {
      setValue(value, true);
      return getUnmaskedValue();
    },
    isValid(value) {
      if (value === undefined) return isComplete();
      setValue(value, true);
      return state.text.slice(0, state.trim) === String(value) && isComplete();
    },
    getDisplayValue: display,
    applyBeforeWrite: (event, value, caret = state.next) => ({ value, caret }),
    getEmptyMask: () => empty.text,
    getMetadata: () =>
      list ? opts.mask[state.order.charCodeAt(0)] : opts.mask,
    getInitialCaret: () => state.next,
    getEndCaret: () => state.next,
    getClickCaret(sel, tabbed) {
      const mode = opts.positionCaretOnClick;
      if (mode === "none" || (!tabbed && sel.begin !== sel.end)) return;
      if (mode === "select") return { begin: 0, end: display().length };
      return tabbed || mode === "ignore"
        ? state.next
        : Math.min(sel.begin, state.next);
    },
    hasValue: () => state.keys.length > 0,
    snapshot: () => ({ state, hidden, trimmed }),
    restore(snap) {
      im.maskset = initial;
      commit(snap.state, snap.hidden);
      trimmed = snap.trimmed;
    },
    onFocus() {
      trimmed = false;
      hidden = !opts.showMaskOnFocus && hideEmpty();
      return { value: display(), caret: state.next };
    },
    onBlur() {
      const incomplete = !isComplete();
      if (incomplete && opts.clearIncomplete) commit(empty);
      trimmed = opts.clearMaskOnLostFocus;
      hidden = hideEmpty();
      return { value: display(), incomplete };
    },
    applyRawInput(diff, type) {
      if (diff.action !== "delete") return paste(diff.inserted, diff);
      const forward = type === "deleteContentForward";
      return deleteRange(forward ? "delete" : "backspace", diff);
    }
  };
}
