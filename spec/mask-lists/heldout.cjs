// Realistic lists of masks that were not used while the engine was written.
//   node heldout.cjs <build> <build> [values per mask]
// Every value is typed, pasted, set and formatted; right means: the field shows it.
const [first, second, count = "40"] = process.argv.slice(2);
const builds = [first, second].map((name) => {
  const loaded = require("./bundle.cjs")(name);
  return loaded.default ?? loaded;
});

const LISTS = {
  "cards, generic first": ["9999 9999 9999 9999", "\\3\\499 999999 99999", "\\3\\799 999999 99999"],
  "cards, specific first": ["\\3\\499 999999 99999", "\\3\\799 999999 99999", "9999 9999 9999 9999"],
  "Baltic phones": ["+370 999 99999", "+371 99 999 999", "+372 9999 9999"],
  "Nordic phones": ["+45 99 99 99 99", "+46 99 999 99 99", "+47 999 99 999", "+358 99 999 9999"],
  "UK and Ireland": ["+44 9999 999999", "+353 99 999 9999"],
  "Germany, mobile and Berlin": ["+4\\9 15\\9 99999999", "+4\\9 30 99999999"],
  "Brazil, mobile and landline": ["(99) 9999-9999", "(99) 99999-9999"],
  "Brazil with and without code": ["+55 (99) 99999-9999", "(99) 99999-9999"],
  "CPF and CNPJ": ["999.999.999-99", "99.999.999/9999-99"],
  "US ZIP": ["99999", "99999-9999"],
  "UK postcodes": ["A9 9AA", "A99 9AA", "AA9 9AA", "AA99 9AA", "A9A 9AA", "AA9A 9AA"],
  "Canada and US postal codes": ["A9A 9A9", "99999"],
  "Ukrainian plates": ["AA 9999 AA", "99 999-99 AA"],
  "invoice and order numbers": ["INV-999999", "ORD-9999-99", "INT-99/999"],
  "times": ["99:99", "99:99:99"],
  "IBAN prefixes": ["DE99 9999 9999 9999 9999 99", "UA99 999999 9999999999999", "PL99 9999 9999 9999"],
  "IPv4 ports": ["10.0.0.99:9999", "10.0.1.99:9999"],
  "VAT numbers": ["DE999999999", "FR99999999999", "ATU99999999", "BE0999999999"]
};
const slots = { 9: "0123456789", A: "ABCDEFGHJKLMNPRSTVWXYZ" };
const options = (mask) => ({ mask, definitions: { A: { validator: "[A-Za-z]", casing: "upper" } } });
// letters of the fixed text must not act as slots
const escape = (mask) => mask.replace(/INV|ORD|INT|DE(?=9)|UA(?=9)|PL(?=9)|FR(?=9)|ATU|BE/g, (code) => [...code].map((c) => `\\${c}`).join(""));

let seed = 20261230;
const random = (n) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * n);
};
const valueFor = (mask) => {
  let text = "";
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === "\\") text += mask[++i];
    else text += slots[mask[i]] ? slots[mask[i]][random(slots[mask[i]].length)] : mask[i];
  }
  return text;
};
const plain = (text) => text.replace(/[^0-9A-Z]/g, "");
const WAYS = {
  typed: (Inputmask, o, value) => {
    const field = new Inputmask(o);
    for (const c of value) field.input(c);
    return field.getValue();
  },
  "typed without separators": (Inputmask, o, value) => WAYS.typed(Inputmask, o, plain(value)),
  pasted: (Inputmask, o, value) => new Inputmask(o).setSelection(0, 99).paste(value).getValue(),
  "pasted without separators": (Inputmask, o, value) => WAYS.pasted(Inputmask, o, plain(value)),
  formatted: (Inputmask, o, value) => Inputmask.format(value, o),
  "last 3 retyped": (Inputmask, o, value) => {
    const field = new Inputmask(o);
    for (const c of value) field.input(c);
    field.backspace().backspace().backspace();
    for (const c of plain(value).slice(-3)) field.input(c);
    return field.getValue();
  }
};

const total = [0, 0];
let values = 0;
for (const [name, list] of Object.entries(LISTS)) {
  const o = options(list.map(escape)), right = [0, 0], examples = [];
  let n = 0;
  for (const mask of o.mask)
    for (let i = 0; i < +count; i++) {
      const value = valueFor(mask);
      for (const [way, run] of Object.entries(WAYS)) {
        const results = builds.map((Inputmask) => {
          try {
            return run(Inputmask, o, value);
          } catch (e) {
            return `throws ${e.message}`;
          }
        });
        n++;
        results.forEach((result, b) => (right[b] += result === value));
        if (results[1] !== value && results[0] === value && examples.length < 2 && !examples.some((e) => e.includes(way)))
          examples.push(`      ${way}: ${value}  ${second} shows ${results[1]}`);
      }
    }
  values += n;
  right.forEach((r, b) => (total[b] += r));
  console.log(`${name.padEnd(30)} ${first} ${((right[0] / n) * 100).toFixed(1).padStart(5)} %   ${second} ${((right[1] / n) * 100).toFixed(1).padStart(5)} %`);
  for (const line of examples) console.log(line);
}
console.log(`\nall ${values}: ${first} ${((total[0] / values) * 100).toFixed(1)} %, ${second} ${((total[1] / values) * 100).toFixed(1)} %`);
