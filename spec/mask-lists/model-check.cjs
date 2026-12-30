// Run node model-check.cjs BUILD [values per mask] [seed].
const { Field } = require("./rules-model.cjs");
const name = process.argv[2], count = +(process.argv[3] ?? 3);
const mod = require("./bundle.cjs")(name);
const Inputmask = mod.default ?? mod;
let seed = +(process.argv[4] ?? 3719);
const pick = s => s[(seed = seed * 48271 % 2147483647) % s.length];
const lists = [
  ["+1 (999) 999-9999","+44 9999 999999"],
  ["+41 99 999 99 99","+7 (999) 999-99-99"],
  ["+44 9999 999999","+41 99 999 99 99"],
  ["+31 6 99999999","+31 20 9999999","+31 30 9999999"],
  ["+380 99 999 99 99","+375 99 999 99 99","+48 999 999 999"],
  ["+370 999 99999","+371 99 999 999","+372 9999 9999"],
  ["+32 45 9999999","+32 4 299 99 99"],
  ["+1 999 999","+380 999 9999"],
  ["+55-99-9999-9999","+55-99-99999-9999"],
  ["(99) 9999-9999","(99) 9-9999-9999"],
  ["+55 (99) 99999-9999","(99) 99999-9999"],
  ["+4\\9 15\\9 99999999","+4\\9 30 99999999"],
  ["+7 (999) 999-99-99","+375 (99) 999-99-99"],
  ["99999","99999-9999"],
  ["A9A 9A9","99999"],
  ["A9 9AA","AA9 9AA","AA99 9AA","A9A 9AA","AA9A 9AA"],
  ["99999[-9999]","A9A 9A9"],
  ["999.999.999-99","99.999.999/9999-99"],
  ["99-9999999","999-99-9999"],
  ["9999999999","999999999999"],
  ["\\D\\E999999999","\\F\\R99999999999","\\B\\E0999999999","\\A\\T\\U99999999"],
  ["AA 9999 AA","99 999-99 AA"],
  ["AA-999-AA","9999-AA-99"],
  ["AA99 AAA","A999 AAA"],
  ["99/99/9999","9999-99-99"],
  ["99.99.99","99.99.9999"],
  ["9999-99","9999-99-99"],
  ["99:99","99:99:99"],
  ["9999 9999 9999 9999","\\3\\499 999999 99999","\\3\\799 999999 99999"],
  ["\\3\\799 999999 99999","9999 9999 9999 9999"],
  ["\\I\\N\\V-999999","\\O\\R\\D-9999-99","\\I\\N\\T-99/999"],
  ["10.0.0.99:9999","10.0.1.99:9999"],
  ["19999","299999"],
  ["1-999","9999"],
  ["99-9999-99","99-99999-99"],
  ["99-12-9","99-12-99"],
  ["99-1-9","99.2.9"],
  ["19-199","29-199","39-1999"],
  ["+1 242 999-9999","+1 246 999-9999"],
  ["+31 6 99999999","+31 30 9999999"],
  ["+44 (0) 20 9999 9999","+44 (0) 161 999 9999"],
  ["INV-US-9999","INV-UK-9999"],
  ["aaa-9999-*","01-16149999999999999999-9","E00*************"],
  ["AB12-999","AB34-999"],
  ["\\AB12-9999","\\AB34-9999"],
  ["99-EC00-****","99-ED12-****"],
  ["99-UK-1-999","99-US-2-9999"],
  ["AA-01-99-B-99","AA-01-99-C-999"]

];
const letters = "BCDEFGHJKLMNPRSTUVWXYZ", digits = "012345678";
for (let i=0; i<16; ++i) {
  const code = () => pick(letters) + pick(digits) + pick(digits);
  const stem = pick(["+1 ", "99-", "AA-", "", code()+"-"]);
  lists.push(Array.from({length:3}, () => stem + code() + pick(["-9999","-****","-99-12-99","-AA-999"])));
}
const summary = {};
function compare(group, mask, input, step, ref, actual) {
  const totals = summary[group] ??= {steps:0, differences:0};
  ++totals.steps;
  const chosen = mask.includes(actual.maskset.mask) ? actual.maskset.mask : actual.getmetadata();
  // The model stops at the first empty slot. Compare the visible prefix,
  // the selected entry and completeness after every single operation.
  const got = [mask.indexOf(chosen), actual.getValue().split("_")[0], actual.isComplete()];
  const want = [ref.now.m.i, ref.text, !!ref.now.complete];
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    if (++totals.differences <= +(process.env.EXAMPLES ?? 5))
      console.log(JSON.stringify({group,mask,input,step,want,got}));
  }
}
let values = 0;
for (const mask of lists) {
  const generator = new Field(mask);
  for (const {t} of generator.masks) for (let i=0; i<count; ++i) {
    let text = "", data = "";
    for (const token of t) {
      if (token.fix !== undefined) text += token.fix;
      else {
        const c = pick(token.re.test("1") ? "0123456789" + (token.re.test("B") ? letters : "") : letters);
        text += c; data += c;
      }
    }
    ++values;
    const compact = text.replace(/[^\p{L}\p{N}]/gu,"");
    for (const input of new Set([text,compact,data])) {
      const ref = new Field(mask), actual = new Inputmask({mask});
      let step = 0;
      for (const c of input) {
        ref.type(c); actual.input(c);
        compare("typed",mask,input,++step,ref,actual);
      }
      for (let k=1;k<=3;k++) {
        ref.backspace(); actual.backspace();
        compare("backspace",mask,input,k,ref,actual);
      }
      ref.load(input,false); actual.setValue(input);
      compare("reload",mask,input,0,ref,actual);
    }
    for (const input of new Set([text,compact,data])) for (const autoUnmask of [false,true]) {
      const ref = new Field(mask), actual = new Inputmask({mask,autoUnmask});
      ref.load(input,autoUnmask); actual.setValue(input);
      compare(autoUnmask?"auto":"load",mask,input,0,ref,actual);
    }
  }
}
console.log(name, lists.length,"lists",values,"values",JSON.stringify(summary));
