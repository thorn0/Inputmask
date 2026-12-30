// A complete value, stored unmasked and loaded again, must keep its characters. node roundtrip.cjs <build> ... Uses the lists of heldout.cjs and more phone lists.
const fs = require("node:fs"), path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "heldout.cjs"), "utf8");
const LISTS = {
  ...new Function(`return {${source.slice(source.indexOf("const LISTS = {") + 15, source.indexOf("\n};"))}}`)(),
  "+41 / +7": ["+41 99 999 99 99", "+7 (999) 999-99-99"], "+7 / +41": ["+7 (999) 999-99-99", "+41 99 999 99 99"],
  "+49 / +43 / +41": ["+4\\9 999 9999999", "+43 999 9999999", "+41 99 999 99 99"], "+1 / +44": ["+1 (999) 999-9999", "+44 9999 999999"],
  "+7 / +375 / +380": ["+7 (999) 999-99-99", "+375 (99) 999-99-99", "+380 (99) 999-99-99"], "+380 / +48 / +7": ["+380 (99) 999-99-99", "+48 999 999 999", "+7 (999) 999-99-99"]
};
const slots = { 9: "0123456789", A: "ABCDEFGHJKLMNPRSTVWXYZ" };
const escape = (mask) => mask.replace(/INV|ORD|INT|DE(?=9)|UA(?=9)|PL(?=9)|FR(?=9)|ATU|BE/g, (code) => [...code].map((c) => `\\${c}`).join(""));
for (const name of process.argv.slice(2)) {
  const loaded = require("./bundle.cjs")(name), Inputmask = loaded.default ?? loaded;
  let seed = 7, total = 0, lost = 0;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const perList = [];
  for (const [title, masks] of Object.entries(LISTS)) {
    const options = { mask: masks.map(escape), definitions: { A: { validator: "[A-Za-z]", casing: "upper" } } };
    let bad = 0, example = "";
    for (const mask of options.mask) for (let i = 0; i < 60; i++) {
      const stored = [...mask.replace(/\\./g, "")].filter((c) => slots[c]).map((c) => slots[c][random(slots[c].length)]).join("");
      const field = new Inputmask(options);
      field.setValue(stored);
      total++;
      if (field.unmaskedvalue() !== stored || !field.isComplete()) { bad++; lost++; example ||= `${stored} -> ${field.getValue()} = ${field.unmaskedvalue()}`; }
    }
    if (bad) perList.push(`     ${title}: ${bad} of ${60 * masks.length}, e.g. ${example}`);
  }
  console.log(`${name}: ${lost} of ${total} stored values changed or incomplete\n${perList.join("\n")}`);
}
