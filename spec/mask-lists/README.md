# Fields with several masks: specification for a rebuild

`mask: ["…", "…"]` and `(…)|(…)`: which mask is active, and when may another one take over? This folder answers that without looking at any implementation. It is meant for the day somebody writes that part again.

| File | What it is |
|---|---|
| `REQUIREMENTS.md` | What such a field must do, what goes into the choice of a mask, what comes out |
| `rules-model.cjs` | The rules for the choice as a small program. `node rules-model.cjs` checks it against known cases, most of them bug reports and existing tests. **If a sentence and the program disagree, the program is right** |
| `model-check.cjs` | Compares a build with the program on random values: typing, Backspace, loading |
| `single-mask-check.cjs` | After every random edit the field must equal a field with only the active mask, and untouched characters must be safe |
| `in-out-check.cjs`, `middle-edits.cjs`, `roundtrip.cjs`, `heldout.cjs`, `block.cjs`, `plus.cjs`, `load-cost.cjs` | Smaller checks; the first lines give the usage. `heldout.cjs` reports Brazilian numbers that stay in the active `+55` mask: known and correct. In `plus.cjs` the lines with `keepStatic: false` are outside the scope |

Every check takes the path of a built `inputmask.js`: `node single-mask-check.cjs ../../dist/inputmask.js`. Releases to compare with: `npm pack @thorn0/inputmask@5.1.0-beta.41-comind.13` (the general code alone) and `…-comind.14` (an engine that broke edits in the middle).

## What the first attempts taught us

1. **Start with the rules as a program, not as sentences.** Three versions of the rules in prose were wrong: they contradicted existing tests or themselves, and each time a finished implementation had to change. The program showed the same mistakes within minutes.
2. **One active mask, one editing code.** The engine in comind.14 had its own copy of the value and its own editing. Every edit that it handled a bit differently from the general code became a bug: refused keys, digits that changed without being touched. The choice only decides which mask is active; all editing is done by the code that also handles a single mask.
3. **Fix a wrong choice in the rules, never with a repair step afterwards.** If a new case is wrong: add it to the known cases in `rules-model.cjs`, change the rule until all cases are right, then change the library.
4. **The active mask stays as long as it can hold what was entered.** Every rule that switched earlier ("complete is better", "fewest digits added") changed numbers under the user's hands.
5. **Two values can be right.** `209735385` fits two tax number formats. Don't tune the rules for such cases.
6. **Keep an exam that the builder never sees.** The branch `spec/mask-lists-exam` has 104 lists with about 18,700 checks and a few more lists. Whoever builds must not know about it; run it yourself. For the last test let somebody who hasn't seen the code write new lists, with expected results from the values, not from the program.
7. **Two attempts are cheaper than one long repair.** A fresh start with finished rules beats an attempt that was built on wrong ones and corrected several times. Differences between two attempts show what the rules leave open.
