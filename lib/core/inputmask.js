/*
 * Input Mask Core
 * http://github.com/RobinHerbots/inputmask
 * Copyright (c) Robin Herbots
 * Licensed under the MIT license
 */

import $ from "../dependencyLibs/inputmask.dependencyLib";

import { aliases, buildOptions, masksCache } from "./cache";
import defaults from "./defaults";
import definitions from "./definitions";
import {
  applyInputValue,
  checkVal,
  clearOptionalTail,
  commitEngineWrite,
  prepareEnginePaste,
  unmaskedvalue
} from "./inputHandling";
import { keys } from "./keycode";
import { createMaskEngine } from "./mask-engine";
import { generateMaskSet } from "./mask-lexer";
import { caret, getBuffer, getBufferTemplate } from "./positioning";
import { getMaskTemplate, seekNext } from "./rule-engine.js";
import { handleRemoveKey, processKeypress, isComplete } from "./validation";
import window from "./window";

export { aliases, ensureMask, masksCache };

/** @typedef {import("./defaults.js").InputmaskOptions} InputmaskOptions */
/** @typedef {Element | Element[] | NodeList | string} InputmaskElements */
/** @typedef {{ begin: number; end: number }} InputmaskSelection */

/**
 * @typedef {Object} InputmaskInstance
 * @property {boolean} isRTL
 * @property {(elems: InputmaskElements) => InputmaskInstance | any} mask
 * @property {(options: keyof InputmaskOptions | InputmaskOptions, noremask?: boolean) => any} option
 * @property {(value?: string | number) => string} unmaskedvalue
 * @property {() => Element | undefined} remove
 * @property {() => string} getemptymask
 * @property {() => boolean} hasMaskedValue
 * @property {() => boolean} isComplete
 * @property {() => any} getmetadata
 * @property {(value?: string | number) => boolean} isValid
 * @property {{
 *   (value: string | number, metadata?: false): string;
 *   (value: string | number, metadata: true): { value: string; metadata: any };
 *   (value: string | number, metadata?: boolean): string | { value: string; metadata: any };
 * }} format
 * @property {(value: string | number, caretPos?: number | InputmaskSelection) => InputmaskInstance} setValue
 * @property {() => string} getValue
 * @property {string} value
 * @property {string} unmaskedValue
 * @property {(chars: string | number) => InputmaskInstance} input
 * @property {(direction?: "backspace" | "delete" | "forward") => InputmaskInstance} delete
 * @property {() => InputmaskInstance} backspace
 * @property {(text: string) => InputmaskInstance} paste
 * @property {(begin: number | InputmaskSelection, end?: number) => InputmaskInstance} setSelection
 * @property {() => InputmaskSelection} getSelection
 * @property {InputmaskSelection} caret
 * @property {string | undefined} originalPlaceholder the element's own placeholder attribute
 * @property {(overruleRTL?: boolean) => string} _valueGet what the field shows; pass `true` to get it unreversed with `numericInput` or `isRTL`
 * @property {any} dependencyLib event library of this instance; `mask()` hands it to the elements it masks
 */

/**
 * @typedef {((alias?: string | InputmaskOptions | null, options?: InputmaskOptions, internal?: boolean) => InputmaskInstance) & {
 *   new (alias?: string | InputmaskOptions | null, options?: InputmaskOptions, internal?: boolean): InputmaskInstance;
 *   extendDefaults: (options: InputmaskOptions) => void;
 *   extendDefinitions: (definition: Record<string, any>) => void;
 *   extendAliases: (alias: Record<string, InputmaskOptions>) => void;
 *   format: {
 *     (value: string | number, options?: string | InputmaskOptions, metadata?: false): string;
 *     (value: string | number, options: string | InputmaskOptions | undefined, metadata: true): { value: string; metadata: any };
 *     (value: string | number, options?: string | InputmaskOptions, metadata?: boolean): string | { value: string; metadata: any };
 *   };
 *   unmask: (value: string | number, options?: string | InputmaskOptions) => string;
 *   isValid: (value: string | number, options?: string | InputmaskOptions) => boolean;
 *   remove: (elems: InputmaskElements) => void;
 *   setValue: (elems: InputmaskElements, value: string | number) => void;
 *   dependencyLib: any;
 * }} InputmaskStatic
 */

/**
 * @param {string | InputmaskOptions | null} [alias]
 * @param {InputmaskOptions} [options]
 * @param {boolean} [internal]
 * @returns {InputmaskInstance}
 */
function Inputmask(alias, options, internal) {
  // allow instanciating without new
  if (!(this instanceof Inputmask)) {
    return new Inputmask(alias, options, internal);
  }

  // Read the static, not the module-local import: bundle.jquery.js overrides
  // Inputmask.dependencyLib with the jQuery implementation after loading.
  this.dependencyLib = Inputmask.dependencyLib;
  this.el = undefined;
  this.events = {};
  this.maskset = undefined;
  this.engine = undefined;

  if (internal !== true) {
    // init options
    if (Object.prototype.toString.call(alias) === "[object Object]") {
      options = alias;
    } else {
      options = options || {};
      if (alias) options.alias = alias;
    }
    this.opts = buildOptions(options);
    this.noMasksCache = options && options.definitions !== undefined;
    this.userOptions = options || {}; // user passed options
  }

  // maskscope properties
  this.displayValue = undefined;
  this.caretPos = undefined;
  this.refreshValue = false; // indicate a refresh from the inputvalue is needed (form.reset)
  this.undoValue = undefined;
  this.$el = undefined;
  this.skipInputEvent = false; // skip when triggered from within inputmask
  this.validationEvent = false;
  this.ignorable = false;
  // eslint-disable-next-line no-unused-expressions
  this.maxLength;
  this.mouseEnter = false;
  this.clicked = 0;
  this.originalPlaceholder = undefined; // needed for FF
  this.isComposing = false; // keydowncode == 229  compositionevent fallback
  this.composition = undefined;
  this.lastInputEvent = null; // track last input event to prevent duplicates #2855
  this.hasAlternator = false;
}

function ensureMask(inputmask) {
  if (inputmask.engine === undefined && inputmask.maskset === undefined) {
    const factory = inputmask.opts.createEngine;
    if (factory == null) inputmask.engine = createMaskEngine(inputmask);
    else if (typeof factory === "function")
      inputmask.engine = factory.call(inputmask.opts, inputmask);
  }
  if (!inputmask.engine && !inputmask.maskset) {
    inputmask.maskset = generateMaskSet(inputmask.opts, inputmask.noMasksCache);
  }
  return inputmask.editor;
}

function checkMaskedValue(value, writeOut) {
  if (typeof this.opts.onBeforeMask === "function")
    value = this.opts.onBeforeMask.call(this, value, this.opts, true) || value;
  value = value.toString();
  checkVal.call(this, undefined, writeOut, false, value.split(""));
  return value;
}

/** @type {any} */
Inputmask.prototype = {
  dataAttribute: "data-inputmask", // data attribute prefix used for attribute binding
  // A branch selected by its first symbol uses the regular positions editor.
  get editor() {
    return this.maskset?.branch === undefined ? this.engine : undefined;
  },
  selectEditor(text, selection) {
    if (this.engine?.labels) this.engine.selectMask(text, selection);
    return this.editor;
  },
  get isRTL() {
    return this.engine ? false : this.opts.isRTL || this.opts.numericInput;
  },
  option: function (options, noremask) {
    // set extra options || retrieve value of a current option
    if (typeof options === "string") {
      return this.opts[options];
    } else if (typeof options === "object") {
      $.extend(this.userOptions, options); // user passed options
      // remask
      if (this.el && noremask !== true) {
        this.mask(this.el);
      } else if (
        !this.el &&
        this.maskset === undefined &&
        this.engine === undefined
      ) {
        this.opts = buildOptions(this.userOptions);
        if (options.definitions !== undefined) this.noMasksCache = true;
      }
      return this;
    }
  },
  unmaskedvalue: function (value) {
    const engine = ensureMask(this);
    if (value !== undefined) {
      if (engine) return engine.unmask(value);
      checkMaskedValue.call(this, value, false);
      if (typeof this.opts.onBeforeWrite === "function")
        this.opts.onBeforeWrite.call(
          this,
          undefined,
          getBuffer.call(this),
          0,
          this.opts
        );
    }
    return unmaskedvalue.call(this, this.el);
  },
  formatOutput(value) {
    const { outputMask, definitions } = this.opts;
    return outputMask && value
      ? Inputmask.format(value, { mask: outputMask, definitions })
      : value;
  },
  getemptymask: function () {
    // return the default (empty) mask value, usefull for setting the default value in validation
    const engine = ensureMask(this);
    if (engine) return engine.getEmptyMask();
    return (
      this.isRTL
        ? getBufferTemplate.call(this).reverse()
        : getBufferTemplate.call(this)
    ).join("");
  },
  hasMaskedValue: function () {
    // check wheter the returned value is masked or not; currently only works reliable when using jquery.val fn to retrieve the value
    return !this.opts.autoUnmask;
  },
  isComplete: function () {
    const engine = ensureMask(this);
    if (engine) return engine.isComplete();
    return isComplete.call(this, getBuffer.call(this));
  },
  getmetadata: function () {
    // return mask metadata if exists
    if (ensureMask(this)) return this.engine.getMetadata?.();
    if (Array.isArray(this.maskset.metadata)) {
      let maskTarget = getMaskTemplate.call(this, true, 0, false).join("");
      this.maskset.metadata.forEach(function (mtdt) {
        if (mtdt.mask === maskTarget) {
          maskTarget = mtdt;
          return false;
        }

        return true;
      });
      return maskTarget;
    }
    return this.maskset.metadata;
  },
  isValid: function (value) {
    const engine = ensureMask(this);
    if (engine) return engine.isValid(value);
    if (value || value === 0) {
      const text = checkMaskedValue.call(this, value, true);
      if (typeof value === "number") value = text;
    }

    const buffer = clearOptionalTail.call(this, []),
      isC = isComplete.call(this, buffer),
      isc2 =
        value === (this.isRTL ? buffer.reverse().join("") : buffer.join(""));

    return isC && (value === undefined || isc2);
  },
  format: function (value, metadata) {
    const engine = ensureMask(this);
    if (engine) {
      const formattedValue = engine.format(value);
      return metadata
        ? { value: formattedValue, metadata: this.getmetadata() }
        : formattedValue;
    }
    const valueBuffer = (
      typeof this.opts.onBeforeMask === "function"
        ? this.opts.onBeforeMask.call(this, value, this.opts) || value
        : value
    )
      .toString()
      .split("");
    checkVal.call(this, undefined, true, false, valueBuffer);
    const formattedValue = this.isRTL
      ? getBuffer.call(this).slice().reverse().join("")
      : getBuffer.call(this).join("");
    return metadata
      ? {
          value: formattedValue,
          metadata: this.getmetadata()
        }
      : formattedValue;
  },
  setValue: function (value, caretPos) {
    if (this.el) {
      $(this.el).trigger("setvalue", [value, caretPos]);
    } else {
      this.ensureInitialized();
      applyInputValue.call(this, undefined, value, undefined, false, false);
      if (caretPos !== undefined) {
        caret.call(this, undefined, caretPos);
      }
    }
    return this;
  },
  _valueGet: function (overruleRTL) {
    if (this.el && this.el.inputmask && this.el.inputmask.__valueGet) {
      return this.isRTL && overruleRTL !== true
        ? this.el.inputmask.__valueGet
            .call(this.el)
            .split("")
            .reverse()
            .join("")
        : this.el.inputmask.__valueGet.call(this.el);
    }
    const val =
      this.displayValue !== undefined
        ? this.displayValue
        : this.editor
          ? this.engine.getDisplayValue()
          : this.maskset
            ? getBuffer.call(this).join("")
            : "";
    return this.isRTL && overruleRTL !== true
      ? val.split("").reverse().join("")
      : val;
  },
  _valueSet: function (value, overruleRTL) {
    value = value === null || value === undefined ? "" : value.toString();
    this.displayValue =
      overruleRTL !== true && this.isRTL
        ? value.split("").reverse().join("")
        : value;
    if (this.el && this.el.inputmask && this.el.inputmask.__valueSet) {
      this.el.inputmask.__valueSet.call(
        this.el,
        overruleRTL !== true && this.isRTL
          ? value.split("").reverse().join("")
          : value
      );
    }
  },
  ensureInitialized: function (initialValue) {
    const hadMask = this.maskset !== undefined,
      engine = ensureMask(this);
    let initialPos;
    if (engine) {
      if (this.displayValue !== undefined) return this;
      const res = engine.onFocus();
      this.displayValue = res.value;
      initialPos = res.caret;
    } else {
      if (hadMask) return this;
      getBufferTemplate.call(this);
      initialPos = seekNext.call(this, -1);
    }
    this.caretPos =
      typeof initialPos === "object"
        ? initialPos
        : { begin: initialPos, end: initialPos };
    this.undoValue = this._valueGet(true);
    if (initialValue !== undefined) this.setValue(initialValue);
    return this;
  },
  input: function (chars) {
    this.ensureInitialized();
    if (chars === undefined || chars === null || chars === "") return this;
    const str = chars.toString();
    for (let i = 0; i < str.length; i++) {
      const ch = str.charAt(i),
        sel = caret.call(this, this.el);
      const engine = this.selectEditor(ch, sel);
      if (!engine) {
        processKeypress.call(
          this,
          { type: "keypress", key: ch, preventDefault: () => {} },
          false,
          true
        );
        continue;
      }
      const kd = engine.handleKeyDown?.(
          { key: ch, ctrlKey: false, location: 0 },
          sel
        ),
        res = kd || engine.inputChar(ch, sel);
      commitEngineWrite(
        this,
        this.el,
        res.value,
        res.caret,
        false,
        res.accepted
          ? { type: kd ? "keydown" : "keypress", key: ch }
          : undefined
      );
    }
    return this;
  },
  delete: function (direction) {
    this.ensureInitialized();
    const forward = direction === "delete" || direction === "forward",
      key = forward ? keys.Delete : keys.Backspace,
      sel = caret.call(this, this.el);
    if (this.editor) {
      const res = this.engine.deleteRange(
        forward ? "delete" : "backspace",
        sel
      );
      commitEngineWrite(this, this.el, res.value, res.caret, false, {
        type: "keydown",
        key
      });
    } else {
      handleRemoveKey.call(this, this.el, key, sel, {
        type: "keydown",
        key,
        preventDefault: () => {}
      });
    }
    return this;
  },
  backspace: function () {
    return this.delete("backspace");
  },
  paste: function (text) {
    this.ensureInitialized();
    if (text === undefined || text === null) return this;
    if (this.editor) {
      const sel = caret.call(this, this.el),
        prepared = prepareEnginePaste(this, text, sel, this._valueGet(true));
      if (prepared.action === "reject") return this;
      let value, caretPos;
      if (prepared.action === "replace") {
        value = this.engine.setValue(prepared.value, true);
        const end = this.engine.getEndCaret();
        caretPos = { begin: end, end };
      } else {
        const pasteRes = this.engine.paste(prepared.value, sel);
        value = pasteRes.value;
        caretPos = pasteRes.caret;
      }
      commitEngineWrite(this, this.el, value, caretPos, false, {
        type: "paste"
      });
      return this;
    }
    const currentVal = this._valueGet(true),
      caretPos = caret.call(this, undefined, undefined, undefined, true),
      valueBefore = currentVal.substr(0, caretPos.begin),
      valueAfter = currentVal.substr(caretPos.end);
    let pasteVal = valueBefore + text + valueAfter;
    if (typeof this.opts.onBeforePaste === "function") {
      pasteVal = this.opts.onBeforePaste.call(this, pasteVal, this.opts);
      if (pasteVal === false) return this;
      if (!pasteVal) pasteVal = currentVal;
    }
    const chars = pasteVal.toString().split("");
    checkVal.call(
      this,
      undefined,
      true,
      false,
      chars,
      { type: "paste" },
      caretPos.begin > 0
    );
    return this;
  },
  setSelection: function (begin, end) {
    this.ensureInitialized();
    caret.call(this, this.el, begin, end);
    return this;
  },
  getSelection: function () {
    this.ensureInitialized();
    return caret.call(this, this.el);
  },
  getValue: function () {
    this.ensureInitialized();
    return this._valueGet();
  },
  get value() {
    return this.getValue();
  },
  get caret() {
    return this.getSelection();
  },
  get unmaskedValue() {
    return this.unmaskedvalue();
  }
};

// apply defaults, definitions, aliases
/**
 * @param {InputmaskOptions} options
 * @returns {void}
 */
Inputmask.extendDefaults = function (options) {
  $.extend(true, defaults, options);
};
/**
 * @param {Record<string, any>} definition
 * @returns {void}
 */
Inputmask.extendDefinitions = function (definition) {
  $.extend(true, definitions, definition);
};
/**
 * @param {Record<string, InputmaskOptions>} alias
 * @returns {void}
 */
Inputmask.extendAliases = function (alias) {
  $.extend(true, aliases, alias);
};
/**
 * @param {string | number} value
 * @param {string | InputmaskOptions} [options]
 * @param {boolean} [metadata]
 * @returns {string | { value: string; metadata: any }}
 */
Inputmask.format = function (value, options, metadata) {
  return Inputmask(options).format(value, metadata);
};
/**
 * @param {string | number} value
 * @param {string | InputmaskOptions} [options]
 * @returns {string}
 */
Inputmask.unmask = function (value, options) {
  return Inputmask(options).unmaskedvalue(value);
};
/**
 * @param {string | number} value
 * @param {string | InputmaskOptions} [options]
 * @returns {boolean}
 */
Inputmask.isValid = function (value, options) {
  return Inputmask(options).isValid(value);
};

Inputmask.dependencyLib = $;

// make inputmask available
window.Inputmask = Inputmask;
const InputmaskExport = /** @type {InputmaskStatic} */ (Inputmask);
export default InputmaskExport;
