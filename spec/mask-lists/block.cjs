const T = process.argv.slice(2), L = T.map((t) => { const m = require("./bundle.cjs")(t); return m.default ?? m; });
const run = (o, f, want) => console.log(want.padEnd(22), L.map((I, w) => { let v; try { v = f(I, o); } catch (e) { v = "throws " + e.name; } return `${T[w]}: ${v === want ? "ok" : v}`; }).join(" | "));
const type = (t) => (I, o) => { const i = new I(o); for (const c of t) i.input(c); return i.getValue(); };
run({ mask: ["+33 9 99 99 99 99", "+32 999 99 99 99"] }, type("+32 475 12 34 56"), "+32 475 12 34 56");
run({ mask: ["+31 6 99999999", "+31 20 9999999", "+31 30 9999999"], jitMasking: true }, (I, o) => I.format("+31 30 2345678", o), "+31 30 2345678");
run({ mask: ["+31 6 99999999", "+31 20 9999999", "+31 30 9999999"] }, type("+31 30 2345678"), "+31 30 2345678");
run({ mask: ["999-9999", "(999) 999-9999"], postValidation(b, p, c, r) { if (!r) throw new Error("x"); } }, (I, o) => { const i = new I(o); i.input("555"); try { i.input("-"); } catch {} i.input("0123"); return i.getValue(); }, "555-0123");
for (const [m, t] of [[["+1 (999) 999-9999", "+44 9999 999999"], "+44 7911 123456"], [["+44 9999 999999", "+41 99 999 99 99"], "+41 79 123 45 67"], [["+380 (99) 999-99-99", "+48 999 999 999"], "+48 387 347 614"], [["+7 (999) 999-99-99", "+375 (99) 999-99-99"], "+375 (29) 123-45-67"], [["+90 999 999 99 99", "+994 99 999 99 99"], "+994 50 123 45 67"], [["+351 999 999 999", "+34 999 999 999"], "+34 612 345 678"]]) run({ mask: m }, type(t), t);
