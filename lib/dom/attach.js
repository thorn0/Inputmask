import { buildOptions, resolveAlias } from "../core/cache";
import defaults from "../core/defaults";
import { unmaskedvalue } from "../core/inputHandling";
import { generateMaskSet } from "../core/mask-lexer";
import { getBufferTemplate } from "../core/positioning";
import window from "../core/window";
import $ from "../dependencyLibs/inputmask.dependencyLib";

import { EventRuler } from "./eventruler";
import { mask as patchMask } from "./mask";

const document = window.document,
  dataKey = "_inputmask_opts";

export default attach;

/**
 * Attach the element-bound half of the API to an Inputmask class: the
 * instance methods `mask`/`remove` and the statics `remove`/`setValue`.
 * lib/core/inputmask.js itself stays free of DOM references; the public entries
 * (lib/index.js, the bundles) call this once at load time.
 * @param {any} Inputmask
 * @returns {void}
 */
function attach(Inputmask) {
  /**
   * @param {import("../core/inputmask.js").InputmaskElements} elems
   * @returns {any}
   */
  function mask(elems) {
    const that = this;
    if (typeof elems === "string") {
      elems =
        document.getElementById(elems) || document.querySelectorAll(elems);
    }
    elems = elems.nodeName
      ? [elems]
      : Array.isArray(elems)
        ? elems
        : [].slice.call(elems); // [].slice as alternate for Array.from (Yandex browser)
    elems.forEach(function (el) {
      // importAttributeOptions enriches this object with the options read
      // from the data-attributes, so it has to be the one handed to the
      // element scoped instance - otherwise those options are lost from
      // userOptions (they only end up in opts) #2847
      const scopedUserOptions = $.extend(true, {}, that.userOptions),
        // Remasking from an already-initialized instance (e.g. option()) must
        // rebuild opts from clean defaults + alias resolution so mutations from
        // the previous mask (regex, placeholder map, min/max DateObject, stale
        // alias keys) do not leak, even when importDataAttributes is false.
        scopedOpts =
          that.el !== undefined ||
          that.maskset !== undefined ||
          that.engine !== undefined
            ? buildOptions(scopedUserOptions)
            : $.extend(true, {}, that.opts);
      if (
        importAttributeOptions(
          el,
          scopedOpts,
          scopedUserOptions,
          that.dataAttribute
        )
      ) {
        const noMasksCache =
          that.noMasksCache || scopedUserOptions.definitions !== undefined;
        const useEngine = typeof scopedOpts.createEngine === "function";
        const maskset = useEngine
          ? undefined
          : generateMaskSet(scopedOpts, noMasksCache);
        if (useEngine || maskset !== undefined) {
          if (el.inputmask !== undefined) {
            el.inputmask.opts.autoUnmask = true; // force autounmasking when remasking
            el.inputmask.remove();
          }
          // store inputmask instance on the input with element reference
          el.inputmask = new Inputmask(undefined, undefined, true);
          el.inputmask.opts = scopedOpts;
          el.inputmask.noMasksCache = noMasksCache;
          el.inputmask.userOptions = scopedUserOptions;
          el.inputmask.el = el;
          el.inputmask.$el = $(el);
          if (useEngine) {
            el.inputmask.engine = scopedOpts.createEngine(el.inputmask);
          }
          if (!el.inputmask.engine) {
            el.inputmask.maskset =
              maskset !== undefined
                ? maskset
                : generateMaskSet(scopedOpts, noMasksCache);
          }

          $.data(el, dataKey, that.userOptions);
          patchMask.call(el.inputmask);
        }
      }
    });
    return elems && elems[0] ? elems[0].inputmask || this : this;
  }

  /**
   * @returns {Element | undefined}
   */
  function remove() {
    if (this.el) {
      $.data(this.el, dataKey, null); // invalidate
      // writeout the value
      const cv = this.opts.autoUnmask
        ? unmaskedvalue(this.el)
        : this._valueGet(this.opts.autoUnmask);
      const emptyTpl = this.engine
        ? this.engine.getEmptyMask()
        : getBufferTemplate.call(this).join("");
      if (cv !== emptyTpl) this._valueSet(cv, this.opts.autoUnmask);
      else this._valueSet("");
      // unbind all events
      EventRuler.off(this.el);

      // restore the value property
      let valueProperty;
      if (Object.getOwnPropertyDescriptor && Object.getPrototypeOf) {
        valueProperty = Object.getOwnPropertyDescriptor(
          Object.getPrototypeOf(this.el),
          "value"
        );
        if (valueProperty) {
          if (this.__valueGet) {
            Object.defineProperty(this.el, "value", {
              get: this.__valueGet,
              set: this.__valueSet,
              configurable: true
            });
          }
        }
      } else if (
        document.__lookupGetter__ &&
        this.el.__lookupGetter__("value")
      ) {
        if (this.__valueGet) {
          this.el.__defineGetter__("value", this.__valueGet);
          this.el.__defineSetter__("value", this.__valueSet);
        }
      }
      // clear data
      this.el.inputmask = undefined;
    }
    return this.el;
  }

  Inputmask.prototype.mask = mask;
  Inputmask.prototype.remove = remove;
  Inputmask.remove = staticRemove;
  Inputmask.setValue = staticSetValue;
}

/**
 * @param {import("../core/inputmask.js").InputmaskElements} elems
 * @returns {void}
 */
function staticRemove(elems) {
  if (typeof elems === "string") {
    elems = document.getElementById(elems) || document.querySelectorAll(elems);
  }
  elems = elems.nodeName ? [elems] : elems;
  for (let i = 0; i < elems.length; i++) {
    if (elems[i].inputmask) elems[i].inputmask.remove();
  }
}

/**
 * @param {import("../core/inputmask.js").InputmaskElements} elems
 * @param {string} value
 * @returns {void}
 */
function staticSetValue(elems, value) {
  if (typeof elems === "string") {
    elems = document.getElementById(elems) || document.querySelectorAll(elems);
  }
  elems = elems.nodeName ? [elems] : elems;
  elems.forEach(function (el) {
    if (el.inputmask) el.inputmask.setValue(value);
    else $(el).trigger("setvalue", [value]);
  });
}

// read the option overrides a consumer placed on the element itself
// (data-inputmask / data-inputmask-<option> attributes)
function importAttributeOptions(npt, opts, userOptions, dataAttribute) {
  function importOption(option, optionData) {
    if (optionData !== undefined && optionData !== null) {
      if (typeof optionData === "string") {
        if (option.startsWith("on")) {
          // get function definition
          optionData = window[optionData];
        } else if (optionData === "false") optionData = false;
        else if (optionData === "true") optionData = true;
        else if (option === "mask")
          optionData = optionData.replace(/\\\\/g, "\\");
      }
      userOptions[option] = optionData;
    }
  }

  if (opts.importDataAttributes === true) {
    const dataAttrLower = dataAttribute.toLowerCase(),
      attrPrefix = dataAttrLower === "" ? "" : dataAttrLower + "-",
      attrs = npt.attributes;
    let attrOptions = null,
      attrMap = null;

    // Scan existing DOM attributes once instead of calling getAttribute()
    // for every option key (~78 keys) when the element has no mask attributes.
    if (attrs) {
      for (let i = 0, len = attrs.length; i < len; i++) {
        const attr = attrs[i],
          name = attr.name.toLowerCase();
        if (dataAttrLower !== "" && name === dataAttrLower) {
          attrOptions = attr.value;
        } else if (attrPrefix === "" || name.startsWith(attrPrefix)) {
          if (attrMap === null) attrMap = Object.create(null);
          attrMap[name.slice(attrPrefix.length)] = attr.value;
        }
      }
    }

    if (attrOptions || attrMap !== null) {
      let dataMap = null;
      if (attrOptions) {
        try {
          const parsed = JSON.parse("{" + attrOptions.replace(/'/g, '"') + "}");
          dataMap = Object.create(null);
          for (const p in parsed) {
            dataMap[p.toLowerCase()] = parsed[p];
          }
        } catch (e) {
          dataMap = null;
        }
      }

      if (dataMap !== null || attrMap !== null) {
        const getAttrVal = (key) =>
          dataMap !== null && key in dataMap
            ? dataMap[key]
            : attrMap !== null && key in attrMap
              ? attrMap[key]
              : undefined;

        const aliasData = getAttrVal("alias");
        if (aliasData !== undefined) {
          const prevAlias = userOptions.alias;
          importOption("alias", aliasData);
          if (userOptions.alias) {
            if (prevAlias && prevAlias !== userOptions.alias) {
              for (const k in opts) delete opts[k];
              $.extend(true, opts, defaults, userOptions);
            }
            resolveAlias(userOptions.alias, userOptions, opts);
          }
        }

        for (const option in opts) {
          const val = getAttrVal(option.toLowerCase());
          if (val !== undefined) importOption(option, val);
        }
      }
    }
  }
  $.extend(true, opts, userOptions);

  // handle dir=rtl
  if (npt.dir === "rtl" || opts.rightAlign) {
    npt.style.textAlign = "right";
  }

  if (npt.dir === "rtl" || opts.numericInput) {
    npt.dir = "ltr";
    npt.removeAttribute("dir");
    if (typeof opts.createEngine !== "function") {
      opts.isRTL = true;
    }
  }

  return Object.keys(userOptions).length;
}
