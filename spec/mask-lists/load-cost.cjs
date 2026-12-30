// What loading a value costs in a list of 200 phone masks. node load-cost.cjs <build> ...
const masks = [];
for (let code = 1; masks.length < 200; code += 4) masks.push(`+${[...String(code)].map((c) => (c === "9" ? "\\9" : c)).join("")} (999) 999-99-99`);
const values = { "complete, with code": "+37 (916) 123-45-67", "complete, unmasked": "9161234567", "loses its first digit": "3712345678", "partial, with plus": "+37 (916) 12", "partial digits": "37916", "garbage": "abc" };
for (const name of process.argv.slice(2)) {
  const loaded = require("./bundle.cjs")(name), Inputmask = loaded.default ?? loaded;
  const field = new Inputmask({ mask: masks });
  for (let i = 0; i < 3; i++) field.setValue("+37 (916) 123-45-67");
  console.log(name);
  for (const [title, value] of Object.entries(values)) {
    const times = [];
    for (let i = 0; i < 9; i++) { const t = process.hrtime.bigint(); field.setValue(value); times.push(Number(process.hrtime.bigint() - t) / 1e6); }
    times.sort((a, b) => a - b);
    console.log(`   ${title.padEnd(24)} ${times[4].toFixed(1).padStart(7)} ms   ${field.getValue()}`);
  }
}
