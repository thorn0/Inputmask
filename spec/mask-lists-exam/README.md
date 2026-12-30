# Exam for fields with several masks

Run in this directory.

```powershell
node exam.cjs comind.13/dist/inputmask.js
node exam.cjs comind.14/dist/inputmask.js
node exam.cjs comind.14/dist/inputmask.js alpine
```

The first argument can point to either developer's CommonJS bundle. `MASK_BASE` is the path of comind.13's `inputmask.js` (r15 in this text; e3 is comind.14), by default `comind.13/dist/inputmask.js` in this folder. Omit the build argument to list the fixture names. No packages, DOM or compilation are needed.

## Reading a run

Each line gives a clause and **right / attempted**. The misses by kind add up to the difference. Up to five examples follow per clause. Each includes the options, a replay, observed and expected results, and the relevant specification phrase. Every example starts with a new field unless the steps explicitly give prior fields. Functions appear as their source. The arrays have these layouts.

| Check | Output order |
|---|---|
| State | display, data, complete, selection begin, selection end, then metadata where checked |
| Load | display, data, complete |
| Choice | display, entry, then data and complete where checked |
| Caret | begin, end |
| Prefix | display and entry. For grouped strings only the display distinguishes alternatives through this API |
| Retention | The actual display is printed on failure. The expectation is the sequence of letters and digits that must survive, ignoring case and interspersed fixed text |

Positions start at zero. The end of a selection is excluded. `type` calls `input` once per character. `select` is `setSelection`. `all` selects from 0 to the length of `getValue()`, including the empty template. `p=c` selects [p,p+1) and types c. A cut uses Delete on a range. A paste in the prefix check is an independent whole-field paste. Its output is the other side of an equality required by the specification. A mismatch alone cannot say which side chose correctly.

Counts vary when prerequisites fail. For example, a failed load cannot supply a verified complete value to save again. A failed switch supplies no post-switch caret. A refused cut cannot exercise writing a gap back. These cases contribute to the unmet-precondition count. Dependent edit sequences stop at the first divergence so one failure cannot supply the next oracle. The totals are a coverage count, not a useful weighted score. Read each row separately, especially the explicit examples.

Exit status 0 means all attempted checks passed, 1 means mismatches and 2 means usage error or an incomplete run. An ERROR means the associated list did not finish. The per-list time limit is a safeguard against stuck calls, separate from the speed requirement.

## What is being judged

- The 104 lists contain synthetic, structurally valid examples. They do not assert that any number was issued or has a correct checksum. The masks and complete displays are hand-authored. Data with fixed letters or numbers is specified separately. `distinct` records disjoint slot alphabets or layouts at equal lengths. `separators` marks equal data with non-unique presentations.
- Whole display loads and static operations use the intended complete sample. Data loads use `autoUnmask: true` and require a unique reading. The save/reload check actually reads the complete field's data and loads it in a fresh field.
- Every distinct nonempty prefix per list is exercised with full text, compact text and data, plus locally formatted phone numbers. The retention check is a necessary condition. A generated digit can conceal loss of an identical typed digit. The named country-code, case and write-back tests probe that limitation. A full sample also requires completeness on both paths.
- For an edit with no permitted switch, the same bundle's field with only that mask supplies the comparison. Accepted character replacements traverse the displays. Independent Delete, Backspace, replacement and paste sweeps cover representative lists, including both phone examples, grouped alternatives, optional boundaries and custom definitions. Seeded edits carry the prior state forward. A separate ZIP sequence crosses the length boundary repeatedly. The safety cases isolate loss, role changes and movement across gaps.
- `article` includes 14 single settings and every unordered pair. Metadata uses tagged entries. `createEngine: false` uses the compatibility comparison. `clock` includes the other scope exclusions and the two explicit time examples. `zip` includes callbacks and additional gap and role cases. `us-tax` includes list-order and active-mask ties. `order` includes the 200-mask comparison.
- The two releases are subjects of the same exam. Only exclusions and disabled selection use r15 as a behavioral oracle. The speed check uses its timings. No expected value is learned from e3. A correct answer on a comparison does not certify the underlying single-mask library.

## Checked releases

The following are observations from one completed run per release, in right / attempted checks. They are not inputs to the exam.

| Clause | r15, comind.13 | e3, comind.14 |
|---|---:|---:|
| Scope and opt-out | 340/340 | 302/340 |
| 1. Active field, including options and metadata | 730/844 | 502/797 |
| 2a. Whole replacement and statics | 1185/1241 | 1241/1241 |
| 2b. End edits | 6/10 | 28/30 |
| 2c. Interior edits | 1963/1971 | 1942/2026 |
| 3. Retention, roles, positions | 8521/8537 | 8534/8537 |
| Caret after switching | 5/6 | 7/8 |
| 4. Ties | 3/6 | 5/6 |
| 5. Stored value | 159/164 | 171/171 |
| 6. Speed | 3/3 | 0/3 |
| Original characters and codes | 1/5 | 4/5 |
| Validators | 3/3 | 3/3 |
| Callbacks | 25/25 | 8/25 |
| Typing versus paste | 3855/4757 | 4127/4757 |
| Write-back | 149/160 | 152/156 |
| Complete beats incomplete | 429/458 | 458/458 |
| Explicit examples | 7/8 | 1/8 |
| **Total** | **17384/18538** | **17485/18571** |
| Unmet preconditions | 15 | 18 |
| Elapsed | 39.27 s | 9.71 s |

### Failure audit

| Family | Why the remaining misses count |
|---|---|
| Compatibility | e3 diverged from the specified r15 transcript for `keepStatic: false`, syntax outside scope and the clock pattern. The explicit clock outputs also independently disagree. The r15 comparison against itself is a control. |
| Editing and examples | The loaded entry is known. Interior cuts and deletions differ from that single field, sometimes only in the caret. For Swiss Delete, both releases leave the text intact but miss the single field's caret. e3 also leaves the Russian number and ZIP unchanged on selected edits. Random failures use the same prior successful edits on the single field. |
| Options and metadata | e3 misses the selected cut under the option matrix. r15 reports altered mask strings for escaped or just-in-time layouts, and loses the tag after an untagged field used the same masks. That cache-dependent check includes the prior field. |
| Loads, statics and storage | r15 sometimes takes an incomplete or different entry even with a complete sample. The late order code also loses a supplied letter. The five failed reloads start from a verified complete field with the expected data. |
| End, history and ties | Both releases miss the specified `44` reading and revert to the earlier tax format despite an active tie. r15 also loses a previous branch on a tied deletion, fails the explicit-code or original-case checks and mishandles return to five digits. |
| Interior replacements and caret | The single field demonstrably accepted the selected replacement. Grouped alternatives in r15 and optional parts in e3 yield different carets. Same-mask pastes in e3 place the caret differently from the single field. On a takeover both releases put it at the far end after untouched digits. |
| Safety | Both miss the specified student insertion and move digits across a remaining gap on paste. e3 also misses the VAT change. r15 changes fixed digits into data or vice versa, or loses the order of typed or pasted characters that fit. |
| Prefixes, completion and echoes | Equality fails on shown, compact or local forms, and on some raw data in e3. The completion misses in r15 have a complete witness. Rewriting the display can collapse gaps or change the next key. e3's refused cuts explain why fewer gap echoes can run. |
| Notifications | e3 omits key notifications even for accepted digits and invokes an extra preprocessing callback on a whole paste with a custom paste hook. The comparison supplies identical selected content to the single mask. |
| Timing | In the e3 run the medians in milliseconds for e3/r15 were 10.14/7.71 for load, 6.90/5.23 for format and 19.70/13.52 for typing. These are measurements on a shared machine. |

During calibration I removed assumptions about a particular winner for ambiguous keystrokes, corrected a mismatched ZIP fixture, separated missing metadata from character loss, and excluded selection changes explicitly requested by the test. The paste callback comparison now selects the whole template to avoid different trailing placeholders. A failed takeover no longer creates a spurious second failure for its caret.

## Open decisions

These are proposals about what the user sees. They carry no points.

| Question | Proposed user expectation |
|---|---|
| **How is a whole value labelled as display or data?** In `["199","99-9"]`, `123` can be displayed verbatim with data `23`, or mean data `123` displayed as `12-3`. | Honour the caller's stated intent. In its absence, prefer a full display for an ordinary assignment and a complete data reading under `autoUnmask`, as described by the release AGENTS.md. The defaults describe retrieval only. |
| **What breaks a tie between two plausible codes or layouts?** Is a partial code already decisive? Does an explicitly entered separator outweigh the active entry? | Keep an undecided prefix stable. Honour exact explicit codes, then recognizable punctuation on a whole formatted load. Preserve the active mask on a genuine tie. The exam checks the explicit `44` and `+144` rules, neutral raw ties and prefix equality without assigning every prefix an absolute winner. |
| **Must every safe switch happen?** Clause 2 says “may”. What if two alternatives preserve all untouched characters but put the new character in different positions? | Accept the edit when a unique safe reading exists. Otherwise favour the smallest visible change, then the active entry and list order. Apart from explicit examples the exam permits a clean refusal in discretionary cases. It checks the resulting state and caret if a switch happens. |
| Is an end the final filled slot or the end of the template? Is a missing optional suffix a gap? | Treat trailing empty slots as available space and only holes between occupied positions as gaps. A selection extending into the suffix should still count as deleting the tail. |
| What does a write-back do to an explicit selection or a newly supplied caret? What if it is intended to replace identical text with a new origin? | A controlled echo should preserve history and the selection unless the caller also supplies a new caret. Checks pass the existing collapsed caret. |
| Which input survives excess text that no entry can hold? What if a paste includes an invalid character? | Keep the prior value on an impossible partial replacement. For whole input, show a validation error before losing meaningful characters. There is no graded truncation policy. |
| What is restored when two codes share identical raw data, or a custom unmask callback loses information? | A user expects the stored region or format to be remembered if supplied. Without that context, show the default reading and make the ambiguity visible. |
| How many times may a validator be called, and what counts as a key for a paste? | Allow repeated checks for candidates still possible. Expect one validation notification per typed character, including rejection, and the ordinary single-mask paste callbacks. A single field can itself consult `isComplete` multiple times. |
| Which workload and timing margin define “not slower”? | Compare like operations on the same host and repeat close results under quiet conditions. The exam prints the median of nine interleaved measurements after warm-up and uses the literal no-slower comparison. For r15 itself the reference and candidate are the same module and share a sample. The speed sample uses the first of 200 distinct order codes. A late code is checked for correctness separately. |

## Requirements that pull in different directions

- A fixed single mask can treat a typed country code as subscriber digits. For example, a new single `+44 9999 999999` field accepts `44` as two data digits. The specified list must interpret those keys as the code. Requiring an identical replay of every key on the final single mask would conflict with clause 2b. The comparisons use a single mask for ordinary editing and the explicit rules for takeovers.
- An active-mask tie can depend on history. A fresh paste has no such history. Two paths that reach the same ambiguous prefix with different active masks cannot both keep their own mask and satisfy unconditional prefix equality. The prefix experiment always starts fresh on both sides. The active-tie checks start from an identified entry.
- The requirement to preserve untouched fixed text would also preserve punctuation. The later separator exception and the student-number example allow punctuation to move or disappear. Untouched letters and digits retain their roles in case c. In a gap the position constraint still applies.
- The single-mask paste caret can land after the complete buffer, including untouched characters. The switch rule places it behind the newly pasted character. The exam distinguishes same-mask pastes from takeovers.
- An arbitrary completeness callback can decide which result is complete while the spec forbids invoking callbacks on tried masks. A field cannot in general promise to prefer the result of an unobserved customer function. Custom completeness is checked on the active field, with no hypothetical rankings based on it.
- The named “andychups” expectations for a shared `+3__` prefix may require a display that no individual entry provides. The specification itself flags both. No result from either external test is claimed here.

## Limits of this exam

The public Node API exposes behavior. It cannot certify the absence of duplicate state, the internal arguments or return shape of a chooser, or that editing ran in a particular function. A grouped expression can hide its active branch behind identical text. Node also cannot reproduce a browser's composition events, mobile input fallback, focus and blur, form submission or rendering. Browser-only options participate in the matrix for their observable headless effects. The project QUnit suites and the external choice tests were neither consulted for expectations nor run here. They remain a separate acceptance condition.
