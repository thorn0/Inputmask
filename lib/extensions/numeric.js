/*
 Input Mask plugin extensions
 http://github.com/RobinHerbots/inputmask
 Copyright (c) Robin Herbots
 Licensed under the MIT license
 */
import defaults from "../core/defaults";
import definitions from "../core/definitions";
import { aliases } from "../core/inputmask";
import { keys } from "../core/keycode";
import $ from "../dependencyLibs/inputmask.dependencyLib";

import { createNumericEngine } from "./numeric-engine";

// Number aliases backed by the dedicated semantic numeric engine.
const numericAlias = {
    createEngine: function (inputmask) {
      if (inputmask.opts.mask !== null && inputmask.opts.mask !== undefined) {
        return undefined;
      }
      return createNumericEngine(inputmask, { defaults, definitions, keys });
    },
    _mask: function (opts) {
      return "(" + opts.groupSeparator + "999){+|1}";
    },
    digits: "*", // number of fractionalDigits
    digitsOptional: true,
    enforceDigitsOnBlur: false,
    radixPoint: ".",
    positionCaretOnClick: "radixFocus",
    _radixDance: true,
    groupSeparator: "",
    allowMinus: true,
    negationSymbol: {
      front: "-", // "("
      back: "" // ")"
    },
    enforceNegative: false,
    prefix: "",
    suffix: "",
    min: null, // minimum value
    max: null, // maximum value
    setMinMaxOnOverflow: false,
    step: 1,
    inputType: "text", // number ~ specify that values which are set are in textform (radix point is same as in the options) or in numberform (radixpoint = .)
    unmaskAsNumber: false,
    roundingFN: Math.round, // Math.floor , fn(x)
    inputmode: "decimal",
    shortcuts: { k: "1000", m: "1000000" },
    // global options
    placeholder: "0",
    greedy: false,
    rightAlign: true,
    insertMode: true,
    autoUnmask: false,
    skipOptionalPartCharacter: "",
    stripLeadingZeroes: true,
    substituteRadixPoint: true
  },
  currencyAlias = {
    prefix: "", // "$ ",
    groupSeparator: ",",
    // alias: "numeric",
    digits: 2,
    digitsOptional: false
  },
  decimalAlias = {
    // alias: "numeric"
  },
  integerAlias = {
    // alias: "numeric",
    inputmode: "numeric",
    digits: 0
  },
  percentageAlias = {
    // alias: "numeric",
    min: 0,
    max: 100,
    suffix: " %",
    digits: 0,
    allowMinus: false
  },
  indiannsAlias = {
    // indian numbering system
    // alias: "numeric",
    groupSizes: [3, 2],
    _mask: function (opts) {
      return (
        "(" +
        opts.groupSeparator +
        "99){*|1}(" +
        opts.groupSeparator +
        "999){1|1}"
      );
    },
    groupSeparator: ",",
    radixPoint: ".",
    placeholder: "0",
    digits: 2,
    digitsOptional: false
  };

export {
  numeric,
  currency,
  decimal,
  integer,
  percentage,
  indianns,
  registerNumeric
};

function numeric(options) {
  return $.extend(true, {}, numericAlias, options);
}

function currency(options) {
  return $.extend(true, {}, numericAlias, currencyAlias, options);
}

function decimal(options) {
  return $.extend(true, {}, numericAlias, decimalAlias, options);
}

function integer(options) {
  return $.extend(true, {}, numericAlias, integerAlias, options);
}

function percentage(options) {
  return $.extend(true, {}, numericAlias, percentageAlias, options);
}

function indianns(options) {
  return $.extend(true, {}, numericAlias, indiannsAlias, options);
}

function registerNumeric() {
  $.extend(true, aliases, {
    numeric: numericAlias,
    currency: { alias: "numeric", ...currencyAlias },
    decimal: { alias: "numeric", ...decimalAlias },
    integer: { alias: "numeric", ...integerAlias },
    percentage: { alias: "numeric", ...percentageAlias },
    indianns: { alias: "numeric", ...indiannsAlias }
  });
}
