import defaults from "../core/defaults";
import {
  applyInputValue,
  checkVal,
  clearOptionalTail,
  commitEngineWrite,
  getDisplayEmptyMask,
  HandleNativePlaceholder,
  prepareEnginePaste,
  saveUndoState,
  writeBuffer
} from "../core/inputHandling";
import { keys } from "../core/keycode.js";
import {
  caret,
  determineNewCaretPosition,
  getBuffer,
  getBufferTemplate,
  resetMaskSet,
  translatePosition
} from "../core/positioning";
import {
  getPlaceholder,
  getTest,
  getLastValidPosition,
  isMask,
  seekNext,
  seekPrevious
} from "../core/rule-engine.js";
import {
  handleRemoveKey,
  processKeypress,
  handleRemove,
  isComplete,
  isSelection
} from "../core/validation";
import window from "../core/window";

import { iphone, mobile } from "./environment";

export { EventHandlers };

const defaultOnKeyDown = defaults.onKeyDown;

function commitEngineResult(inputmask, input, res, event) {
  const prevVal = inputmask._valueGet(true);
  commitEngineWrite(
    inputmask,
    input,
    res.value,
    res.caret,
    res.changed || res.value !== prevVal,
    event
  );
}

// Japanese IME hack #2662: desktop IMEs fire insertCompositionText followed
// by a duplicate insertText while isComposing is still true.
function shouldSkipDuplicateImeInsert(inputmask, inputType, isInsert) {
  if (
    !mobile &&
    inputmask.skipNextInsert &&
    inputType === "insertText" &&
    isInsert &&
    inputmask.isComposing
  ) {
    inputmask.skipNextInsert = false;
    return true;
  }
  inputmask.skipNextInsert =
    inputType === "insertCompositionText" && isInsert && inputmask.isComposing;
  return false;
}

function matchesReplacedSpan(oldVal, nativeVal, base, data, pos) {
  if (!base || !data || data.startsWith(base) || base.startsWith(data)) {
    return false;
  }
  let from = Math.max(0, pos - base.length);
  while (from <= pos) {
    const idx = oldVal.indexOf(base, from);
    if (idx === -1 || idx > pos) return false;
    if (
      oldVal.slice(0, idx) + data + oldVal.slice(idx + base.length) ===
      nativeVal
    ) {
      return true;
    }
    from = idx + 1;
  }
  return false;
}

function diffEngineRawInput(oldVal, nativeVal, caretPos, inputType, data) {
  if (
    inputType === "insertReplacementText" ||
    (oldVal === "" &&
      nativeVal.length > 1 &&
      inputType !== "insertCompositionText")
  ) {
    return {
      action: "replace",
      begin: 0,
      end: oldVal.length,
      inserted: nativeVal
    };
  }
  if (
    data &&
    caretPos >= data.length &&
    nativeVal.slice(caretPos - data.length, caretPos) === data
  ) {
    const begin = caretPos - data.length,
      end = oldVal.length - (nativeVal.length - caretPos);
    if (
      end >= begin &&
      oldVal.slice(0, begin) === nativeVal.slice(0, begin) &&
      oldVal.slice(end) === nativeVal.slice(caretPos)
    ) {
      const replaced = oldVal.slice(begin, end);
      if (
        replaced &&
        data.startsWith(replaced) &&
        data.length > replaced.length
      ) {
        return {
          action: "insertText",
          begin: end,
          end,
          inserted: data.slice(replaced.length)
        };
      }
      return { action: "insertText", begin, end, inserted: data };
    }
  }
  const insLen = Math.max(0, nativeVal.length - oldVal.length),
    maxPre = Math.min(
      oldVal.length,
      nativeVal.length,
      Math.max(0, caretPos - insLen)
    );
  let pre = 0,
    suf = 0;
  while (pre < maxPre && oldVal.charAt(pre) === nativeVal.charAt(pre)) pre++;
  const maxSuf = Math.min(
    oldVal.length - pre,
    nativeVal.length - pre,
    nativeVal.length - caretPos
  );
  while (
    suf < maxSuf &&
    oldVal.charAt(oldVal.length - 1 - suf) ===
      nativeVal.charAt(nativeVal.length - 1 - suf)
  ) {
    suf++;
  }
  const end = oldVal.length - suf,
    inserted = nativeVal.slice(pre, nativeVal.length - suf);
  return {
    action: !inserted && end > pre ? "delete" : "insertText",
    begin: pre,
    end,
    inserted
  };
}

const EventHandlers = {
  keyEvent: function (e, checkval, writeOut, strict, ndx) {
    const inputmask = this.inputmask || this,
      opts = inputmask.opts,
      $ = inputmask.dependencyLib,
      engine = inputmask.editor,
      input = this.nodeName ? this : inputmask.el,
      $input = input ? $(input) : undefined,
      c = e.key;

    let maskset = inputmask.maskset;
    // Browsers and password managers can fill in a field in a way that fires
    // a keydown event without any real key attached to it (it isn't an
    // actual keystroke). If we don't stop here, the code below assumes a
    // real key was pressed and crashes the page.
    if (!c) return;

    const pos = caret.call(inputmask, input);
    if (
      inputmask.composition &&
      inputmask._valueGet(true) === inputmask.composition.value
    ) {
      inputmask.composition.caret = pos;
    }
    if (!engine || opts.onKeyDown !== defaultOnKeyDown) {
      const kdResult = opts.onKeyDown.call(
        this,
        e,
        engine ? engine.getDisplayValue().split("") : getBuffer.call(inputmask),
        pos,
        opts
      );
      if (kdResult !== undefined) return kdResult;
    }

    if (engine) {
      const engineKd = engine.handleKeyDown?.(e, pos);
      if (engineKd !== undefined) {
        e.preventDefault();
        commitEngineResult(inputmask, input, engineKd, e);
        return false;
      }
    }

    // backspace, delete, and escape get special treatment
    if (
      c === keys.Backspace ||
      c === keys.Delete ||
      (iphone && c === keys.BACKSPACE_SAFARI) ||
      (e.ctrlKey && c === keys.x && (!input || !("oncut" in input)))
    ) {
      if (engine) {
        e.preventDefault();
        commitEngineResult(
          inputmask,
          input,
          engine.deleteRange(c === keys.Delete ? "delete" : "backspace", pos),
          e
        );
        return undefined;
      }
      // backspace/delete
      handleRemoveKey.call(inputmask, input, c, pos, e);
    } else if (c === keys.End || c === keys.PageDown) {
      // when END or PAGE_DOWN pressed set position at lastmatch
      e.preventDefault();
      const caretPos = engine
        ? engine.getEndCaret()
        : seekNext.call(inputmask, getLastValidPosition.call(inputmask));
      caret.call(
        inputmask,
        input,
        e.shiftKey ? pos.begin : caretPos,
        caretPos,
        true
      );
    } else if ((c === keys.Home && !e.shiftKey) || c === keys.PageUp) {
      // Home or page_up
      e.preventDefault();
      caret.call(inputmask, input, 0, e.shiftKey ? pos.begin : 0, true);
    } else if (
      ((opts.undoOnEscape && c === keys.Escape) ||
        // eslint-disable-next-line no-constant-binary-expression -- TODO: revisit, ctrl+z undo branch is disabled via `false &&`, see #762
        (false && c === keys.z && e.ctrlKey)) &&
      e.altKey !== true
    ) {
      if (engine) {
        if (
          inputmask.undoState &&
          inputmask._valueGet(true) !== inputmask.undoState.value
        ) {
          engine.restore(inputmask.undoState.snapshot);
          inputmask.clicked = 0;
          commitEngineWrite(
            inputmask,
            input,
            engine.getDisplayValue(),
            undefined,
            true
          );
        }
        if ($input) $input.trigger("click");
        return undefined;
      }
      // escape && undo && #762
      if (inputmask.undoState.snapshot) {
        inputmask.engine.restore(inputmask.undoState.snapshot);
        inputmask._valueSet(inputmask.undoState.value);
        return;
      }
      if (inputmask.undoState.branch !== maskset.branch) {
        inputmask.engine.activate(inputmask.undoState.branch);
        maskset = inputmask.maskset;
      }
      const { value, positions } = inputmask.undoState,
        typed = (vps) =>
          vps
            .map((vp) => (vp && vp.match.static !== true ? vp.input : ""))
            .join("");
      if (
        inputmask._valueGet() !== value ||
        // displayChar can hide a change in the typed value.
        typed(maskset.validPositions) !== typed(positions)
      ) {
        resetMaskSet.call(inputmask, false);
        maskset.validPositions = positions.slice();
        inputmask.clicked = 0; // position the caret as on the first click
        writeBuffer(input, value.split(""), undefined, undefined, true);
      }
      $input.trigger("click");
    } else if (
      c === keys.Insert &&
      !(e.shiftKey || e.ctrlKey) &&
      opts.insertModeToggle === true &&
      // an explicitly given insertMode wins over the INSERT key toggle
      inputmask.userOptions.insertMode === undefined
    ) {
      // insert
      if (!isSelection.call(inputmask, pos)) {
        opts.insertMode = !opts.insertMode;
        caret.call(inputmask, input, pos.begin, pos.begin);
      } else opts.insertMode = !opts.insertMode;
    } else if (opts.tabThrough === true && c === keys.Tab && !engine) {
      if (e.shiftKey === true) {
        pos.end = seekPrevious.call(inputmask, pos.end, true);
        if (getTest.call(inputmask, pos.end - 1).match.static === true) {
          pos.end--;
        }
        pos.begin = seekPrevious.call(inputmask, pos.end, true);
        if (pos.begin >= 0 && pos.end > 0) {
          e.preventDefault();
          caret.call(inputmask, input, pos.begin, pos.end);
        }
      } else {
        pos.begin = seekNext.call(inputmask, pos.begin, true);
        pos.end = seekNext.call(inputmask, pos.begin, true);
        if (pos.end < maskset.maskLength) pos.end--;
        if (pos.begin <= maskset.maskLength) {
          e.preventDefault();
          caret.call(inputmask, input, pos.begin, pos.end);
        }
      }
    } else if (!e.shiftKey && !engine) {
      if (opts.insertModeVisual && opts.insertMode === false) {
        if (c === keys.ArrowRight) {
          setTimeout(function () {
            const caretPos = caret.call(inputmask, input);
            caret.call(inputmask, input, caretPos.begin);
          }, 0);
        } else if (c === keys.ArrowLeft) {
          setTimeout(function () {
            const caretPos = {
              begin: translatePosition.call(
                inputmask,
                input.inputmask.caretPos.begin
              ),
              end: translatePosition.call(
                inputmask,
                input.inputmask.caretPos.end
              )
            };
            if (inputmask.isRTL) {
              caret.call(
                inputmask,
                input,
                caretPos.begin + (caretPos.begin === maskset.maskLength ? 0 : 1)
              );
            } else {
              caret.call(
                inputmask,
                input,
                caretPos.begin - (caretPos.begin === 0 ? 0 : 1)
              );
            }
          }, 0);
        }
      } else {
        inputmask.keyEventHook === undefined || inputmask.keyEventHook(e);
      }
    }

    inputmask.isComposing = c === keys.Process || c === keys.Unidentified;

    inputmask.ignorable = c === undefined || c.length > 1;
    return EventHandlers.keypressEvent.call(
      inputmask,
      e,
      checkval,
      writeOut,
      strict,
      ndx
    );
  },
  keypressEvent: function (e, checkval, writeOut, strict, ndx) {
    const inputmask = this.inputmask || this,
      $ = inputmask.dependencyLib,
      input = this.nodeName ? this : inputmask.el,
      $input = input ? $(input) : undefined,
      c = e.key;

    if (c && c.length === 1 && !e.ctrlKey && !e.metaKey) {
      inputmask.ignorable = false;
    }

    if (
      checkval !== true &&
      !(e.ctrlKey && e.altKey && !inputmask.ignorable) &&
      (e.ctrlKey || e.metaKey || inputmask.ignorable)
    ) {
      if (c === keys.Enter) {
        if (inputmask.undoValue !== inputmask._valueGet(true)) {
          inputmask.undoValue = inputmask._valueGet(true);
          if ($input) {
            setTimeout(function () {
              $input.trigger("change");
            }, 0);
          }
        }
      }
      return undefined;
    }
    if (inputmask.selectEditor(c, caret.call(inputmask, input))) {
      const opts = inputmask.opts,
        res = inputmask.engine.inputChar(c, caret.call(inputmask, input));
      if (input) {
        setTimeout(function () {
          opts.onKeyValidation.call(input, c, res.accepted);
        }, 0);
      } else if (typeof opts.onKeyValidation === "function") {
        opts.onKeyValidation.call(inputmask, c, res.accepted);
      }
      if (res.accepted) {
        commitEngineResult(inputmask, input, res, e);
      }
      e.preventDefault();
      return res.accepted ? res : false;
    }
    return processKeypress.call(inputmask, e, checkval, writeOut, strict, ndx);
  },
  pasteEvent: function (e) {
    const input = this,
      inputmask = this.inputmask,
      opts = inputmask.opts,
      inputValue = inputmask._valueGet(true);
    let pastedValue;

    inputmask.composition = undefined;
    if (e.clipboardData && e.clipboardData.getData) {
      pastedValue = e.clipboardData.getData("text/plain");
    }
    if (pastedValue === undefined || pastedValue === "") {
      // nothing to interpolate, let the browser handle the paste
      inputmask.pendingPaste = undefined;
      return;
    }

    if (inputmask.editor) {
      inputmask.pendingPaste = prepareEnginePaste(
        inputmask,
        pastedValue,
        caret.call(inputmask, input),
        inputValue
      );
      return;
    }

    // Compute the value the paste should produce, but do not preventDefault the
    // paste event.  Letting the native paste land and normalizing on the
    // follow-up input event keeps masked inputs from tripping the Lighthouse /
    // PageSpeed "preventing users from pasting into input fields" audit (#2823)
    // and keeps password-manager fills working.  The browser fires an input
    // event with inputType "insertFromPaste" right after a non-prevented paste.
    const caretPos = caret.call(inputmask, input, undefined, undefined, true);
    let valueBeforeCaret = inputValue.substr(0, caretPos.begin),
      valueAfterCaret = inputValue.substr(caretPos.end, inputValue.length);

    if (
      valueBeforeCaret ===
      (inputmask.isRTL
        ? getBufferTemplate.call(inputmask).slice().reverse()
        : getBufferTemplate.call(inputmask)
      )
        .slice(0, caretPos.begin)
        .join("")
    )
      valueBeforeCaret = "";
    if (
      valueAfterCaret ===
      (inputmask.isRTL
        ? getBufferTemplate.call(inputmask).slice().reverse()
        : getBufferTemplate.call(inputmask)
      )
        .slice(caretPos.end)
        .join("")
    )
      valueAfterCaret = "";

    let pasteValue = valueBeforeCaret + pastedValue + valueAfterCaret;
    if (inputmask.isRTL && opts.numericInput !== true) {
      pasteValue = pasteValue.split("");
      for (const c of getBufferTemplate.call(inputmask)) {
        if (pasteValue[0] === c) pasteValue.shift();
      }
      pasteValue = pasteValue.reverse().join("");
    }
    if (typeof opts.onBeforePaste === "function") {
      pasteValue = opts.onBeforePaste.call(inputmask, pasteValue, opts);
      if (pasteValue === false) {
        inputmask.pendingPaste = { action: "reject", value: inputValue };
        return;
      }
      if (!pasteValue) {
        pasteValue = inputValue;
      }
    }
    inputmask.pendingPaste = {
      action: "replace",
      value: pasteValue,
      selection: caretPos
    };
  },
  inputFallBackEvent: function (e) {
    // fallback when keypress is not triggered
    const inputmask = this.inputmask,
      opts = inputmask.opts,
      $ = inputmask.dependencyLib,
      charPlaceholder = "\x1F";

    if (e.inputType === "insertFromPaste" && inputmask.pendingPaste) {
      // The native paste already landed. Apply the decision from pasteEvent.
      const { action, value, selection } = inputmask.pendingPaste;
      inputmask.pendingPaste = undefined;
      if (action === "reject") {
        if (inputmask.editor) inputmask._valueSet(value, true);
        else applyInputValue(this, value, undefined, false, true);
      } else if (!inputmask.editor) {
        const chars = value.toString().split("");
        checkVal(this, true, false, chars, e, selection?.begin > 0);
      } else if (action === "replace") {
        applyInputValue(this, value, e, false, true);
      } else {
        const res = inputmask.engine.paste(value, selection);
        commitEngineResult(inputmask, this, res, e);
      }
      return false;
    }

    if (
      inputmask.editor?.labels &&
      !inputmask.engine.getDisplayValue() &&
      e.data
    )
      inputmask.selectEditor(e.data);
    if (inputmask.editor) {
      const oldVal = inputmask.engine.getDisplayValue(),
        nativeVal = inputmask._valueGet(true),
        nativeCaret = caret.call(inputmask, this),
        comp = inputmask.composition;
      inputmask.composition = undefined;
      if (nativeVal !== oldVal) {
        const compData = e.data ?? comp?.lastData ?? "",
          staleComp =
            e.inputType === "insertCompositionText" &&
            comp &&
            comp.value === oldVal &&
            comp.caret.begin === comp.caret.end &&
            matchesReplacedSpan(
              oldVal,
              nativeVal,
              comp.base,
              compData,
              comp.caret.begin
            ),
          diff = staleComp
            ? {
                action: "insertText",
                begin: comp.caret.begin,
                end: comp.caret.end,
                inserted: Array.from(compData).pop()
              }
            : diffEngineRawInput(
                oldVal,
                nativeVal,
                nativeCaret.begin ?? nativeVal.length,
                e.inputType,
                e.data
              );
        if (this.getRootNode().activeElement !== this) {
          this.focus();
        }
        // Restoring oldVal changes the native value, which ends an open
        // browser IME composition even when the masked output matches nativeVal.
        inputmask._valueSet(oldVal, true);
        caret.call(inputmask, this, diff.begin, diff.end, true);

        if (
          shouldSkipDuplicateImeInsert(
            inputmask,
            e.inputType,
            diff.action === "insertText"
          )
        ) {
          return false;
        }

        if (!inputmask.selectEditor(diff.inserted, diff)) {
          inputmask.input(diff.inserted);
          e.preventDefault();
          return;
        }
        const res = inputmask.engine.applyRawInput(diff, e.inputType);
        commitEngineResult(inputmask, this, res, e);
        setTimeout(function () {
          // #2195 trigger keyup to help some other plugins to track changes
          inputmask.$el.trigger("keyup");
        }, 0);
        e.preventDefault();
      }
      return undefined;
    }

    // console.log(e.inputType);

    function analyseChanges(inputValue, buffer, caretPos) {
      const frontPart = inputValue.substr(0, caretPos.begin).split(""),
        backPart = inputValue.substr(caretPos.begin).split(""),
        frontBufferPart = buffer.substr(0, caretPos.begin).split(""),
        backBufferPart = buffer.substr(caretPos.begin).split(""),
        fpl =
          frontPart.length >= frontBufferPart.length
            ? frontPart.length
            : frontBufferPart.length,
        bpl =
          backPart.length >= backBufferPart.length
            ? backPart.length
            : backBufferPart.length,
        data = [],
        marker = "\x1E";
      let bl,
        i,
        action = "",
        placeholder;

      // align buffers
      while (frontPart.length < fpl) frontPart.push(marker);
      while (frontBufferPart.length < fpl) frontBufferPart.push(marker);
      while (backPart.length < bpl) backPart.unshift(marker);
      while (backBufferPart.length < bpl) backBufferPart.unshift(marker);

      const newBuffer = frontPart.concat(backPart),
        oldBuffer = frontBufferPart.concat(backBufferPart);

      // console.log("N " + newBuffer);
      // console.log("O " + oldBuffer);

      for (i = 0, bl = newBuffer.length; i < bl; i++) {
        placeholder = getPlaceholder.call(
          inputmask,
          translatePosition.call(inputmask, i)
        );
        switch (action) {
          case "insertText":
            if (
              oldBuffer[i - 1] === newBuffer[i] &&
              caretPos.begin === newBuffer.length - 1
            ) {
              data.push(newBuffer[i]);
            }
            i = bl;
            break;
          case "insertReplacementText":
            if (newBuffer[i] === marker) {
              // extend selection
              caretPos.end++;
            } else {
              // breakout loop
              i = bl;
            }
            break;
          case "deleteContentBackward":
            if (newBuffer[i] === marker) {
              caretPos.end++;
            } else {
              // breakout loop
              i = bl;
            }
            break;
          default:
            if (newBuffer[i] !== oldBuffer[i]) {
              if (
                (newBuffer[i + 1] === marker ||
                  newBuffer[i + 1] === placeholder ||
                  newBuffer[i + 1] === undefined) &&
                ((oldBuffer[i] === placeholder &&
                  oldBuffer[i + 1] === marker) ||
                  oldBuffer[i] === marker)
              ) {
                // basic insert
                action = "insertText";
                data.push(newBuffer[i]);
                caretPos.begin--;
                caretPos.end--;
              } else if (
                oldBuffer[i + 1] === marker &&
                oldBuffer[i] === newBuffer[i + 1]
              ) {
                // insert between
                action = "insertText";
                data.push(newBuffer[i]);
                caretPos.begin--;
                caretPos.end--;
              } else if (
                newBuffer[i] !== placeholder &&
                newBuffer[i] !== marker &&
                (newBuffer[i + 1] === marker ||
                  (oldBuffer[i] !== newBuffer[i] &&
                    oldBuffer[i + 1] ===
                      newBuffer[i + 1])) /* single char replacement */
              ) {
                // replace selection
                action = "insertReplacementText";
                data.push(newBuffer[i]);
                caretPos.begin--;
              } else if (
                newBuffer[i] === marker &&
                !e.inputType?.startsWith("insert")
              ) {
                // delete~backspace
                action = "deleteContentBackward";
                if (
                  isMask.call(
                    inputmask,
                    translatePosition.call(inputmask, i),
                    true
                  ) ||
                  oldBuffer[i] === opts.radixPoint
                )
                  caretPos.end++;
              } else {
                i = bl;
              }
            }
            break;
        }
      }

      return {
        action,
        data,
        caret: caretPos
      };
    }

    const input = this,
      inputValue = input.inputmask._valueGet(true),
      buffer = (
        inputmask.isRTL
          ? getBuffer.call(inputmask).slice().reverse()
          : getBuffer.call(inputmask)
      ).join(""),
      caretPos = caret.call(inputmask, input, undefined, undefined, true);
    let changes, keydown;

    if (buffer !== inputValue) {
      const charBeforeCaret = inputValue.charAt(caretPos.begin - 1),
        nptValue = inputValue.split("");
      if (charBeforeCaret !== "" && nptValue.length > buffer.length) {
        nptValue[caretPos.begin - 1] = charPlaceholder;
      }
      changes = analyseChanges(nptValue.join(""), buffer, caretPos);
      if (input.getRootNode().activeElement !== input) {
        input.focus();
      }
      writeBuffer(input, getBuffer.call(inputmask));
      caret.call(inputmask, input, caretPos.begin, caretPos.end, true);

      if (
        shouldSkipDuplicateImeInsert(
          inputmask,
          e.inputType,
          changes.action === "insertText"
        )
      ) {
        return false;
      }

      switch (changes.action) {
        case "insertText":
        case "insertReplacementText":
          changes.data.forEach(function (entry, ndx) {
            const keypress = new $.Event("keypress");
            keypress.key = entry === charPlaceholder ? charBeforeCaret : entry;
            inputmask.ignorable = false; // make sure ignorable is ignored ;-)
            EventHandlers.keypressEvent.call(input, keypress);
          });
          setTimeout(function () {
            // #2195 trigger keyup to help some other plugins to track changes
            inputmask.$el.trigger("keyup");
          }, 0);
          break;
        case "deleteContentBackward":
          keydown = new $.Event("keydown");
          keydown.key = keys.Backspace;
          EventHandlers.keyEvent.call(input, keydown);
          break;
        default:
          applyInputValue(input, inputValue, e, false, true);
          caret.call(inputmask, input, caretPos.begin, caretPos.end, true);
          break;
      }

      e.preventDefault();
    }
  },
  setValueEvent: function (e) {
    const inputmask = this.inputmask,
      $ = inputmask.dependencyLib,
      input = this;
    let value = e && e.detail ? e.detail[0] : arguments[1];
    const hasExplicit = value !== undefined;
    if (!hasExplicit) value = inputmask._valueGet(true);
    let isMasked = true;

    if (inputmask.editor) {
      isMasked = hasExplicit
        ? false
        : (!inputmask.opts.autoUnmask &&
            value === inputmask.engine.getDisplayValue()) ||
          undefined;
    } else if (
      hasExplicit &&
      typeof inputmask.opts.onBeforeMask === "function"
    ) {
      value =
        inputmask.opts.onBeforeMask.call(inputmask, value, inputmask.opts) ||
        value;
    }

    applyInputValue(input, value, new $.Event("input"), hasExplicit, isMasked);

    if ((e.detail && e.detail[1] !== undefined) || arguments[2] !== undefined) {
      caret.call(inputmask, input, e.detail ? e.detail[1] : arguments[2]);
    }
  },
  focusEvent: function (e) {
    const inputmask = this.inputmask,
      opts = inputmask.opts,
      input = this,
      nptValue = inputmask && inputmask._valueGet();

    if (opts.showMaskOnFocus) {
      // Rewriting the value clears the selection made by Tab.
      const keepSelection =
        opts.positionCaretOnTab === false &&
        nptValue !== "" &&
        input.selectionStart === 0 &&
        input.selectionEnd === nptValue.length;
      if (inputmask.editor) {
        const res = inputmask.engine.onFocus();
        if (nptValue !== res.value) {
          inputmask._valueSet(res.value, true);
          caret.call(
            inputmask,
            input,
            keepSelection ? { begin: 0, end: res.value.length } : res.caret
          );
        }
      } else {
        const buffer = getBuffer.call(inputmask);
        if (nptValue !== buffer.join("")) {
          writeBuffer(
            input,
            buffer,
            keepSelection
              ? { begin: 0, end: buffer.length }
              : seekNext.call(inputmask, getLastValidPosition.call(inputmask))
          );
        }
      }
    }
    const needsTabCaret = inputmask.editor
      ? !inputmask.engine.isComplete() || !inputmask.engine.hasValue()
      : !isComplete.call(inputmask, getBuffer.call(inputmask)) ||
        getLastValidPosition.call(inputmask) === -1;
    if (
      opts.positionCaretOnTab === true &&
      inputmask.mouseEnter === false &&
      needsTabCaret
    ) {
      EventHandlers.clickEvent.apply(input, [e, true]);
    }
    inputmask.undoValue = inputmask && inputmask._valueGet(true);
    saveUndoState.call(inputmask);
  },
  invalidEvent: function (e) {
    this.inputmask.validationEvent = true;
  },
  mouseleaveEvent: function () {
    const inputmask = this.inputmask,
      opts = inputmask.opts,
      input = this;
    inputmask.mouseEnter = false;
    if (
      opts.clearMaskOnLostFocus &&
      input.getRootNode().activeElement !== input &&
      input.placeholder === getDisplayEmptyMask(inputmask)
    ) {
      inputmask.syncPlaceholder = undefined;
      HandleNativePlaceholder(input, inputmask.originalPlaceholder);
    }
  },
  clickEvent: function (e, tabbed) {
    const inputmask = this.inputmask;
    if (e.type === "click") inputmask.clicked++;

    const input = this;
    if (input.getRootNode().activeElement === input) {
      const newCaretPosition = inputmask.editor
        ? inputmask.engine.getClickCaret(caret.call(inputmask, input), tabbed)
        : determineNewCaretPosition.call(
            inputmask,
            caret.call(inputmask, input),
            tabbed
          );
      if (newCaretPosition !== undefined) {
        caret.call(inputmask, input, newCaretPosition);
      }
    }
  },
  compositionStartEvent: function (e) {
    const inputmask = this.inputmask;
    if (!inputmask?.editor) return;
    const val = inputmask._valueGet(true),
      sel = caret.call(inputmask, this),
      data = e.data || "";
    inputmask.composition = {
      value: val,
      caret: sel,
      base: sel.begin === sel.end && data && val.includes(data) ? data : "",
      lastData: data
    };
  },
  compositionUpdateEvent: function (e) {
    const inputmask = this.inputmask,
      comp = inputmask?.composition;
    if (!comp) return;
    const data = e.data || "";
    comp.lastData = data;
    if (
      !comp.base &&
      data &&
      comp.caret.begin === comp.caret.end &&
      inputmask._valueGet(true) === comp.value &&
      comp.value.includes(data)
    ) {
      comp.base = data;
    }
  },
  compositionEndEvent: function () {
    if (this.inputmask) this.inputmask.composition = undefined;
  },
  cutEvent: function (e) {
    const inputmask = this.inputmask,
      maskset = inputmask.maskset,
      input = this,
      pos = caret.call(inputmask, input);
    inputmask.composition = undefined;
    const // correct clipboardData
      clipDataText = inputmask.editor
        ? inputmask.engine.getDisplayValue().slice(pos.begin, pos.end)
        : (inputmask.isRTL
            ? getBuffer.call(inputmask).slice(pos.end, pos.begin).reverse()
            : getBuffer.call(inputmask).slice(pos.begin, pos.end)
          ).join(""),
      // jQuery wraps the native event, only the original one exposes the
      // clipboardData (same as pasteEvent)
      clipboardData =
        e.clipboardData || (e.originalEvent && e.originalEvent.clipboardData);
    if (clipboardData && clipboardData.setData) {
      // the native cut is cancelled below, so the payload has to be written
      // here; setData also works on a non-secure page where the Clipboard API
      // is undefined
      clipboardData.setData("text/plain", clipDataText);
    } else if (window.navigator && window.navigator.clipboard) {
      window.navigator.clipboard.writeText(clipDataText).catch(function () {
        // clipboard permission refused, the selection is still removed below
      });
    }
    // the mask already removed the selection, keep the browser from deleting
    // it a second time on the rewritten buffer; unlike paste, which is left to
    // the native action (see pasteEvent) #1314
    e.preventDefault();
    if (inputmask.editor) {
      const res = inputmask.engine.deleteRange("cut", pos);
      commitEngineResult(inputmask, input, res, e);
      return;
    }
    handleRemove.call(inputmask, input, keys.Delete, pos);
    writeBuffer(
      input,
      getBuffer.call(inputmask),
      maskset.p,
      e,
      inputmask.undoValue !== inputmask._valueGet(true)
    );
  },
  blurEvent: function (e) {
    const inputmask = this.inputmask,
      opts = inputmask.opts,
      $ = inputmask.dependencyLib;
    inputmask.clicked = 0;
    inputmask.composition = undefined;

    const $input = $(this),
      input = this;
    if (input.inputmask) {
      const emptyTpl = getDisplayEmptyMask(inputmask);
      if (input.placeholder === emptyTpl) {
        inputmask.syncPlaceholder = undefined;
        HandleNativePlaceholder(input, inputmask.originalPlaceholder);
      }

      if (inputmask.editor) {
        if (inputmask._valueGet(true) !== "" || inputmask.engine.hasValue()) {
          const res = inputmask.engine.onBlur();
          if (res.incomplete) {
            setTimeout(function () {
              $input.trigger("incomplete");
            }, 0);
          }
          commitEngineWrite(inputmask, input, res.value, undefined, false, e);
        }
      } else {
        const nptValue = input.inputmask._valueGet();
        let buffer = getBuffer.call(inputmask).slice();

        if (nptValue !== "") {
          if (opts.clearMaskOnLostFocus) {
            if (
              getLastValidPosition.call(inputmask) === -1 &&
              nptValue === getBufferTemplate.call(inputmask).join("")
            ) {
              buffer = [];
            } else {
              // clearout optional tail of the mask
              clearOptionalTail.call(inputmask, buffer);
            }
          }
          if (isComplete.call(inputmask, buffer) === false) {
            setTimeout(function () {
              $input.trigger("incomplete");
            }, 0);
            if (opts.clearIncomplete) {
              resetMaskSet.call(inputmask, false);
              if (opts.clearMaskOnLostFocus) {
                buffer = [];
              } else {
                buffer = getBufferTemplate.call(inputmask).slice();
              }
            }
          }

          writeBuffer(input, buffer, undefined, e);
        }
      }

      const nptValue = inputmask._valueGet(true);
      if (inputmask.undoValue !== nptValue) {
        const hasValue = inputmask.editor
          ? inputmask.engine.hasValue()
          : inputmask.maskset.validPositions.length > 0;
        if (nptValue !== "" || inputmask.undoValue !== emptyTpl || hasValue) {
          inputmask.undoValue = nptValue;
          $input.trigger("change");
        }
      }
    }
  },
  mouseenterEvent: function () {
    const inputmask = this.inputmask,
      { showMaskOnHover } = inputmask.opts,
      input = this;
    inputmask.mouseEnter = true;
    if (input.getRootNode().activeElement !== input && showMaskOnHover) {
      inputmask.originalPlaceholder = input.placeholder;
      let template = getDisplayEmptyMask(inputmask);
      HandleNativePlaceholder(input, template);
      // The unresolved label can have an empty template under JIT.
      if (inputmask.engine?.labels)
        inputmask.syncPlaceholder = (value) => {
          if (input.placeholder !== template) return;
          template = value;
          HandleNativePlaceholder(input, value);
        };
    }
  },
  submitEvent: function () {
    // trigger change on submit if any
    const inputmask = this.inputmask,
      opts = inputmask.opts,
      engine = inputmask.editor;

    if (inputmask.undoValue !== inputmask._valueGet(true)) {
      inputmask.$el.trigger("change");
    }
    if (
      (engine
        ? !engine.hasValue()
        : /* opts.clearMaskOnLostFocus && */ getLastValidPosition.call(
            inputmask
          ) === -1) &&
      inputmask._valueGet(true) === getDisplayEmptyMask(inputmask)
    ) {
      inputmask._valueSet("", true); // clear masktemplete on submit and still has focus
    }
    if (
      opts.clearIncomplete &&
      (engine
        ? !engine.isComplete()
        : isComplete.call(inputmask, getBuffer.call(inputmask)) === false)
    ) {
      inputmask._valueSet("", true);
    }
    if (opts.removeMaskOnSubmit) {
      inputmask._valueSet(inputmask.unmaskedvalue(), true);
      setTimeout(function () {
        if (engine) {
          inputmask._valueSet(engine.getDisplayValue(), true);
        } else {
          writeBuffer(inputmask.el, getBuffer.call(inputmask));
        }
      }, 0);
    }
  },
  resetEvent: function () {
    const inputmask = this.inputmask;

    inputmask.refreshValue = true; // indicate a forced refresh when there is a call to the value before leaving the triggering event fn
    setTimeout(function () {
      applyInputValue(inputmask.el, inputmask._valueGet(true));
    }, 0);
  }
};
