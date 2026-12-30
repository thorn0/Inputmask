// What the choice of a mask has to know and give back, as pass/fail. node in-out-check.cjs <build> ...
const path = require("path");
const C = ["+1 (999) 999-9999", "+44 9999 999999"], Z = ["99999", "99999-9999"], P = ["+41 99 999 99 99", "+7 (999) 999-99-99"], U = { U: { validator: "[A-Za-z]", casing: "upper" } };
(async () => { for (const b of process.argv.slice(2)) {
  const m = require("./bundle.cjs")(b), I = m.default ?? m, bad = []; let n = 0;
  const type = (o, t, i = new I(o)) => { for (const c of t) i.input(c); return i; };
  const is = (name, f, want) => { n++; let v; try { v = f(); } catch (e) { v = "throws " + e.message.slice(0, 50); } if (v !== want) bad.push(`${name}: ${v}, wanted ${want}`); };
  is("44 typed, then the rest", () => type({ mask: C }, "449457150578").getValue(), "+44 9457 150578");
  is("+144 typed (the same text), then the rest", () => type({ mask: C }, "+1449457150578").getValue(), "+1 (449) 457-1505");
  is("44 typed, text written back, then the rest", () => { const i = type({ mask: C }, "44"); i.setValue(i.getValue()); return type(0, "9457150578", i).getValue(); }, "+44 9457 150578");
  is("letter upper-cased by the mask it leaves", () => type({ mask: ["U-9", "aa9"], definitions: U }, "ab1").getValue(), "ab1");
  is("text with a gap written back", () => { const i = new I({ mask: P }); i.setValue("+7 (410) 923-28-93"); i.setSelection(4, 7).delete(); i.setValue(i.getValue()); return i.getValue(); }, "+7 (___) 923-28-93");
  is("+4 of the ZIP deleted one by one", () => { const i = new I({ mask: Z }); i.setValue("12345-6789"); for (let k = 0; k < 4; k++) i.backspace(); return `${i.getValue()} ${i.isComplete()}`; }, "12345 true");
  is("metadata follows the mask", () => ["1449", "449457150578"].map((t) => type({ mask: [{ mask: C[0], metadata: "US" }, { mask: C[1], metadata: "UK" }] }, t).getmetadata()?.metadata).join(), "US,UK");
  for (const t of ["449457150578", "+449457150578", "1449457150"]) is(`caret behind each typed character of ${t}`, () => { const i = new I({ mask: C }), off = []; for (const c of t) { i.input(c); if (c === "+") continue; const at = i.getSelection().begin, before = i.getValue().slice(0, at).replace(/[^\d+]+$/, ""); if (before.slice(-1) !== c) off.push(`${c} in ${i.getValue()} at ${at}`); } return off.join("; ") || "ok"; }, "ok");
  const calls = []; type({ mask: Z, onKeyValidation: (k, ok) => calls.push(k + (ok ? "+" : "-")) }, "23x"); await new Promise((r) => setTimeout(r, 30));
  is("onKeyValidation once per key, without a page", () => calls.join(), "2+,3+,x-");
  console.log(`${b}: ${n - bad.length} of ${n} right${bad.map((x) => "\n   " + x).join("")}`);
} })();
