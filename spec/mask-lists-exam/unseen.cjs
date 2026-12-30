// Lists the engine was never tuned on. Complete random values, entered in four ways. node unseen.cjs <build> ...
// Not to be given to Codex: once it has seen them they are worthless as a check.
const lists = {
  "Balkans": ["+381 99 999 9999", "+385 99 999 999[9]", "+387 99 999 999", "+386 99 999 999"],
  "Baltics": ["+370 999 99999", "+371 99 999 999", "+372 9999 999[9]"],
  "Gulf": ["+971 99 999 9999", "+966 99 999 9999", "+974 9999 9999", "+973 9999 9999"],
  "Asia": ["+81 99-9999-9999", "+82 99-9999-9999", "+86 999 9999 9999", "+852 9999 9999", "+886 999 999 999"],
  "Latin America": ["+52 99 9999 9999", "+54 9 99 9999-9999", "+55 (99) 99999-9999", "+56 9 9999 9999", "+57 999 999 9999"],
  "Africa": ["+27 99 999 9999", "+20 999 999 9999", "+212 999-999999", "+234 999 999 9999"],
  "local or international": ["09 9999 9999", "+61 9 9999 9999", "1300 999 999", "13 99 99"],
  "postal codes": ["99999", "99999-9999", "A9A 9A9", "9999 AA"],
  "tax numbers": ["99-9999999", "999-99-9999", "9999999999", "AA999999A"],
  "plates": ["AA-999-AA", "AAA 9999", "9AAA999", "AA 99999"],
  "tickets": ["TKT-99999", "REQ-99999", "INC9999999", "CHG9999999"],
  "accounts": ["40-99999-9", "41-9999-99", "4-999-999"],
  "sizes": ["9 x 9", "99 x 99", "999 x 999"],
  "times": ["99:99", "99:99:99", "9 h 99"]
};
let s = 20261230;
const rnd = (n) => (s = (s * 48271) % 2147483647) % n;
const fill = (mask) => mask.replace(/\[(.*?)\]/g, (_, x) => (rnd(2) ? x : "")).replace(/[9A]/g, (c) => (c === "9" ? String(rnd(10)) : String.fromCharCode(65 + rnd(26))));
const work = [];
for (const [name, mask] of Object.entries(lists)) for (const own of mask) for (let i = 0; i < Number(process.env.N ?? 12); i++) {
  // The fixed 9s and As of a code don't occur in these lists except as slots.
  work.push({ name, mask, own, text: fill(own) });
}
const ways = {
  "pasted text": (I, o, t) => new I(o).paste(t).getValue(),
  "typed text": (I, o, t) => { const f = new I(o); for (const c of t) f.input(c); return f.getValue(); },
  "typed, no punctuation": (I, o, t) => { const f = new I(o); for (const c of t.replace(/[^0-9A-Z]/g, "")) f.input(c); return f.getValue(); },
  // Without its code a value can fit several masks of a list, so only its characters count.
  "stored and loaded, no character lost": (I, o, t) => { const stored = new I(o).setValue(t).unmaskedvalue(), f = new I(o).setValue(stored); return f.unmaskedvalue() === stored && f.isComplete() ? t : `${stored} shown as ${f.getValue()}`; }
};
const builds = process.argv.slice(2), table = {};
for (const build of builds) {
  const loaded = require("./bundle.cjs")(build), I = loaded.default ?? loaded;
  for (const { name, mask, own, text } of work) for (const [way, run] of Object.entries(ways)) {
    let got; try { got = run(I, { mask }, text); } catch (e) { got = `throws ${e.message.slice(0, 40)}`; }
    const cell = ((table[way] ??= {})[build] ??= { n: 0, ok: 0, eg: {} });
    cell.n++;
    if (got === text) cell.ok++;
    else ((cell.eg[name] ??= { n: 0, first: `${text} -> ${got}` }).n++);
  }
}
for (const [way, cells] of Object.entries(table)) {
  console.log(way);
  for (const [build, c] of Object.entries(cells)) console.log(`   ${build.padEnd(6)} ${c.ok} of ${c.n} right (${((100 * c.ok) / c.n).toFixed(1)} %)`);
  const last = cells[builds.at(-1)];
  for (const [name, e] of Object.entries(last.eg)) console.log(`          ${builds.at(-1)} wrong: ${name} ${e.n}x, e.g. ${e.first}`);
}
