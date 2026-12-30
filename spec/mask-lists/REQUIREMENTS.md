# Fields with several masks: requirements

For `mask: ["…", "…"]` and `(…)|(…)` at the top level (every alternative is a group of its own; `a|b` without groups is a choice between neighbours and stays with the general code), where no entry has an alternation inside and every entry has at least one slot that takes input. An explicit `keepStatic: false`, entries with an open-ended quantifier (`*{+}`, `9{*}`), regex masks, `numericInput`, `isRTL`, `repeat: "*"` and fields with `preValidation`, `postValidation` or `onBeforeWrite` stay with the general code, as in comind.14. Everything else (`(A9|2B):C9`, `(0|15)`, `(USD|EUR)`, `["USD", "EUR"]`, entries with `(a|b)` inside) stays with the general code and behaves as in comind.13. `createEngine: false` does the same for every field.

1. **One active mask.** At any moment the field behaves exactly like a field that has only the active mask: text, caret, unmasked value, events, completeness, all options, keyboard and phone input. This must be true because it IS such a field: the general code runs on the mask set of that one mask. There is no second copy of the value and no second editing code.
2. **When another mask may take over.** Only in these cases:
   a. the whole value is replaced: load, `setValue`, `format`, `unmask`, `isValid`, paste or typing over everything;
   b. a character is typed at the end of a value without gaps: the characters are then read again from the start, so in ["+1 (999) 999-9999", "+44 9999 999999"] the typed `447911123456` ends as `+44 7911 123456`; or characters are deleted at the end: then another mask may only take over if it shows the same letters and digits in the same order as the active mask would (`12345-6789` without the last four is `12345`);
   c. the active mask refuses a character typed or pasted elsewhere.
3. **Untouched characters are safe.** In case c, and in every value with gaps, another mask may only take over if it holds every untouched character in the same order and the same role (fixed text or data), and at the same place if the value has gaps after the edit. Without gaps the places may move with the separators: `BE` typed over the `AT` of `AT12 12 12` gives `BE12 121 2` (#2648), `1` typed in front of `12-1234-12` gives `11-21234-12` in ["99-9999-99", "99-99999-99"]. If none can, the edit is refused and nothing changes. In cases a and b no typed character may get lost if some mask of the list holds them all.
   **Caret.** The chooser gets the place of the edit (begin and end in the text before it) as plain numbers, never the field's caret. After a switch the caret stands where the new mask puts it behind the same typed or pasted character; after a deletion, behind the same untouched character as before.
4. **Which mask.** The rules are a small program: `rules-model.cjs` (the choice is `class Field`, `readings` says how characters fit into a mask; run it with `node rules-model.cjs`). It is the reference for typing at the end, Backspace at the end and loading. If a sentence here and the program disagree, the program is right. "Added" is a letter or digit that is shown but was not entered (a code that the mask fills in).
   - **Fixed parts.** The fixed text between two slots is entered from the start of one of its groups of letters and digits to its end, or not at all; only the last one may still be unfinished. So `3014` in ["99-12-9", "99-12-99"] is `30-12-14` (the 1 is data, not half of the 12), and `UK1234` in ["INV-US-9999", "INV-UK-9999"] is `INV-UK-1234`. Last resort, only if no mask holds the characters otherwise: a code with letters may be left after its letters, the mask adds its digits (`EABC123DEF456D` in `E00*************` is `E00ABC123DEF456D`, #2854). For a code of digits only this needs an entered separator that confirms it: `09999999999999999-9` in `01-16149999999999999999-9` is `01-16149999999999999999-9`, but an eleventh digit behind `+1 (415) 555-0132` is refused and never turns it into a number with another code.
   - **Typing at the end** (a paste into an empty field or over everything is typing, character by character). The active mask, with the role it gives the code, stays as long as it holds every entered letter, digit and separator. Exception: another mask is completed by exactly what was entered, nothing added, while the active one is incomplete or had to add something between entered characters. If the active mask can't stay: complete before incomplete, then nothing added before something added, then the reading in which the code keeps its role (data stays data: `24` in ["10.0.2.9", "10.0.2.99"] is `10.0.2.24`), then list order. If no mask holds everything, the character is refused.
     So `4155550132` is `+1 (415) 555-0132` at every step, `447911123456` turns into `+44 …` at the eleventh digit, an entered `+44` selects the code at once, and `1654321` in ["+1 999 999", "+380 999 9999"] is `+1 654 321`.
   - **Deleting at the end.** Among the masks that show the same letters and digits as the active one would: those that have the entered separators, then complete before incomplete, then the active one, then list order. A separator with nothing behind it no longer counts. So `12123451234` typed in ["+55-99-9999-9999", "+55-99-99999-9999"] and one Backspace is `+55-12-1234-5123`, but with the separators typed or loaded it stays `+55-12-12345-123_`.
   - **Loading.** With `autoUnmask` first a complete reading as data. Then: a complete display text, the most separators in place, complete with nothing added, complete, digits as data, the active mask, list order. What is shown after loading counts as entered.
   - **Case 2c** (an edit elsewhere that the active mask refuses): among the masks that requirement 3 allows, complete before incomplete, then nothing added, then list order. If one is allowed, it does take over.
   Empty places behind the last character are not gaps.
5. **Stored values come back.** The unmasked value of a complete field, loaded again, shows the same text, if the list allows only one reading.
6. **Long lists stay usable.** Loading, formatting and typing with 200 masks is not slower than in comind.13.

## What goes into the choice, and what comes out (check: `in-out-check.cjs`)

In:
- the list, and which entry is active now, if any;
- for every character in the field: its place, its role (fixed text or data), whether the user entered it or the mask filled it in, and the letter as it was typed, before `casing`. The text alone is not enough: `+1 (44` comes from `44` (may become `+44` with later digits) or from `+144` (may not). The general code already keeps the first three per position (`validPositions`, `generatedInput`); extend that instead of keeping a second list;
- the edit: its place, the new characters, typed / pasted / deleted / whole value;
- for a whole value: display text or unmasked value;
- the options that decide what a mask accepts. Validator functions of the customer are called while masks are tried, so they are called more often than keys are pressed: only for masks that can still fit.

Out:
- keep the active mask, take over with mask N, or refuse;
- with a takeover: which character goes to which place. The general code must not work that out a second time in its own way;
- the character the caret stands behind.

Never out: text, events, completeness, metadata. They follow from the active mask. Callbacks such as `onKeyValidation` run once per key, never for a mask that was only tried.

More rules:
- **Typing at the end gives the same as pasting the same text**, after every character: same mask, same text. This is a check without examples: compare the two for every beginning of every value, with and without separators and codes.
- The existing tests outside `qunit/tests_mask-engine.js` are requirements too. With these rules all of them can pass; a test that fails is a bug in the code or a contradiction that the report has to name.
- Writing the shown text back (as React does after every key) changes nothing: not the mask, not the gaps, not what is known about the characters.
- `12345-6789` with the last four digits deleted is `12345`, complete, not `12345-____`. Separators (fixed text without letters or digits) may disappear in a takeover, also typed ones; letters and digits may not.

## Examples
- `+41 79 123 45 67` in ["+41 99 999 99 99", "+7 (999) 999-99-99"], caret 3, Delete: exactly what the single mask does; never a different complete number.
- `+7 (410) 923-28-93`, caret 10, Backspace: as the single mask. `916` typed over 4..7: `+7 (916) 923-28-93`. Cutting 4..7: `+7 (___) 923-28-93`.
- `12345-6789` in ["99999", "99999-9999"], cutting 0..3: `45___-6789`. `12345`, `5` typed after the 1: `15234-5___`.
- "(A9|2B):C9" (A [0-1], B [0-3], C [0-5]), as in comind.13: typing `2400` gives `20:0_`, `056` gives `05:__`.
