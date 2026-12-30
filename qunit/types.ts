// Compiled by "npm run test:types", never run. A broken import in the JSDoc
// silently turns the option types into any: then these errors disappear.
import Inputmask, {
  type InputmaskInstance,
  type InputmaskOptions,
  type InputmaskStatic
} from "../dist/types/index.js";
import { datetime } from "../dist/types/extensions/date.js";
import { numeric } from "../dist/types/extensions/numeric.js";

const valid: InputmaskOptions[] = [
  { mask: ["9", { mask: "99", ownData: 1 }], placeholder: null },
  { mask: (opts) => [opts.prefix ?? "", "99"], keepStatic: true },
  { alias: "decimal", digits: 2, min: 0, max: "1,000.5", shortcuts: null },
  { alias: "ownAlias", ownOption: 5 }
];
const library: InputmaskStatic = Inputmask;
valid.map((options): InputmaskInstance => new library(options));
Inputmask(numeric({ digits: "0,2", clearIncomplete: true }));
Inputmask(datetime({ inputFormat: "dd/MM/yyyy", outputFormat: null }));

// @ts-expect-error not a boolean
Inputmask({ greedy: "no" });
// @ts-expect-error neither a number nor a string
numeric({ digits: true });
// @ts-expect-error not a string
datetime({ inputFormat: 5 });
