"use strict";

const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { isDeepStrictEqual: equal } = require("node:util");
const vm = require("node:vm");

const lists = require("./lists.cjs");
const [, , file, filter] = process.argv;
const chosen = lists.filter(l => !filter || l.name === filter);
if (!file || !chosen.length) {
  console.error("Usage: node exam.cjs <build> [list name]");
  console.error(lists.map(l => l.name).join(", "));
  process.exit(2);
}
const load = p => {
  const mod = require(p);
  return mod.default ?? mod;
};
const I = load(path.resolve(file));
const base = load(path.resolve(process.env.MASK_BASE ?? "comind.13/dist/inputmask.js"));
const started = performance.now();
const rules = {
  scope: "Everything else … stays with the general code and behaves as in comind.13.",
  "1": "At any moment the field behaves exactly like a field that has only the active mask …",
  "2a": "the whole value is replaced: load, setValue, format, unmask, isValid, paste or typing over everything",
  "2b": "the characters are then read again from the start, so 44 typed … becomes the country code",
  "2c": "Only in these cases … the active mask refuses a character typed or pasted elsewhere.",
  "3": "another mask may only take over if it holds every untouched character in the same order and the same role …",
  caret: "After a switch the caret stands where the new mask puts it behind the same typed or pasted character; after a deletion, behind the same untouched character as before.",
  "4": "Between equally good masks the active one stays, then the earlier one in the list.",
  "5": "The unmasked value of a complete field, loaded again, shows the same text, if the list allows only one reading.",
  "6": "Loading, formatting and typing with 200 masks is not slower than in comind.13.",
  history: "… whether the user entered it or the mask filled it in, and the letter as it was typed, before casing.",
  validators: "Validator functions of the customer are called while masks are tried … only for masks that can still fit.",
  callbacks: "Callbacks such as onKeyValidation run once per key, never for a mask that was only tried.",
  prefixes: "Typing at the end gives the same as pasting the same text, after every character: same mask, same text.",
  echo: "Writing the shown text back (as React does after every key) changes nothing …",
  complete: "A complete value beats an incomplete one …",
  examples: "Examples"
};
const results = new Map(Object.keys(rules).map(k => [k, {
  right: 0, total: 0, examples: new Map(), kinds: new Map()
}]));
let blocked = 0;
let current;
const str = x => JSON.stringify(x, (_, v) => {
  if (typeof v === "function") return v.toString();
  if (v instanceof RegExp) return String(v);
  return v === undefined ? "<undefined>" : v;
});

function check(rule, kind, options, steps, got, want, sentence = rules[rule]) {
  const group = results.get(rule);
  group.total++;
  if (equal(got, want)) {
    group.right++;
    return true;
  }
  const n = group.kinds.get(kind) ?? 0;
  group.kinds.set(kind, n + 1);
  const message = () => current + "/" + kind + " " + str(options) + " " + steps +
    " -> " + str(got) + " expected " + str(want) + " | " + sentence;
  // Prefer distinct types of failure, then distinct lists.
  if (group.examples.size < 5 || !n) {
    if (!n && group.examples.size >= 5) {
      for (const [k, e] of group.examples) {
        if (e.duplicate) {
          group.examples.delete(k);
          break;
        }
      }
    }
    if (group.examples.size < 5) {
      const key = kind + "/" + current;
      if (!group.examples.has(key)) group.examples.set(key, { duplicate: n > 0, text: message() });
    }
  }
  return false;
}

const val = im => [im.getValue(), im.unmaskedValue, im.isComplete()];
const pos = im => {
  const { begin, end } = im.getSelection();
  return [begin, end];
};
const state = im => [...val(im), ...pos(im)];
const full = im => [...state(im), im.getmetadata()];
const identity = (im, o) => Array.isArray(o.mask)
  ? [im.getValue(), im.getmetadata()] : [im.getValue()];
const type = (im, s) => {
  for (const c of s) im.input(c);
  return im;
};
const meta = (l, e) => l.options.mask[l.entries.indexOf(e)];
const one = (l, e) => ({ ...l.options, mask: e.mask });
const shown = (l, e) => l.groups ? [e.text] : [e.text, meta(l, e)];
const whole = (l, e) => [...shown(l, e), e.data, true];
const read = (im, o) => [...identity(im, o), im.unmaskedValue, im.isComplete()];
const unique = (l, e) => l.distinct || l.entries.every(
  alt => alt === e || alt.data.length !== e.data.length
);
const set = (o, s) => new I(o).setValue(s);
const holds = "In cases a and b no typed character may get lost if some mask of the list holds them all.";
const loadRule = "for a whole value: display text or unmasked value. " + rules.complete + " " + holds;
const example = (l, e) => "setValue(" + str(e.text) + ")";
const select = (a, b = a) => " select(" + a + "," + b + ")";

function loads(l, e) {
  const o = l.options;
  const text = str(e.text);
  // Do not rank equally complete displays differing only by punctuation.
  if (l.separators) {
    check("2a", "unmask", o, "unmask(" + text + ")", I.unmask(e.text, o), e.data, loadRule);
    return;
  }
  const im = set(o, e.text);
  const ok = check("2a", "display", o, example(l, e), val(im), [e.text,e.data,true], loadRule);
  if (!l.groups && ok) check("1","metadata",o,example(l,e) + " getmetadata()", im.getmetadata(),meta(l,e),
    "Never out: text, events, completeness, metadata. They follow from the active mask.");
  check("2a", "format", o, "format(" + text + ")", I.format(e.text, o), e.text, loadRule);
  check("2a", "unmask", o, "unmask(" + text + ")", I.unmask(e.text, o), e.data, rules["1"]);
  check("2a", "isValid", o, "isValid(" + text + ")", I.isValid(e.text, o), true, rules["1"]);
  if (!unique(l, e)) {
    if (ok) positions(l,e,im);
    return;
  }
  const auto = { ...o, autoUnmask: true };
  const data = str(e.data);
  check("2a", "data", auto, "setValue(" + data + ")", val(set(auto, e.data)), [e.text,e.data,true], loadRule);
  check("2a", "format-data", auto, "format(" + data + ")", I.format(e.data, auto), e.text, loadRule);
  if (ok) {
    const saved = im.unmaskedValue;
    check("5", "reload", o, example(l, e) + " new.setValue(unmaskedValue=" + str(saved) + ")",
      set(o, saved).getValue(), e.text);
    positions(l,e,im);
  } else blocked++;
}

function prefixes(l) {
  const o = l.options;
  const pasted = new Map();
  const completed = new Map();
  const displays = new Set(l.entries.map(e => e.text));
  for (const [index,e] of l.entries.entries()) {
    const samples = new Set([e.text, e.data, e.text.replace(/[^a-z0-9]/gi, "")]);
    if (l.local) samples.add(l.local[index]);
    for (const s of samples) {
      const im = new I(o);
      for (let n = 1; n <= s.length; n++) {
        const prefix = s.slice(0, n);
        im.input(s[n - 1]);
        if (!pasted.has(prefix)) {
          const p = new I(o);
          p.setSelection(0, p.getValue().length);
          p.paste(prefix);
          pasted.set(prefix, identity(p, o));
          if (displays.has(prefix)) completed.set(prefix, p.isComplete());
          check("prefixes", s === e.text ? "shown" : s === e.data ? "data" : s === l.local?.[index] ? "local" : "compact",
            o, "type(" + str(prefix) + ") vs new.all.paste(" + str(prefix) + ")",
            identity(im, o), pasted.get(prefix));
          const letters = prefix.replace(/[^a-z0-9]/gi, "");
          if (letters && /[a-z0-9]$/i.test(prefix)) {
            const contains = new RegExp([...letters].join(".*"),"i");
            for (const [op,display] of [["type",im.getValue()],["all.paste",pasted.get(prefix)[0]]]) {
              check("3",op,o,op + "(" + str(prefix) + ") ordered letters/digits",
                contains.test(display) ? letters : display,letters,holds);
            }
          }
        }
      }
      // Extra fixed codes are possible. Require retention without picking
      // a winner among different readings of the same keystrokes.
      if (s === e.text) {
        for (const [op,display,done] of [["type",im.getValue(),im.isComplete()],["all.paste",pasted.get(s)[0],completed.get(s)]]) {
          const steps = op + "(" + str(s) + ")";
          check("complete",op,o,steps,done && !display.includes("_") ? true : [display,done], true,
            rules.complete + " " + holds);
        }
      }
    }
  }
}

function report() {
  let passed = 0;
  let total = 0;
  for (const [k, g] of results) {
    if (!g.total) continue;
    console.log(k + "  " + g.right + "/" + g.total + " right   " + rules[k]);
    if (g.kinds.size) console.log("  misses", Object.fromEntries(g.kinds));
    for (const e of g.examples.values()) console.log("  " + e.text);
    passed += g.right;
    total += g.total;
  }
  console.log(chosen.length + " lists | " + passed + "/" + total + " right | " +
    blocked + " unmet preconditions | " + ((performance.now() - started) / 1000).toFixed(2) + " s");
  if (passed < total && !process.exitCode) process.exitCode = 1;
}

function suite(l) {
  for (const e of l.entries) loads(l, e);
  prefixes(l);
  explicit(l);
  editing(l);
}

async function main() {
  for (const l of chosen) {
    current = l.name;
    try {
      vm.runInNewContext("suite(l)", { suite, l }, { timeout: 30000 });
    } catch (err) {
      console.log("ERROR", current, err.message);
      process.exitCode = 2;
    }
  }
  for (const [name,run] of [
    ["zip",safety], ["article",optionMatrix], ["clock",exclusions],
    ["zip",callbacks], ["order",timing]
  ]) {
    if (filter && filter !== name) continue;
    current = name;
    try {
      await run();
    } catch (err) {
      console.log("ERROR",name,run.name,err.message);
      process.exitCode = 2;
    }
  }
  report();
}

function explicit(l) {
  const o = l.options;
  const [first, second] = l.entries;
  function edit(e, a, b, op, result, sentence) {
    const steps = example(l, e) + select(a, b) + " " + (op === "916" ? 'type("916")' : op);
    const apply = opts => {
      const im = set(opts, e.text);
      im.setSelection(a, b);
      if (op === "delete" || op === "backspace") im[op]();
      else type(im, op);
      return im;
    };
    const got = apply(o);
    const oracle = apply(one(l, e));
    check("examples", l.name + "-" + op, o, steps, state(got),
      result === null ? state(oracle) : [result, ...state(oracle).slice(1)], sentence);
  }
  if (l.name === "alpine") {
    edit(first, 3, 3, "delete", null, "caret 3, Delete: exactly what the single mask does; never a different complete number.");
    edit(second, 10, 10, "backspace", null, "caret 10, Backspace: as the single mask.");
    edit(second, 4, 7, "916", "+7 (916) 923-28-93", "916 typed over 4..7: +7 (916) 923-28-93.");
    edit(second, 4, 7, "delete", "+7 (___) 923-28-93", "Cutting 4..7: +7 (___) 923-28-93.");
  }
  // Corrected with requirement 4: digits are data while a mask can hold them.
  if (l.name === "atlantic") {
    const us = ["+1 (44_) ___-____", first.mask, "44", false],
      data = "The digits are data. They are only read as a code if no mask can hold all of them as data.";
    for (const op of ["type", "paste"]) {
      const im = new I(o);
      if (op === "type") type(im, "44");
      else im.paste("44");
      check("2b", op, o, op + '("44")', read(im, o), us, data);
    }
    const number = "4155550132", im = new I(o);
    for (let n = 1; n <= number.length; n++) {
      im.input(number[n - 1]);
      const shown = "+1 (999) 999-9999".split("");
      let k = 0;
      for (let p = 4; p < shown.length; p++) if (shown[p] === "9") shown[p] = k < n ? number[k++] : "_";
      check("2b", "us-number", o, 'type("' + number.slice(0, n) + '")', im.getValue(), shown.join(""), data);
    }
    check("2b", "uk-number", o, 'type("447911123456")', type(new I(o), "447911123456").getValue(), "+44 7911 123456",
      "the typed 447911123456 ends as +44 7911 123456");
    check("2b", "plus", o, 'type("+44")', type(new I(o), "+44").getValue(), "+44 ____ ______", "an entered +44 selects the code at once.");
    for (const [start, end] of [["44", "+44 7911 123456"], ["+144", "+1 (447) 911-1234"]]) for (const echoed of [false, true]) {
      const field = type(new I(o), start), text = field.getValue();
      if (echoed) field.setValue(text, pos(field)[0]);
      type(field, "7911123456");
      check("history", echoed ? "fixed-vs-generated, written back" : "fixed-vs-generated", o,
        'type("' + start + '")' + (echoed ? " setValue(" + str(text) + ")" : "") + ' type("7911123456")', field.getValue(), end,
        "+1 (44 comes from 44 (may become +44 with later digits) or from +144 (may not).");
    }
    for (const op of ["type", "load"]) {
      const field = new I(o);
      if (op === "type") type(field, "447911123456"); else field.setValue("+44 7911 123456");
      field.backspace(); field.backspace();
      check("2b", "delete-end", o, op + '("447911123456") backspace backspace', field.getValue(), "+44 7911 1234__",
        "deleted at the end: … everything that remains stays at its place in its role");
    }
  }
  if (l.name === "zip" || l.name === "zip-group") {
    if (l.name === "zip") edit(second, 0, 3, "delete", "45___-6789", "cutting 0..3: 45___-6789.");
    for (const [a,b,op] of [[6,10,"delete"], [5,10,"backspace"], [10,10,"backspace×4"]]) {
      const im = set(o, second.text);
      im.setSelection(a, b);
      if (op.endsWith("4")) for (let i = 0; i < 4; i++) im.backspace();
      else im[op]();
      const steps = example(l, second) + select(a,b) + " " + op;
      if (check("complete", op, o, steps, read(im, o), whole(l, first),
        "12345-6789 with the last four digits deleted is 12345, complete, not 12345-____.")) {
        check("caret", "shorten", o, steps, pos(im), [5,5]);
      } else blocked++;
    }
    if (l.name === "zip") {
      const im = set(o, first.text);
      im.setSelection(1,1);
      im.input("5");
      const steps = example(l, first) + select(1) + ' input("5")';
      check("examples", "zip-insert", o, steps, val(im), ["15234-5___","152345",false],
        "12345, 5 typed after the 1: 15234-5___.");
      check("caret", "middle", o, steps, pos(im), [2,2]);
      for (const op of ["type", "paste"]) {
        const im = set(o, second.text);
        im.setSelection(0, second.text.length);
        if (op === "paste") im.paste(first.text);
        else type(im, first.text);
        check("2a", op + "-over", o, example(l,second) + " all." + op + "(" + str(first.text) + ")",
          read(im, o), whole(l, first), rules["2a"] + ". " + rules.complete);
      }
    }
  }
  if (l.name === "student" || l.name === "cross-vat") {
    const vat = l.name === "cross-vat";
    const im = set(o, first.text);
    const end = vat ? 2 : 0;
    im.setSelection(0, end);
    const keys = vat ? "BE" : "1";
    type(im, keys);
    const steps = example(l, first) + select(0,end) + " type(" + str(keys) + ")";
    if (check("3", l.name, o, steps, read(im,o), whole(l,second), vat
      ? "BE typed over the AT of AT12 12 12 gives BE12 121 2 (#2648)."
      : "1 typed in front of 12-1234-12 gives 11-21234-12 …")) {
      check("caret", l.name, o, steps, pos(im), vat ? [2,2] : [1,1]);
    } else blocked++;
  }
  if (l.name === "case-id") {
    for (const keys of ["ab123","AB123"]) {
      const im = type(new I(o), keys);
      const want = keys === "ab123" ? second : first;
      check("history", "case", o, "type(" + str(keys) + ")", read(im,o), whole(l,want));
    }
  }
  if (l.name === "us-tax") {
    // A raw string carries no evidence for either separator layout.
    const raw = first.data;
    check("4", "order", o, "setValue(" + str(raw) + ")", identity(set(o,raw),o), shown(l,first));
    const im = set(o,second.text);
    if (equal(identity(im,o), shown(l,second))) {
      im.setValue(raw);
      check("4", "active", o, example(l,second) + " setValue(" + str(raw) + ")",
        identity(im,o), shown(l,second));
    } else blocked++;
    for (const mask of [["99-9a","99-99"],["99-99","99-9a"]]) {
      const opts = {mask};
      check("4","fresh",opts,'type("123")',identity(type(new I(opts),"123"),opts),["12-3_",mask[0]]);
      const s = mask[1] === "99-99" ? "12-34" : "12-3K";
      const f = set(opts,s);
      if (check("2a","tie-setup",opts,"setValue(" + str(s) + ")",identity(f,opts),[s,mask[1]],loadRule)) {
        f.backspace();
        check("4","after-delete",opts,"setValue(" + str(s) + ") backspace",identity(f,opts),["12-3_",mask[1]]);
      } else blocked++;
    }
  }
}

// In these cases an incompatible first slot forces the question of a switch.
// All final states (including the unchanged selection on refusal) are explicit.
function safety() {
  const cases = [
    ["move", ["99-999", "aa999"], "12-345", true, 0, 0, "K"],
    ["role-data", ["a-999", "9-123"], "B-123", false, 0, 1, "8"],
    ["role-fixed", ["a-123-99", "9-999-99"], "B-123-45", false, 0, 1, "8"],
    ["loss", ["a-999", "9-99"], "B-123", false, 0, 1, "8"],
    ["gap", ["99-999", "aa-999"], "12-345", true, 0, 0, "K", ["K_-345","K345",false,1,1]],
    ["middle", ["99-999", "a9-999"], "12-345", false, 0, 1, "K", ["K2-345","K2345",true,1,1]],
    ["paste", ["99-999", "aa999"], "12-345", false, 0, 2, "AB", ["AB345","AB345",true,2,2]],
    ["paste-gap", ["999-999", "aa9999"], "123-345", true, 0, 2, "AB"]
  ];
  for (const [kind, mask, text, gap, a,b,keys,want] of cases) {
    const o = {mask};
    const im = set(o,text);
    let steps = "setValue(" + str(text) + ")";
    if (gap) {
      im.setSelection(0,text.indexOf("-"));
      im.delete();
      steps += select(0,text.indexOf("-")) + " delete";
    }
    const before = gap ? "_".repeat(text.indexOf("-")) + "-345" : text;
    if (!check("1","safety-setup",o,steps,identity(im,o),[before,mask[0]])) {
      blocked++;
      continue;
    }
    const op = kind.startsWith("paste") ? "paste" : "input";
    im.setSelection(a,b);
    const prev = full(im);
    im[op](keys);
    steps += select(a,b) + " " + op + "(" + str(keys) + ")";
    if (!want) {
      check("3", kind, o, steps, full(im), prev,
        rules["3"] + " If none can, the edit is refused and nothing changes.");
    } else if (equal(full(im),prev)) {
      // "May" does not mandate taking a legal candidate in a new example.
      // There is no post-switch caret to judge in this case.
      blocked++;
    } else if (check("2c",kind,o,steps,[...val(im),im.getmetadata()],[...want.slice(0,3),mask[1]],
        rules["2c"] + " " + rules["3"])) {
      check("caret",kind,o,steps,pos(im),want.slice(3));
    }
  }
  const o = {mask:["99999","99999-9999"]};
  for (const s of ["1234","12345-6","12345-678X"]) {
    check("2a","invalid",o,"isValid(" + str(s) + ")",I.isValid(s,o),false,rules["1"] + " " + rules["2a"]);
  }
}

function compareEdit(l, e, steps, im, single, kind, rule = "1") {
  const got = state(im);
  const want = state(single);
  if (!l.groups) {
    got.push(im.getmetadata());
    want.push(meta(l,e));
  }
  return check(rule, kind, l.options, steps, got, want);
}

// Walk every position of each unambiguous display. A replacement is only
// scored when it was accepted in place by the single mask. Fixed text
// and rejected inputs are covered separately.
function positions(l,e,field) {
  const o = l.options;
  const single = new I(one(l,e));
  const empty = single.getValue();
  single.setValue(e.text);
  let trace = example(l,e);
  for (let p=0;p<e.text.length;p++) {
    const old = e.text[p];
    if (!/[a-z0-9]/i.test(old) || empty[p] && empty[p] !== "_") continue;
    const c = /\d/.test(old) ? old === "3" ? "2" : "3" :
      /[a-z]/.test(old) ? old === "b" ? "c" : "b" : old === "B" ? "C" : "B";
    const before = single.getValue();
    single.setSelection(p,p+1);
    single.input(c);
    if (single.getValue() !== before.slice(0,p) + c + before.slice(p+1)) {
      if (single.getValue() !== before) break;
      continue;
    }
    field.setSelection(p,p+1);
    field.input(c);
    trace += " " + p + "=" + c;
    if (!check("2c","in-place",o,trace,state(field),state(single),rules["2c"] + " " + rules["1"])) break;
  }
}

// Independent edits from the same complete value. Leave tail shortening
// to cases with an explicit choice of the next mask.
function sweep(l, e) {
  const o = l.options;
  const target = one(l,e);
  const setup = example(l,e);
  if (!equal(read(set(o,e.text),o),whole(l,e))) {
    blocked++;
    return;
  }
  const length = e.text.length;
  for (let p = 0; p <= length; p++) {
    for (const op of ["delete", "backspace", "input", "paste"]) {
      const range = op === "input" || op === "paste";
      if (range && p === length) continue;
      if (op === "delete" && p === length - 1 || op === "backspace" && p === length) continue;
      const end = p + Number(range);
      const old = e.text[p];
      const c = /\d/.test(old) ? old === "8" ? "6" : "8" : old === "K" ? "M" : "K";
      if (range && !/[0-9a-z]/i.test(old)) continue;
      if (range && end === length) continue;
      const apply = f => {
        f.setSelection(p,end);
        if (range) f[op](c);
        else f[op]();
      };
      const b = set(target,e.text);
      apply(b);
      // Refusal opens 2c. Compare only known accepted in-place changes.
      if (range && (b.getValue()[p] !== c || b.getValue() !==
        e.text.slice(0,p) + c + e.text.slice(end))) continue;
      const a = set(o,e.text);
      apply(a);
      const steps = setup + select(p,end) + " " + op + (range ? "(" + str(c) + ")" : "");
      compareEdit(l,e,steps,a,b,op,range ? "2c" : "1");
    }
  }
}

function sequence(l,e) {
  const o = l.options;
  const im = set(o,e.text);
  const single = set(one(l,e),e.text);
  let steps = example(l,e);
  if (!equal(read(im,o), whole(l,e))) {
    blocked++;
    return;
  }
  let seed = 1749 + l.name.length;
  function pick(n) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  }
  // Keep a real untouched last digit. No operation is a tail edit.
  for (let n = 0; n < 18; n++) {
    const s = single.getValue();
    const places = Array.from(s.matchAll(/[0-9_]/g), m => m.index)
      .filter(p => p < s.length - 1);
    const p = places[pick(places.length)];
    const x = pick(4);
    const op = ["delete", "backspace", "input", "input"][x];
    const a = p + Number(x === 1);
    const b = p + Number(x !== 0);
    const args = x > 1 ? [String(pick(10))] : [];
    for (const f of [im,single]) {
      f.setSelection(a,b);
      f[op](...args);
    }
    steps += select(a,b) + " " + op + "(" + args.map(str).join() + ")";
    if (!compareEdit(l,e,steps,im,single,"random")) break;
    if (single.getValue().at(-1) === "_") break;
  }
}

// A run of tail edits across a length boundary with no ambiguous lengths.
function tail(l) {
  const o = l.options;
  const [short,long] = l.entries;
  let raw = short.data;
  let steps = example(l,short);
  const im = set(o,short.text);
  for (const c of "67<<829<0<<<7<") {
    if (c === "<") {
      im.backspace();
      raw = raw.slice(0,-1);
      steps += " backspace";
    } else {
      im.input(c);
      raw += c;
      steps += " input(" + str(c) + ")";
    }
    const active = raw.length === 5 ? short : long;
    const single = type(new I(one(l,active)),raw);
    if (!compareEdit(l,active,steps,im,single,"tail","2b")) break;
  }
}

function echo(l, keys) {
  const o = l.options;
  const im = new I(o);
  const control = new I(o);
  let steps = "";
  for (const [index,c] of [...keys].entries()) {
    im.input(c);
    control.input(c);
    steps += " input(" + str(c) + ")";
    const text = im.getValue();
    const p = im.getSelection().begin;
    if (index && !check("echo","next-key",o,steps + " vs type without writes",full(im),full(control))) break;
    const before = full(im);
    im.setValue(text,p);
    steps += " setValue(" + str(text) + "," + p + ")";
    if (!check("echo","after-key",o,steps,full(im),before)) break;
  }
}

function echoGap(l, e, a,b) {
  const o = l.options;
  const im = set(o,e.text);
  im.setSelection(a,b);
  im.delete();
  const single = set(one(l,e),e.text);
  single.setSelection(a,b);
  single.delete();
  compareEdit(l,e,example(l,e) + select(a,b) + " delete",im,single,"cut");
  const text = im.getValue();
  if (!text.includes("_") || im.getSelection().begin !== im.getSelection().end) {
    blocked++;
    return;
  }
  const p = im.getSelection().begin;
  const steps = example(l,e) + select(a,b) + " delete setValue(" + str(text) + "," + p + ")";
  const before = full(im);
  im.setValue(text,p);
  check("echo","gap",o,steps,full(im),before);
}

function editing(l) {
  const e = l.entries.at(-1);
  if (["zip","zip-group","student","alpine","article","fleet","clock","warehouse","serial","date-us","batch"].includes(l.name)) {
    sweep(l,e);
    if (l.name === "alpine") sweep(l,l.entries[0]);
  }
  if (["zip","zip-group","student","clock","date-us","article","policy","calendar","dispatch","shift","routing","duration","date-iso","sin","batch"].includes(l.name)) {
    sequence(l,e);
  }
  if (["zip","zip-group"].includes(l.name)) tail(l);
  if (["zip","zip-group","alpine","atlantic","case-id","article","batch","rack","br-plate","serial","clock","date-us"].includes(l.name)) {
    echo(l, l.name === "atlantic" ? "441234" : e.data);
    if (l.name !== "alpine" && l.name !== "atlantic") echoGap(l,e,0,2);
    else echoGap(l,e,4,7);
  }
}

const switches = [
  {insertMode:false}, {autoUnmask:true}, {jitMasking:true}, {placeholder:"~"},
  {clearIncomplete:true}, {showMaskOnFocus:false}, {greedy:true}, {casing:"upper"},
  {removeMaskOnSubmit:true}, {createEngine:false},
  {onBeforeMask: value => value.replace("!", "7")},
  {onUnMask: (m,u) => "id=" + u},
  {isComplete: buffer => buffer.at(-1) === "6"},
  {metadata:true}
];

function optionMatrix() {
  for (let i = 0; i < switches.length; i++) {
    for (let j = i; j < switches.length; j++) {
      const { metadata, ...extra } = {...switches[i], ...switches[j]};
      const masks = metadata ? ["aa/99","aa/99-99"] : ["aa-99","aa-99-99"];
      const mask = metadata ? masks.map((mask,id) => ({mask,id})) : masks;
      const o = {mask, ...extra};
      const s = "az" + (metadata ? "/" : "-") + (extra.onBeforeMask ? "!" : "7") + "4-56";
      const steps = "setValue(" + str(s) + ",3)";
      if (extra.createEngine === false) {
        compat(o,s,"disabled");
        continue;
      }
      const im = new I(o);
      const single = new I({...extra,mask:masks[1]});
      im.setValue(s,3);
      single.setValue(s,3);
      const compare = (kind, steps) => check("1",kind,o,steps,full(im),[...state(single), mask[1]]);
      compare("options-load",steps);
      for (const f of [im,single]) {
        f.setSelection(3,4);
        f.input("8");
      }
      compare("options-replace", steps + select(3,4) + ' input("8")');
      for (const f of [im,single]) {
        f.setSelection(0,1);
        f.delete();
      }
      compare("options-cut", steps + select(3,4) + ' input("8")' + select(0,1) + " delete");
      if (extra.insertMode === false) {
        for (const f of [im,single]) {
          f.setValue(s,3);
          f.input("6");
        }
        compare("overwrite",steps + ' input("6")');
      }
    }
  }
  const plain = {mask:["aa.99","aa.99.99"]};
  const tagged = {mask:plain.mask.map((mask,id) => ({mask,id}))};
  set(plain,"pq.12.34");
  check("1","metadata-cache",tagged,'first ' + str(plain) + ' setValue("pq.12.34") then new tagged setValue("pq.12.34") getmetadata()',
    set(tagged,"pq.12.34").getmetadata(),tagged.mask[1]);
}

// The ONLY compatibility oracle is the specified .13 release. Run the
// transcript independently with each constructor, even when grading .13.
function compat(o,s,kind) {
  const steps = [
    ["type",s],["setSelection",0,1],["input","4"],["backspace"],
    ["delete"],["setValue",s,1],["paste","1"]
  ];
  const a = new I(o);
  const b = new base(o);
  let trace = "";
  for (const [op,...args] of steps) {
    trace += " " + op + "(" + args.map(str).join() + ")";
    for (const im of [a,b]) {
      if (op === "type") type(im,args[0]);
      else im[op](...args);
    }
    check("scope",kind,o,trace,full(a),full(b),kind === "disabled"
      ? "createEngine: false does the same for every field." : rules.scope);
  }
  for (const op of ["format","isValid","unmask"]) {
    check("scope",kind,o,op + "(" + str(s) + ")",I[op](s,o),base[op](s,o));
  }
}

function exclusions() {
  const mask = ["99","999-99"];
  for (const extra of [
    {keepStatic:false}, {numericInput:true}, {isRTL:true}, {repeat:"*"},
    {preValidation: () => true}, {postValidation: (b,p,c,result) => result},
    {onBeforeWrite: () => undefined}
  ]) compat({mask,...extra},"12345",Object.keys(extra)[0]);
  for (const [mask,s] of [
    ["a|9","Q"], ["(0|15)","15"], ["(USD|EUR)","EUR"], [["USD","EUR"],"USD"],
    [["99","USD"],"12"], ["(99)|(USD)","12"], [["(a|9)9","99-99"],"A4"],
    ["((a|9)9)|(99-99)","A4"], [["9{*}","aa"],"123"], [["*{+}","99"],"K56"]
  ]) compat({mask},s,"syntax");
  compat({regex:"[A-Z]{2}|[0-9]{3}"},"123","regex");
  const time = {
    mask: "(A9|2B):C9",
    definitions: {
      A: {validator:"[0-1]"}, B: {validator:"[0-3]"}, C: {validator:"[0-5]"}
    }
  };
  for (const [keys,want] of [["2400","20:0_"],["056","05:__"]]) {
    compat(time,keys,"time");
    check("examples","time",time,"type(" + str(keys) + ")",type(new I(time),keys).getValue(),want,
      'typing 2400 gives 20:0_, 056 gives 05:__.');
  }
}

async function callbacks() {
  for (const mask of [["99999","99999-9999"],"(99999)|(99999-9999)"]) {
    const log = [];
    const o = {mask, onKeyValidation: (key, result) => log.push([key, !!result])};
    const im = new I(o);
    let steps = "";
    for (const c of "12345x67") {
      steps += " input(" + str(c) + ")";
      im.input(c);
      await delay(5);
      check("callbacks","onKeyValidation",o,steps,log.splice(0),[[c, c !== "x"]]);
    }
    im.paste("89");
    await delay(5);
    check("callbacks","paste-keys",o,steps + ' paste("89")',log.splice(0),[],rules.callbacks);
  }
  const log = [];
  const mask = ["99","99-99","99-99-99"];
  const o = {
    mask,
    onBeforeMask: s => (log.push(["before",s]), s),
    onBeforePaste: s => (log.push(["paste",s]), s),
    onUnMask: (m,u) => (log.push(["unmask",m,u]), u)
  };
  for (const op of ["paste","setValue","format","unmask","isValid"]) {
    const s = "12-34";
    const run = opts => {
      log.length = 0;
      if (op === "paste") {
        const p = new I(opts);
        p.setSelection(0,p.getValue().length);
        p.paste(s);
      } else if (op === "setValue") new I(opts).setValue(s);
      else I[op](s,opts);
      return log.splice(0);
    };
    check("callbacks",op,o,(op === "paste" ? "all." : "") + op + "(" + str(s) + ")",run(o),run({...o,mask:mask[1]}));
  }
  const custom = {mask, isComplete: b => (log.push(b.join("")), false)};
  const f = set(custom,"12-34");
  log.length = 0;
  const done = f.isComplete();
  check("callbacks","isComplete",custom,'setValue("12-34") clearLog isComplete()',[done,log.splice(0)],[false,["12-34"]]);
  const observer = {
    mask,
    isComplete: b => (log.push(b.join("")), !b.includes("_")),
    oncomplete: () => log.push("complete"),
    onincomplete: () => log.push("incomplete"),
    oncleared: () => log.push("cleared")
  };
  const observe = async opts => {
    log.length = 0;
    const im = set(opts,"12-34");
    im.setSelection(0,1);
    im.input("5");
    im.isComplete();
    await delay(5);
    return log.splice(0);
  };
  const permitted = await observe({...observer,mask:mask[1]});
  const actual = await observe(observer);
  // The single field can legitimately consult isComplete more than once.
  // No callback may see an extra candidate's buffer or event.
  const extra = actual.filter(value => {
    const i = permitted.indexOf(value);
    if (i < 0) return true;
    permitted.splice(i,1);
    return false;
  });
  check("callbacks","trial",observer,'setValue("12-34") select(0,1) input("5") isComplete() extra calls',extra,[]);

  // The second entry cannot accept the untouched initial letter. Its
  // customer validator must never see this interior replacement digit.
  const seen = [];
  const guard = {
    mask: ["a9-99","9Q-99"],
    definitions: {Q: {validator: c => (seen.push(c), /^[0-9]$/.test(c))}}
  };
  const im = set(guard,"K1-23");
  seen.length = 0;
  im.setSelection(1,2);
  im.input("8");
  check("validators","incompatible",guard,'setValue("K1-23") clearLog select(1,2) input("8") Q calls for "8"',
    seen.filter(c => c === "8"), []);
  const valid = {
    mask:["Q9-99","aa-99"],
    definitions:{Q:{validator:c => (seen.push(c),/^[1-4]$/.test(c))}}
  };
  for (const [s,want] of [["32-10",true],["52-10",false]]) {
    seen.length = 0;
    const result = I.isValid(s,valid);
    check("validators","customer",valid,"isValid(" + str(s) + ") and Q saw " + s[0],
      [result,seen.includes(s[0])],[want,true],"The options that decide what a mask accepts. " + rules.validators);
  }
}

function timing() {
  const mask = Array.from({length:200}, (_,i) =>
    String.fromCharCode(81 + Math.floor(i / 20), 66 + i % 20) + "-9999");
  const o = {mask};
  const s = "QB-4721";
  const label = {mask:'200 codes QB..ZU in rows of 20 (B..U) + "-9999"'};
  const operations = {
    load: C => new C(o).setValue(s).getValue(),
    format: C => C.format(s,o),
    type: C => type(new C(o),s).getValue()
  };
  for (const [name,fn] of Object.entries(operations)) {
    const measure = C => {
      const t = performance.now();
      fn(C);
      return performance.now() - t;
    };
    const steps = name + "(" + str(s) + ")";
    const late = "ZH-4721";
    const lateDisplay = name === "load" ? set(o,late).getValue() :
      name === "format" ? I.format(late,o) : type(new I(o),late).getValue();
    check("2a","late-" + name,label,name + "(" + str(late) + ")",lateDisplay,late,holds);
    const got = fn(I);
    const reference = fn(base);
    if (!check("2a","long-" + name,label,steps,got,s,holds)) continue;
    if (reference !== s) {
      console.log("Timing reference could not complete", steps);
      blocked++;
      continue;
    }
    const times = [];
    for (let i=0;i<9;i++) {
      // With the reference itself there is one build and one sample.
      const pair = I === base ? Array(2).fill(measure(base)) :
        i % 2 ? [measure(base),measure(I)].reverse() : [measure(I),measure(base)];
      times.push(pair);
    }
    const median = numbers => numbers.sort((a,b) => a-b)[4];
    const ms = [0,1].map(j => median(times.map(pair => pair[j])));
    console.log("200",name,"median ms build/r15",ms.map(t => t.toFixed(2)).join("/"));
    check("6",name,label,steps + " median of nine (ms)",ms[0] <= ms[1] ? true : ms[0].toFixed(3),
      ms[0] <= ms[1] ? true : "<= " + ms[1].toFixed(3));
  }
}
main();
