// The rules for choosing a mask as a small model, independent of every build. node rules-model.cjs
// It only covers typing at the end, Backspace at the end and loading, for masks made of fixed text and the slots 9, A, a, * and [optional] ends. Checks the rules against known cases before anybody builds them.
const word = /[\p{L}\p{N}]/u, slot = { 9: /\d/, a: /[a-z]/i, A: /[a-z]/i, "*": /[a-z0-9]/i };
const parse = (m) => { const t = []; for (let i = 0; i < m.length; i++) { if (m[i] === "\\") t.push({ fix: m[++i] }); else if (slot[m[i]]) t.push({ re: slot[m[i]] }); else t.push({ fix: m[i] }); } return t; };
const variants = (m) => (m.includes("[") ? [m.replace(/\[.*?\]/g, ""), m.replace(/[[\]]/g, "")] : [m]).map(parse);
// All readings of the entered characters in one mask. A fixed part (everything between two slots) is entered from the start of one of
// its groups of letters and digits to its end, or not at all; only the last one may still be unfinished. `part`: a code with letters was
// left after its letters (E of E00), or one of digits if an entered separator behind it is in its place that way; the mask adds the rest.
function readings(t, keys) {
  const out = [], first = t.findIndex((x) => x.re), isWord = (q) => t[q]?.fix !== undefined && word.test(t[q].fix);
  const nextWord = (q) => { while (t[q]?.fix !== undefined && !isWord(q)) q++; return isWord(q) ? q : -1; };
  (function go(k, p, begun, place, part) { // begun: a fixed part was begun, so its next letter or digit has to follow
    if (k === keys.length) return (part !== "digits" || keys.some((c, i) => !word.test(c) && place[i] > first)) && out.push(finish(t, keys, place, first, part));
    const c = keys[k], due = begun ? nextWord(p) : -1;
    if (!word.test(c)) {
      let q = p; while (t[q]?.fix !== undefined && t[q].fix !== c && !(begun && isWord(q))) q++;
      if (t[q]?.fix === c) go(k + 1, q + 1, begun || c === "+", [...place, q], part); else if (c !== "+") go(k + 1, p, begun, [...place, -1], part);
      return;
    }
    let slotAt = p; while (t[slotAt]?.fix !== undefined) slotAt++;
    if (due >= 0) {
      if (t[due].fix.toUpperCase() === c.toUpperCase()) return go(k + 1, due + 1, true, [...place, due], part);
      let from = due; while (t[from - 1]?.fix !== undefined) from--;
      const text = (a, b) => t.slice(a, b).map((x) => x.fix).join("");
      if (isWord(place.at(-1)) && !/\p{L}/u.test(text(due, slotAt)) && t[slotAt]?.re.test(c)) go(k + 1, slotAt + 1, false, [...place, slotAt], /\p{L}/u.test(text(from, due)) ? "letters" : "digits");
      return;
    }
    for (let q = p; q < slotAt; q++) if (isWord(q) && (q === p || !isWord(q - 1)) && t[q].fix.toUpperCase() === c.toUpperCase()) go(k + 1, q + 1, true, [...place, q], part);
    if (t[slotAt]?.re.test(c)) go(k + 1, slotAt + 1, false, [...place, slotAt], part);
  })(0, 0, false, [], false);
  return out;
}
function finish(t, keys, place, first, part) {
  const last = Math.max(-1, ...place), used = new Map(place.map((q, k) => [q, keys[k]])), begin = Math.min(...place.filter((q) => q >= 0));
  const code = place.some((q) => q >= 0 && q < first && (word.test(t[q].fix) || t[q].fix === "+"));
  let filled = 0, inner = 0, text = "", shown = "";
  for (let i = 0; i <= last || t[i]?.fix !== undefined; i++) {
    const c = t[i].fix ?? used.get(i); text += c; if (!word.test(c)) continue;
    if (!used.has(i) && (i <= last || (i < first && !code))) { filled++; if (i > begin && i <= last) inner++; }
    if (i <= last || i < first) shown += c;
  }
  return { place, dropped: place.filter((q) => q < 0).length, filled, inner, text, shown, code, part, complete: !t.slice(last + 1).some((x) => x.re) };
}
class Field {
  constructor(masks) { this.masks = masks.flatMap((m, i) => variants(m).map((t) => ({ t, i }))); this.keys = []; this.now = { m: this.masks[0], code: false }; }
  all(keys) { const all = this.masks.flatMap((m) => readings(m.t, keys).map((r) => ({ ...r, m }))), whole = all.filter((r) => !r.part); return whole.some((r) => !r.dropped) ? whole : all; }
  pick(list, order) { let best; for (const r of list) { if (!best) { best = r; continue; } for (const f of order) { const d = Number(f(r)) - Number(f(best)); if (d) { if (d > 0) best = r; break; } } } return best; }
  take(keys, r) { if (!r) return false; this.keys = keys; this.now = r; return true; }
  type(c) {
    const keys = [...this.keys, c], same = (r) => r.m === this.now.m && r.code === this.now.code;
    // A separator that has no place is ignored. A takeover never loses an entered one.
    let list = this.all(keys).filter((r) => !r.dropped); if (!word.test(c) && !list.length) return false;
    return this.take(keys, this.pick(list, [(r) => r.complete && (!r.filled || (same(r) && !r.inner)), same, (r) => !r.inner, (r) => r.complete, (r) => !r.filled, (r) => r.code === this.now.code, (r) => -r.m.i]));
  }
  load(text, data) {
    const keys = [...text].filter((c) => c !== "_"), list = this.all(keys);
    const r = this.pick(list, [(r) => data && r.complete && !r.code, (r) => r.complete && r.text === text, (r) => -r.dropped, (r) => r.complete && !r.filled, (r) => r.complete, (r) => !r.code, (r) => r.m === this.now.m, (r) => -r.m.i]);
    if (!r) return false; const shown = [...r.text]; const again = this.all(shown).find((x) => x.m === r.m && x.text === r.text && (x.code || !this.all(shown).some((y) => y.m === r.m && y.code)));
    return this.take(shown, again ?? r); // what a load shows counts as entered
  }
  backspace() {
    let keys = this.keys.slice(0, -1); while (keys.length && !word.test(keys.at(-1)) && keys.at(-1) !== "+") keys = keys.slice(0, -1);
    if (!keys.length) { this.keys = []; this.now = { m: this.now.m, code: false }; return; }
    const plain = finish(this.now.m.t, keys, this.now.place.slice(0, keys.length), this.now.m.t.findIndex((x) => x.re), this.now.part);
    this.take(keys, this.pick(this.all(keys).filter((r) => r.shown === plain.shown), [(r) => -r.dropped, (r) => r.complete, (r) => r.m === this.now.m && r.code === this.now.code, (r) => !r.inner, (r) => -r.m.i]));
  }
  get text() { return this.now.text ?? ""; }
}
module.exports = { Field };
if (require.main === module) {
  const C = ["+1 (999) 999-9999", "+44 9999 999999"], P = ["+41 99 999 99 99", "+7 (999) 999-99-99"], Z = ["99999", "99999-9999"], B = ["+55-99-9999-9999", "+55-99-99999-9999"];
  const cases = [
    [C, "4155550132", "+1 (415) 555-0132"], [C, "44", "+1 (44"], [C, "4435551234", "+1 (443) 555-1234"], [C, "447911123456", "+44 7911 123456"], [C, "+4479", "+44 79"], [C, "+144", "+1 (44"], [C, "14155550132", "+1 (415) 555-0132"], [C, "+4479 11123456", "+44 7911 123456"],
    [C, "447911123456<<", "+44 7911 1234"], [P, "791234567", "+41 79 123 45 67"], [P, "79123456789", "+7 (912) 345-67-89"], [P, "9123456789", "+7 (912) 345-67-89"], [P, "41791234567", "+41 79 123 45 67"],
    [Z, "123456", "12345-6"], [Z, "123456789<<<<", "12345"], [Z, "12345", "12345"], [B, "12123451234<", "+55-12-1234-5123"], [["(99) 9999-9999", "(99) 9-9999-9999"], "12123412345<", "(12) 1234-1234"],
    [["9999 9999 9999 9999", "\\3\\499 999999 99999"], "3412345678901", "3412 3456 7890 1"], [["9999 9999 9999 9999", "\\3\\499 999999 99999"], "341234567890123", "3412 345678 90123"],
    [["aaa-9999-*", "01-16149999999999999999-9", "E00*************"], "abc-1234-xyz", "abc-1234-x"], [["+1 999 999", "+380 999 9999"], "1654321", "+1 654 321"], [["99-9999-99", "99-99999-99"], "121234123", "12-12341-23"],
    // from the existing tests
    [["+31 6 99999999", "+31 99 9999999"], "131998553", "+31 13 1998553"], [["+31 6 99999999", "+31 99 9999999"], "319987654", "+31 31 9987654"], [["+31 6 99999999", "+31 99 9999999"], "31123456789", "+31 12 3456789"], [["12-99", "12-999"], "123", "12-123"], [["12-99", "12-999"], "134", "12-134"],
    [["99-12-9", "99-12-99"], "3014", "30-12-14"], [["99-12-9", "99-12-99"], "30124", "30-12-4"], [["19-199", "29-199", "39-1999"], "26112", "26-112"], [["+41 99 999 99 99", "+44 9999 999999"], "449457150578", "+44 9457 150578"], [["+380 99 999 99 99", "+375 99 999 99 99"], "375291234567", "+375 29 123 45 67"], [["+380 99 999 99 99", "+375 99 999 99 99"], "391234567", "+380 39 123 45 67"],
    [["+420 999 999 999", "+421 999 999 999"], "421905123456", "+421 905 123 456"], [["+380 (99) 999-99-99", "+48 999 999 999"], "380307204167", "+380 (30) 720-41-67"], [["99-1-9", "99.2.9"], "3812", "38-1-2"], [["/99", "//9"], "//2", "//2"], [["+380 99 999", "+48 999 999"], "84 816", "+380 84 816"], [["+380 99 999", "+48 999 999"], " 84 816", "+380 84 816"], [["+380 99 999", "+48 999 999"], "84  816", "+380 84 816"],
    [["+1 999-9999", "+1 (999) 999-9999"], "12125550123", "+1 (212) 555-0123"], [["+31 6 99999999", "+31 30 9999999"], "301234567", "+31 30 1234567"], [["+44 9999 999999", "+45 99-99-99-99"], "4512-34-56-78", "+45 12-34-56-78"], [["8 999 99", "+7 999 99"], "+740540", "+7 405 40"], [["+33 9 99 99 99 99", "+32 999 99 99 99"], "+32 475 12 34 56", "+32 475 12 34 56"], [["INV-US-9999", "INV-UK-9999"], "UK1234", "INV-UK-1234"],
    [["aaa-9999-*", "01-16149999999999999999-9", "E00*************"], "EABC123DEF456D", "E00ABC123DEF456D"], [["aaa-9999-*", "01-16149999999999999999-9", "E00*************"], "etest1234567890", "E00test123456789"],
    [["AB12-999", "AB34-999"], "AB345", "AB34-5"], [["AB12-999", "AB34-999"], "AB5", "AB12-5"], [["+1 \\242 999-9999", "+1 \\246 999-9999"], "12465550101", "+1 246 555-0101"], [["+1 \\242 999-9999", "+1 \\246 999-9999"], "2465550101", "+1 246 555-0101"], [C, "41555501329", "+1 (415) 555-0132"],
    [["aaa-9999-*", "01-16149999999999999999-9", "E00*************"], "09999999999999999-9", "01-16149999999999999999-9"], [["10.0.2.9", "10.0.2.99"], "24", "10.0.2.24"], [["+44 9999 999999", "+1 (999) 999-9999"], "41234567890", "+44 4123 456789"]
  ];
  let bad = 0; const trim = (s) => s.replace(/[^\p{L}\p{N}]+$/u, "");
  for (const [m, keys, want] of cases) { const f = new Field(m); for (const c of keys) c === "<" ? f.backspace() : f.type(c); if (trim(f.text) !== want) { bad++; console.log(`   ${JSON.stringify(m)} ${keys}: ${f.text}, wanted ${want}`); } }
  for (const [m, v, data, then, want] of [[P, "7012345678", false, "", "+7 (701) 234-56-78"], [P, "7912345678", true, "<", "+7 (791) 234-56-7"], [P, "7912345678", true, "9", "+7 (791) 234-56-78"], [C, "4494571505", false, "", "+1 (449) 457-1505"], [C, "+44 7911 123456", false, "<<", "+44 7911 1234"], [Z, "12345-6789", false, "<<<<", "12345"], [C, "447911123456", false, "", "+44 7911 123456"]]) { const f = new Field(m); f.load(v, data); for (const c of then) c === "<" ? f.backspace() : f.type(c); if (trim(f.text) !== want) { bad++; console.log(`   load ${v} ${then}: ${f.text}, wanted ${want}`); } }
  console.log(`rules: ${bad} of ${cases.length + 7} known cases wrong`);
}
