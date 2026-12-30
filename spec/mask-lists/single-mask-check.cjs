/* Run node single-mask-check.cjs BUILD [seed] [runs].
   The two walks have independent seeds so a divergence cannot change the next trial. */
const bundle = require("./bundle.cjs")(process.argv[2]);
const Inputmask = bundle.default ?? bundle;
const initial = Number(process.argv[3] ?? 412), runs = Number(process.argv[4] ?? 12);
const examples = [
  [["+1 (999) 999-9999", "+44 9999 999999"], "+1 (415) 555-0132"],
  [["+41 99 999 99 99", "+7 (999) 999-99-99"], "+7 (410) 923-28-93"],
  [["+44 9999 999999", "+1 (999) 999-9999"], "+44 7911 123456"],
  [["+380 99 999 9999", "+48 999 999 999"], "+48 315 017 551"],
  [["+33 9 99 99 99 99", "+32 999 99 99 99"], "+32 475 18 20 69"],
  [["(99) 9999-9999", "(99) 99999-9999"], "(21) 91234-5678"],
  [["+31 6 99999999", "+31 20 9999999"], "+31 20 1234567"],
  [["999 9999", "(999) 999 9999"], "553 9631"],
  [["999.999.999-99", "99.999.999/9999-99"], "12.345.678/0001-95"],
  [["99-9999999", "999-99-9999"], "123-45-6789"],
  [["9999999999", "999999999999"], "2468012356"],
  [["\\D\\E999999999", "\\F\\R99999999999"], "DE123456789"],
  [["AA-999-AA", "9999-AA-99"], "1234-BD-56"],
  [["AA 9999 AA", "99 999-99 AA"], "AC 8273 DE", { casing: "upper" }],
  [["AA99 AAA", "A999 AAA"], "X712 WER"],
  [["AA-999", "999-AA"], "AB-123", { insertMode: false }],
  [["99/99/9999", "9999-99-99"], "2024-10-16"],
  [["99.99.99", "99.99.9999"], "01.04.2022", { insertMode: false }],
  [["9999-99", "9999-99-99"], "2026-05"],
  [["99:99", "99:99:99"], "13:18:59", { jitMasking: true }],
  [["9999 9999 9999 9999", "\\3\\499 999999 99999"], "4011 2888 8888 1881"],
  [["\\3\\799 999999 99999", "9999 9999 9999 9999"], "3712 345678 90123"],
  [["99999", "99999-9999"], "12345"],
  [["99999", "99999-9999"], "12345-6789"],
  [["A9A 9A9", "99999"], "K1A 0B1"],
  [["AA9 9AA", "A9A 9AA", "AA99 9AA"], "SW12 3AB"],
  [["99999[-9999]", "A9A 9A9"], "11223-4499"],
  [["9999 [AA]", "999 99"], "1453 AB"],
  [["aa[-99]", "99[-aa]"], "ab-32", { casing: "lower" }],
  [["99-99", "999-99"], "123-45", { jitMasking: true }],
  [["99:99[:99]", "99/99"], "08:38:41", { greedy: true }],
  [["9{1,3}.9{1,3}", "9999"], "127.45"],
  [["xx-999", "999-xx"], "AB-123", { definitions: {
    x: { validator: (c, ms, p) => /[a-z]/i.test(c) && (!p || !!ms.validPositions[p - 1]), casing: "upper" }
  } }],
  [["V99-99", "99-V99"], "53-865", { definitions: {
    V: { validator: c => /[1-9]/.test(c) }
  } }]
];
const view = f => JSON.stringify([f.getValue(), f.getSelection(), f.unmaskedvalue(), f.isComplete()]);
const positions = f => f.maskset.validPositions.map(v => v && [v.input, !!v.match.static, !!v.generatedInput]);
const active = (f, masks) => masks.indexOf(f.maskset.mask) !== -1
  ? f.maskset.mask : f.getmetadata()?.mask ?? f.getmetadata();
function apply(f, [op, b, e, chars]) {
  f.setSelection(b, e);
  if (op === "paste") f.paste(chars);
  else if (op === "type" || op === "replace") f.input(chars);
  else f.delete(op === "backspace" ? op : "delete");
}
for (const walk of ["single", "safe"]) {
  let steps = 0, errors = 0, changes = 0;
  const counts = {};
  for (const [index, [masks, text, opts]] of examples.entries()) {
    for (let run = 0; run < runs; ++run) {
      let seed = initial + index * 1097 + run * 173 + (walk === "safe" ? 931 : 0);
      const rnd = n => (seed = seed * 48271 % 2147483647) % n;
      const pick = a => a[rnd(a.length)];
      const history = [];
      function fail(...details) {
        if (++errors <= Number(process.env.EXAMPLES ?? 8))
          console.log(JSON.stringify([walk, text, run, history, ...details]));
      }
      try {
        const make = mask => new Inputmask({ ...opts, mask }).setValue(text);
        const field = make(masks);
        const ref = make(masks.find(m => make(m).getValue() === text) ?? masks[0]);
        if (walk === "single" && view(field) !== view(ref)) {
          fail("load", view(field), view(ref));
          continue;
        }
        for (let i = 0; i < 18; ++i) {
          const old = positions(field), mask = active(field, masks);
          const n = field.getValue().length;
          let last = old.length;
          while (last && (!old[last-1] || old[last-1][1])) --last;
          // Keep a data slot beyond the edit in the comparison walk.
          const limit = walk === "single" ? Math.min(n, last - 1) : n;
          if (limit < 1) break;
          const op = pick(["type", "delete", "backspace", "cut", "paste", "replace"]);
          const b = rnd(limit + (walk === "safe")), e = ["cut", "replace"].includes(op) || (op === "paste" && rnd(2))
            ? Math.min(limit, b + 1 + rnd(4)) : b;
          if (walk === "single" && op === "delete" && !old.slice(b, last - 1).some(v => v && !v[1])) continue;
          const chars = Array.from({length: op === "paste" ? 1 + rnd(4) : 1}, () => pick("0123589zB- ")).join("");
          const edit = [op, b, e, chars];
          history.push(edit);
          ++steps;
          counts[op] = (counts[op] || 0) + 1;
          const before = view(field.setSelection(b, e));
          apply(field, edit);
          const after = view(field), next = positions(field);
          const changed = active(field, masks) !== mask;
          if (walk === "single") {
            apply(ref, edit);
            if (after === view(ref)) continue;
            if (changed && ["type","paste","replace"].includes(op) && before === view(ref)) ++changes;
            else fail(before, after, view(ref));
            break;
          }
          // Requirement 3 concerns takeovers. An edit within a single mask
          // may legitimately shift data, as checked in the other walk.
          if (!changed) continue;
          ++changes;
          let start = b, end = e;
          if (b === e && op === "backspace") {
            while (start && old[start - 1]?.[1]) --start;
            if (start) --start;
          } else if (b === e && (op === "delete" || op === "cut")) {
            while (old[end]?.[1]) ++end;
            ++end;
          }
          const gap = Array.from({length:next.length}, (_, p) => !next[p] && next.slice(p+1).some(Boolean)).some(Boolean);
          const whole = !start && end >= last;
          const deleting = ["cut", "backspace", "delete"].includes(op);
          const tail = !deleting && !Array.from({length:last}, (_, p) => !old[p]).some(Boolean) && end >= last && (b === e || op === "cut");
          const significant = v => v && !v[2] && (!v[1] || /[\p{L}\p{N}]/u.test(v[0]));
          const want = old.map((v,p) => significant(v) && (p < start || p >= end) ? v : null);
          if (whole) continue;
          const have = next.filter(significant);
          let at = 0;
          const lost = want.some((v,p) => {
            if (!v) return false;
            if (gap || deleting) return !next[p] || next[p][0] !== v[0] || next[p][1] !== v[1] || next[p][2];
            while (at < have.length) {
              const [c, fixed] = have[at++];
              if (v[0].toLowerCase() === c.toLowerCase() && (tail || fixed === v[1])) return false;
            }
            return true;
          });
          if (lost) { fail(mask, before, after, want, next); break; }
        }
      } catch (e) { fail(e.stack); }
    }
  }
  console.log(process.argv[2], walk, examples.length, "lists", steps, "steps", changes, "switches", errors, "errors", counts);
}

// Compare every prefix of the display, the data and both versions without
// separators. Vary the digits too, especially the first digits of local numbers.
let steps = 0, errors = 0, seed = initial;
for (const [mask, text, opts] of examples) {
  const make = () => new Inputmask({ ...opts, mask });
  const ref = mask.map(m => new Inputmask({...opts, mask:m}).setValue(text)).find(f => f.getValue() === text);
  const data = ref?.unmaskedvalue() ?? text;
  const values = new Set([text, data]);
  // Drop the leading fixed code but keep all the subscriber separators.
  const first = ref?.maskset.validPositions.findIndex(v => v && !v.match.static);
  if (first > 0) values.add(text.slice(first));
  for (const value of [text,data]) {
    const compact = value.replace(/[^a-z0-9]/gi,"");
    values.add(compact);
    values.add(compact.replace(/\d/g, () => (seed = seed * 48271 % 2147483647) % 10));
  }
  for (const value of values) {
    const typed = make();
    let prefix = "";
    for (const c of value) {
      prefix += c;
      steps++;
      try {
        typed.input(c);
        const pasted = make().setSelection(0, 999).paste(prefix);
        const chosen = f => JSON.stringify([active(f, mask), f.getValue()]);
        if (chosen(typed) === chosen(pasted)) continue;
        if (++errors <= Number(process.env.EXAMPLES ?? 8))
          console.log(JSON.stringify([mask, prefix, chosen(typed), chosen(pasted)]));
      } catch (e) {
        if (++errors <= Number(process.env.EXAMPLES ?? 8)) console.log(e.stack);
      }
    }
  }
}
console.log(process.argv[2], "prefix", steps, "steps", errors, "errors");
