// The rules model against builds on the exam's lists: complete values typed key by key, with and without punctuation, then 3x Backspace. node model-vs-builds.cjs <build> ...
const { Field } = require("../mask-lists/rules-model.cjs"), lists = require("./lists.cjs");
const simple = lists.filter((l) => Array.isArray(l.options.mask) && Object.keys(l.options).every((k) => ["mask", "autoUnmask"].includes(k)) && l.options.mask.every((m) => typeof m === "string" && !/[{}|A&#]|\[[^\]]*\[|\([^)]*\[/.test(m.replace(/\\./g, "")))).map((l) => ({ name: l.name, masks: l.options.mask, o: l.options }));
let s = 77; const rnd = (n) => (s = (s * 48271) % 2147483647) % n;
const fill = (m) => m.replace(/\\(.)|\[(.*?)\]/g, (x, e, i) => (e ? "\u0001" + e.charCodeAt(0) + "\u0002" : rnd(2) ? i : "")).replace(/\u0001(\d+)\u0002|[9a*]/g, (x, e) => (e ? String.fromCharCode(e) : x === "a" ? String.fromCharCode(97 + rnd(26)) : String(rnd(10))));
const trim = (t) => t.split("_")[0].replace(/[^\p{L}\p{N}]+$/u, "");
console.log(simple.length, "simple lists of the exam");
for (const build of process.argv.slice(2)) {
  const l0 = require("./bundle.cjs")(build), I = l0.default ?? l0; s = 77;
  const n = {}, eg = {};
  for (const l of simple) for (const own of l.masks) for (let i = 0; i < 6; i++) {
    const text = fill(own);
    for (const [way, keys] of [["typed", text], ["no punctuation", text.replace(/[^\p{L}\p{N}]/gu, "")]]) {
      const f = new I({ ...l.o, mask: l.masks }), m = new Field(l.masks); let where = "typing";
      const look = () => { const a = trim(f._valueGet?.() ?? f.getValue()), b = trim(m.text), c = (n[`${way}, ${where}`] ??= [0, 0]); c[0]++; if (a === b || (!/[\p{L}\p{N}]/u.test(b) )) c[1]++; else (eg[`${way}, ${where}`] ??= {})[l.name] ??= `${JSON.stringify(l.masks).slice(0, 90)} ${keys}: ${a} | model ${b}`; return a === b; };
      let ok = true; for (const c of keys) { f.input(c); m.type(c); if (!(ok = look())) break; }
      where = "Backspace"; if (ok) for (let k = 0; k < 3; k++) { f.backspace(); m.backspace(); if (!look()) break; }
    }
  }
  console.log(`== ${build}: ` + Object.entries(n).map(([k, [a, b]]) => `${k} ${b}/${a}`).join("; "));
  for (const [k, e] of Object.entries(eg)) for (const [name, t] of Object.entries(e).slice(0, 5)) console.log(`   ${k} | ${name}: ${t}`);
}
