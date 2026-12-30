// Compare a list with its chosen entry.
// node middle-edits.cjs build [original|extended|three|random|old] [seed]
// "old" forces createEngine: false. Default runs all four checks.
const path = require("path");
const m = require("./bundle.cjs")(process.argv[2]);
const I = m.default ?? m, mode = process.argv[3], old = mode === "old";
const original = [
  [["+41 99 999 99 99", "+7 (999) 999-99-99"], 1, "+7 (410) 923-28-93"],
  [["+41 99 999 99 99", "+7 (999) 999-99-99"], 0, "+41 79 123 45 67"],
  [["99999", "99999-9999"], 1, "12345-6789"],
  [["99999", "99999-9999"], 0, "12345"],
  [["999.999.999-99", "99.999.999/9999-99"], 0, "123.456.789-09"],
  [["999.999.999-99", "99.999.999/9999-99"], 1, "12.345.678/0001-95"],
  [["99/99/9999", "9999-99-99"], 0, "12/31/2026"],
  [["99/99/9999", "9999-99-99"], 1, "2026-12-31"],
  [["AA-999", "999-AA"], 0, "AB-123"]
];
const extra = [
  [["+1 (999) 999-9999", "+44 9999 999999"], 1, "+44 7911 123456"],
  [["+32 999 99 99 99", "+33 9 99 99 99 99"], 0, "+32 475 12 34 56"],
  [["+380 (99) 999-99-99", "+48 999 999 999", "+7 (999) 999-99-99"], 0, "+380 (67) 123-45-67"],
  [["+45 99 99 99 99", "+46 99 999 99 99", "+47 999 99 999"], 2, "+47 986 54 321"],
  [["+4\\9 30 99999999", "+4\\9 15\\9 99999999"], 0, "+49 30 12345678"],
  [["(99) 9999-9999", "(99) 99999-9999"], 1, "(11) 98765-4321"],
  [["99-9999999", "999-99-9999"], 1, "123-45-6789"],
  [["\\D\\E999999999", "\\F\\R99999999999"], 0, "DE123456789"],
  [["9999999999", "999999999999"], 1, "123456789012"],
  [["AA 9999 AA", "99 999-99 AA"], 0, "BC 0123 DE", { casing: "upper" }],
  [["AA-999-AA", "9999-AA-99"], 1, "1234-AB-56"],
  [["AA99 AAA", "A999 AAA"], 0, "AB12 XYZ"],
  [["9999/99/99", "99.99.9999"], 1, "31.12.2026"],
  [["99:99", "99:99:99"], 1, "18:29:30"],
  [["9999-99", "9999-99-99"], 1, "2026-12-31"],
  [["9999 9999 9999 9999", "\\3\\499 999999 99999"], 0, "4111 2345 6789 0123"],
  [["\\3\\799 999999 99999", "9999 9999 9999 9999"], 0, "3712 345678 90123"],
  [["A9A 9A9", "99999"], 0, "K1A 0B1"],
  [["AA9 9AA", "AA99 9AA", "A9A 9AA"], 1, "AB12 3CD"],
  [["99999[-9999]", "A9A 9A9"], 0, "12345-6789"],
  [["9{1,3}.9{1,3}", "9999"], 0, "127.45"],
  [["99-99", "999-99"], 1, "123-45", { jitMasking: true }],
  [["xx-999", "999-xx"], 0, "AB-123", {
    definitions: { x: { validator: (ch, ms, p) => /[a-z]/i.test(ch) && (!p || !!ms.validPositions[p - 1]), casing: "upper" } }
  }]
];
const all = [...original, ...extra];
const cases = [...extra, ...all.map(([m, i, s, o]) => [m, i, s, { ...o, insertMode: false }])];
function make(mask, text, o, list) {
  // Enable overwrite for the edit. Starting in overwrite mode can change
  // the loaded card number in the reference field before the first edit.
  const im = new I({ mask, ...o, insertMode: true, ...(list && old ? { createEngine: false } : {}) }).setValue(text);
  im.opts.insertMode = o?.insertMode ?? true;
  return im;
}
const view = (im) => [im.getValue(), im.getSelection().begin, im.getSelection().end];
const initial = Number(process.argv[4] ?? 4157);
let seed = initial;
function rnd(n) {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
}
const pick = (arr) => arr[rnd(arr.length)];
function act(im, [b, e, op, ch]) {
  im.setSelection(b, e);
  if (op === "type") im.input(ch);
  else if (op === "paste") im.paste(ch);
  else im.delete(op);
  return view(im);
}
function compare(name, lists, triples) {
  const sum = {}, errors = [];
  let trial = 0;
  for (const [mask, index, text, o] of lists) {
    function run(first) {
      seed = initial + 7907 * trial++;
      const history = [];
      let list, single;
      try {
        list = make(mask, text, o, true);
        single = make(mask[index], text, o);
        for (let i = 0; i < (triples ? 3 : 1); i++) {
          const n = single.getValue().length;
          const b = rnd(n + 1), e = rnd(2) ? Math.min(n, b + 1 + rnd(4)) : b;
          const step = first ?? [b, e, pick(["delete", "backspace", "type"]), pick("5x2")];
          history.push(step);
          const [start, end, op] = step;
          const before = view(single.setSelection(start, end));
          const right = act(single, step), left = act(list, step);
          const group = (op === "type" ? "type" : "remove") + (start === end ? "" : " selection");
          const r = sum[group] ??= { total: 0, text: 0, both: 0, refused: 0 };
          r.total++;
          if (left[0] === right[0]) r.text++;
          if (String(left) === String(right)) r.both++;
          else {
            // A rejected insertion can select a larger entry. The reference
            // is no longer the chosen mask, so don't compare subsequent edits.
            if (op === "type" && String(before) === String(right)) r.refused++;
            else errors.push([text, o, history, left, right]);
            break;
          }
        }
      } catch (e) {
        sum.throws = (sum.throws ?? 0) + 1;
        errors.push([text, o, history, e.stack]);
      }
    }
    if (triples) for (let i = 0; i < 30; i++) run();
    else for (let b = 0; b <= text.length; b++) {
      for (let e = b; e <= Math.min(text.length, b + 4); e++) {
        for (const op of b === e ? ["backspace", "delete", "type"] : ["delete", "type"])
          run([b, e, op, "5"]);
      }
    }
  }
  report(name, sum, errors);
}
function report(name, sum, errors) {
  console.log(process.argv[2], name, JSON.stringify(sum), "errors", errors.length);
  for (const item of errors.slice(0, Number(process.env.EXAMPLES ?? 12))) console.log(JSON.stringify(item));
}

// Follow actual input positions, including explicit fixed codes. A digit
// still on screen as part of the template cannot stand in for lost data.
function random() {
  seed = initial;
  const errors = [], sum = {};
  for (const [mask, , text, o] of all) {
    for (let run = 0; run < 10; run++) {
      const history = [];
      let im;
      try {
        im = make(mask, text, o, true);
        for (let i = 0; i < 25; i++) {
          const before = im.getValue(), n = before.length;
          const op = pick(["type", "delete", "backspace", "cut", "paste", "replace"]);
          const b = rnd(n + 1), e = op === "cut" || op === "replace" || (op === "paste" && rnd(2))
            ? Math.min(n, b + 1 + rnd(5)) : b;
          const chars = Array.from({ length: op === "paste" ? 1 + rnd(5) : 1 }, () => pick("02356789AB- ")).join("");
          const step = [b, e, op === "cut" ? "delete" : op === "replace" ? "type" : op, chars];
          history.push(step);
          // For collapsed deletion the single-mask editor targets the nearest
          // slot in that direction, possibly crossing a literal separator.
          const vp = im.maskset.validPositions;
          const fixed = (p) => vp[p]?.match.static ?? (!!before[p] && /[^a-z0-9_]/i.test(before[p]));
          let start = b, end = e;
          if (b === e && step[2] === "backspace") {
            while (start && fixed(start - 1)) start--;
            if (start) start--;
          } else if (b === e && step[2] === "delete") {
            while (end < n && fixed(end)) end++;
            end++;
          }
          // The regular editor can shift data across a generated separator.
          // Check the two roles independently, in order. JIT hides empty
          // slots so the visible string need not line up with the mask.
          let data = "", literals = "";
          vp.forEach((v, p) => {
            if (!v || v.generatedInput || (p >= start && p < end)) return;
            if (v.match.static) literals += v.input;
            else data += v.input;
          });
          const [after] = act(im, step);
          const next = im.maskset.validPositions;
          const slots = next.filter(v => v && !v.match.static).map(v => v.input).join("");
          const fixedText = [...after].filter((ch, p) => next[p]?.match.static ??
            (ch !== "_" && !o?.jitMasking)).join("");
          const includesAll = (have, want) => {
            let i = 0;
            for (const c of have) if (c === want[i]) i++;
            return i === want.length;
          };
          const codes = o?.jitMasking ? next.filter(v => v?.match.static).map(v => v.input).join("") : fixedText;
          sum[op] = (sum[op] ?? 0) + 1;
          if (!includesAll(slots, data) || !includesAll(codes, literals))
            errors.push([text, before, step, after, {data, slots, literals, codes}, history.slice()]);
        }
      } catch (e) {
        sum.throws = (sum.throws ?? 0) + 1;
        errors.push([text, history, e.stack]);
      }
    }
  }
  report("random", sum, errors);
}
if (!mode || old || mode === "original") compare("original", original);
if (!mode || mode === "extended") compare("extended", cases);
if (!mode || mode === "three") compare("three", [...original, ...cases], true);
if (!mode || mode === "random") random();
