import {
  applyInputValue,
  checkVal,
  clearOptionalTail,
  HandleNativePlaceholder,
  saveUndoState,
  writeBuffer
} from "../core/inputHandling";
import { keys } from "../core/keycode.js";
import {
  caret,
  determineInitialCaretPosition,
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

function commitEngineResult(inputmask, input, res, triggerEvents, event) {
  const $ = inputmask.dependencyLib;
  const prevVal = inputmask._valueGet(true);
  const bw = event
    ? inputmask.engine.applyBeforeWrite(event, res.value, res.caret)
    : { value: res.value, caret: res.caret };
  const finalVal = bw.value;
  const finalCaret = bw.caret;
  const didChange = res.changed || finalVal !== prevVal;
  inputmask._valueSet(finalVal, true);
  if (finalCaret !== undefined) {
    caret.call(inputmask, input, finalCaret);
  }
  if (triggerEvents && didChange && input && input.nodeName) {
    const $input = $(input);
    input.inputmask.skipInputEvent = true;
    $input.trigger("input");
    if (inputmask.undoValue !== finalVal) {
      inputmask.undoValue = finalVal;
      $input.trigger("change");
    }
    setTimeout(function () {
      if (finalVal === inputmask.engine.getEmptyMask() || finalVal === "") {
        $input.trigger("cleared");
      } else if (inputmask.engine.isComplete()) {
        $input.trigger("complete");
      }
    }, 0);
  }
}

const EventHandlers = {
  keyEvent: function (e, checkval, writeOut, strict, ndx) {
    const inputmask = this.inputmask || this,
      opts = inputmask.opts,
      $ = inputmask.dependencyLib,
      maskset = inputmask.maskset,
      input = this.nodeName ? this : inputmask.el,
      $input = input ? $(input) : undefined,
      c = e.key;

    // Browsers and password managers can fill in a field in a way that fires
    // a keydown event without any real key attached to it (it isn't an
    // actual keystroke). If we don't stop here, the code below assumes a
    // real key was pressed and crashes the page.
    if (!c) return;

    if (inputmask.engine) {
      const engine = inputmask.engine;
      const pos = caret.call(inputmask, input);
      const kdResult = opts.onKeyDown.call(
        this,
        e,
        engine.getDisplayValue().split(""),
        pos,
        opts
      );
      if (kdResult !== undefined) return kdResult;

      const engineKd = engine.handleKeyDown(e, pos);
      if (engineKd !== undefined) {
        e.preventDefault();
        commitEngineResult(inputmask, input, engineKd, true, e);
        return false;
      }

      if (
        c === keys.Backspace ||
        c === keys.Delete ||
        (iphone && c === keys.BACKSPACE_SAFARI) ||
        (e.ctrlKey && c === keys.x && (!input || !("oncut" in input)))
      ) {
        e.preventDefault();
        const dir = c === keys.Delete ? "delete" : "backspace";
        const res = engine.deleteRange(dir, pos);
        commitEngineResult(inputmask, input, res, true, e);
        return undefined;
      } else if (c === keys.End || c === keys.PageDown) {
        e.preventDefault();
        const caretPos = engine.getEndCaret();
        caret.call(
          inputmask,
          input,
          e.shiftKey ? pos.begin : caretPos,
          caretPos,
          true
        );
        return undefined;
      } else if ((c === keys.Home && !e.shiftKey) || c === keys.PageUp) {
        e.preventDefault();
        const homePos = engine.getHomeCaret();
        caret.call(
          inputmask,
          input,
          homePos,
          e.shiftKey ? pos.begin : homePos,
          true
        );
        return undefined;
      } else if (opts.undoOnEscape && c === keys.Escape && e.altKey !== true) {
        if (
          inputmask.undoState &&
          inputmask._valueGet(true) !== inputmask.undoState.display
        ) {
          engine.restore(inputmask.undoState);
          inputmask.clicked = 0;
          inputmask._valueSet(engine.getDisplayValue(), true);
          if ($input) {
            input.inputmask.skipInputEvent = true;
            $input.trigger("input");
            if (inputmask.undoValue !== engine.getDisplayValue()) {
              inputmask.undoValue = engine.getDisplayValue();
              $input.trigger("change");
            }
          }
        }
        if ($input) $input.trigger("click");
        return undefined;
      } else if (
        c === keys.Insert &&
        !(e.shiftKey || e.ctrlKey) &&
        opts.insertModeToggle === true &&
        inputmask.userOptions.insertMode === undefined
      ) {
        opts.insertMode = !opts.insertMode;
        engine.config.insertMode = opts.insertMode;
        if (pos.begin === pos.end) {
          caret.call(inputmask, input, pos.begin, pos.begin);
        }
        return undefined;
      }

      inputmask.isComposing = c === keys.Process || c === keys.Unidentified;
      inputmask.ignorable = c === undefined || c.length > 1;
      if (c.length === 1 && !e.ctrlKey && !e.metaKey) {
        inputmask.ignorable = false;
      }
      if (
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

      const res = engine.inputChar(c, pos);
      if (input) {
        setTimeout(function () {
          opts.onKeyValidation.call(input, c, res.accepted);
        }, 0);
      } else if (typeof opts.onKeyValidation === "function") {
        opts.onKeyValidation.call(inputmask, c, res.accepted);
      }
      if (res.accepted) {
        commitEngineResult(inputmask, input, res, true, e);
      }
      e.preventDefault();
      return res.accepted ? res : false;
    }

    const pos = caret.call(inputmask, input),
      kdResult = opts.onKeyDown.call(
        this,
        e,
        getBuffer.call(inputmask),
        pos,
        opts
      );
    if (kdResult !== undefined) return kdResult;

    // backspace, delete, and escape get special treatment
    if (
      c === keys.Backspace ||
      c === keys.Delete ||
      (iphone && c === keys.BACKSPACE_SAFARI) ||
      (e.ctrlKey && c === keys.x && (!input || !("oncut" in input)))
    ) {
      // backspace/delete
      handleRemoveKey.call(inputmask, input, c, pos, e);
    } else if (c === keys.End || c === keys.PageDown) {
      // when END or PAGE_DOWN pressed set position at lastmatch
      e.preventDefault();
      const caretPos = seekNext.call(
        inputmask,
        getLastValidPosition.call(inputmask)
      );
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
      // escape && undo && #762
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
    } else if (opts.tabThrough === true && c === keys.Tab) {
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
    } else if (!e.shiftKey) {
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
    return processKeypress.call(inputmask, e, checkval, writeOut, strict, ndx);
  },
  pasteEvent: function (e) {
    const input = this,
      inputmask = this.inputmask,
      opts = inputmask.opts,
      inputValue = inputmask._valueGet(true);
    let pastedValue;

    if (e.clipboardData && e.clipboardData.getData) {
      pastedValue = e.clipboardData.getData("text/plain");
    }
    if (pastedValue === undefined || pastedValue === "") {
      // nothing to interpolate, let the browser handle the paste
      inputmask.pasteValue = undefined;
      return;
    }

    if (inputmask.engine) {
      const sel = caret.call(inputmask, input);
      let pasteVal = pastedValue;
      if (inputmask.engine.config.hasCustomOnBeforePaste) {
        const combined =
          inputValue.slice(0, sel.begin) +
          pastedValue +
          inputValue.slice(sel.end);
        const pre = opts.onBeforePaste.call(inputmask, combined, opts);
        if (pre === false) {
          inputmask.pasteValue = false;
          inputmask.pasteInputValue = inputValue;
          return;
        }
        if (pre !== undefined && pre !== null) {
          pasteVal = pre;
          inputmask.pasteReplaceAll = true;
        }
      } else {
        inputmask.pasteReplaceAll = false;
      }
      inputmask.pasteValue = pasteVal;
      inputmask.pasteSelection = sel;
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
        inputmask.pasteValue = false;
        inputmask.pasteInputValue = inputValue;
        return;
      }
      if (!pasteValue) {
        pasteValue = inputValue;
      }
    }
    inputmask.pasteValue = pasteValue;
  },
  inputFallBackEvent: function (e) {
    // fallback when keypress is not triggered
    const inputmask = this.inputmask,
      opts = inputmask.opts,
      $ = inputmask.dependencyLib,
      charPlaceholder = "\x1F";

    if (inputmask.engine) {
      if (
        e.inputType === "insertFromPaste" &&
        inputmask.pasteValue !== undefined
      ) {
        const pv = inputmask.pasteValue,
          prevVal = inputmask.pasteInputValue,
          sel = inputmask.pasteSelection,
          replaceAll = inputmask.pasteReplaceAll;
        inputmask.pasteValue = undefined;
        inputmask.pasteInputValue = undefined;
        inputmask.pasteSelection = undefined;
        inputmask.pasteReplaceAll = false;
        if (pv === false) {
          inputmask._valueSet(prevVal, true);
        } else if (replaceAll) {
          applyInputValue(this, pv, e, false, true);
        } else {
          const res = inputmask.engine.paste(pv, sel);
          commitEngineResult(inputmask, this, res, true, e);
        }
        return false;
      }
      const nativeVal = inputmask._valueGet(true),
        nativeCaret = caret.call(inputmask, this);
      if (nativeVal !== inputmask.engine.getDisplayValue()) {
        if (this.getRootNode().activeElement !== this) {
          this.focus();
        }
        const res = inputmask.engine.applyRawInput(
          nativeVal,
          nativeCaret,
          e.inputType,
          e.data
        );
        commitEngineResult(inputmask, this, res, true, e);
        setTimeout(function () {
          // #2195 trigger keyup to help some other plugins to track changes
          inputmask.$el.trigger("keyup");
        }, 0);
        e.preventDefault();
      }
      return undefined;
    }

    if (
      e.inputType === "insertFromPaste" &&
      inputmask.pasteValue !== undefined
    ) {
      // apply the paste computed in pasteEvent, the native (unprevented) paste
      // already landed and this normalizes it to the mask
      const pasteValue = inputmask.pasteValue,
        pasteInputValue = inputmask.pasteInputValue;
      inputmask.pasteValue = undefined;
      inputmask.pasteInputValue = undefined;
      if (pasteValue === false) {
        // onBeforePaste rejected the paste -> restore the previous value
        applyInputValue(this, pasteInputValue, undefined, false, true);
      } else {
        checkVal(this, true, false, pasteValue.toString().split(""), e);
      }
      return false;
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

      // Japanese IME hack #2662
      if (
        !mobile &&
        inputmask.skipNextInsert &&
        e.inputType === "insertText" &&
        changes.action === "insertText" &&
        inputmask.isComposing
      ) {
        return false;
      }
      if (
        e.inputType === "insertCompositionText" &&
        changes.action === "insertText" &&
        inputmask.isComposing
      ) {
        inputmask.skipNextInsert = true;
      } else {
        inputmask.skipNextInsert = false;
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
    const hasExplicit =
      (e && e.detail ? e.detail[0] : arguments[1]) !== undefined;
    let value = e && e.detail ? e.detail[0] : arguments[1];

    if (inputmask.engine) {
      if (!hasExplicit) {
        value = input.inputmask._valueGet(true);
      }
      applyInputValue(input, value, new $.Event("input"), hasExplicit);
      if (
        (e.detail && e.detail[1] !== undefined) ||
        arguments[2] !== undefined
      ) {
        caret.call(inputmask, input, e.detail ? e.detail[1] : arguments[2]);
      }
      return;
    }

    if (value === undefined) {
      value = input.inputmask._valueGet(true);
    } else if (typeof inputmask.opts.onBeforeMask === "function") {
      value =
        inputmask.opts.onBeforeMask.call(inputmask, value, inputmask.opts) ||
        value;
    }

    applyInputValue(input, value, new $.Event("input"), hasExplicit, true);

    if ((e.detail && e.detail[1] !== undefined) || arguments[2] !== undefined) {
      caret.call(inputmask, input, e.detail ? e.detail[1] : arguments[2]);
    }
  },
  focusEvent: function (e) {
    const inputmask = this.inputmask,
      opts = inputmask.opts,
      input = this,
      nptValue = inputmask && inputmask._valueGet();

    if (inputmask.engine) {
      if (opts.showMaskOnFocus) {
        const res = inputmask.engine.onFocus();
        if (nptValue !== res.value) {
          const keepSelection =
            opts.positionCaretOnTab === false &&
            nptValue !== "" &&
            input.selectionStart === 0 &&
            input.selectionEnd === nptValue.length;
          inputmask._valueSet(res.value, true);
          caret.call(
            inputmask,
            input,
            keepSelection ? { begin: 0, end: res.value.length } : res.caret
          );
        }
      }
      if (
        opts.positionCaretOnTab === true &&
        inputmask.mouseEnter === false &&
        (!inputmask.engine.isComplete() || !inputmask.engine.hasValue())
      ) {
        EventHandlers.clickEvent.apply(input, [e, true]);
      }
      inputmask.undoValue = inputmask._valueGet(true);
      saveUndoState.call(inputmask);
      return;
    }

    if (opts.showMaskOnFocus) {
      const buffer = getBuffer.call(inputmask);
      if (nptValue !== buffer.join("")) {
        // Rewriting the value clears the selection made by Tab.
        const keepSelection =
          opts.positionCaretOnTab === false &&
          nptValue !== "" &&
          input.selectionStart === 0 &&
          input.selectionEnd === nptValue.length;
        writeBuffer(
          input,
          buffer,
          keepSelection
            ? { begin: 0, end: buffer.length }
            : determineInitialCaretPosition.call(inputmask)
        );
      } /* else if (mouseEnter === false) { //only executed on focus without mouseenter
					caret(input, seekNext(getLastValidPosition()));
				} */
    }
    if (
      opts.positionCaretOnTab === true &&
      inputmask.mouseEnter === false &&
      (!isComplete.call(inputmask, getBuffer.call(inputmask)) ||
        getLastValidPosition.call(inputmask) === -1)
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
      input.getRootNode().activeElement !== input
    ) {
      const bufferTemplate = inputmask.engine
        ? inputmask.engine.getEmptyMask()
        : (inputmask.isRTL
            ? getBufferTemplate.call(inputmask).slice().reverse()
            : getBufferTemplate.call(inputmask)
          ).join("");
      if (input.placeholder === bufferTemplate) {
        HandleNativePlaceholder(input, inputmask.originalPlaceholder);
      }
    }
  },
  clickEvent: function (e, tabbed) {
    const inputmask = this.inputmask;
    if (e.type === "click") inputmask.clicked++;

    const input = this;
    if (input.getRootNode().activeElement === input) {
      const newCaretPosition = inputmask.engine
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
  cutEvent: function (e) {
    const inputmask = this.inputmask,
      maskset = inputmask.maskset,
      input = this,
      pos = caret.call(inputmask, input),
      // correct clipboardData
      clipDataText = inputmask.engine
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
    if (inputmask.engine) {
      const res = inputmask.engine.deleteRange("cut", pos);
      commitEngineResult(inputmask, input, res, true, e);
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

    const $input = $(this),
      input = this;
    if (input.inputmask) {
      if (inputmask.engine) {
        const emptyTpl = inputmask.engine.getEmptyMask();
        if (input.placeholder === emptyTpl) {
          HandleNativePlaceholder(input, inputmask.originalPlaceholder);
        }
        const hadText = inputmask._valueGet(true) !== "";
        if (hadText || inputmask.engine.hasValue()) {
          const res = inputmask.engine.onBlur();
          if (res.incomplete) {
            setTimeout(function () {
              $input.trigger("incomplete");
            }, 0);
          }
          const bw = inputmask.engine.applyBeforeWrite(e, res.value, undefined);
          inputmask._valueSet(bw.value, true);
        }
        const nptValue = inputmask._valueGet(true);
        if (inputmask.undoValue !== nptValue) {
          if (
            nptValue !== "" ||
            inputmask.undoValue !== emptyTpl ||
            (inputmask.undoValue === emptyTpl && inputmask.engine.hasValue())
          ) {
            inputmask.undoValue = nptValue;
            $input.trigger("change");
          }
        }
        return;
      }
      const bufferTemplate = (
        inputmask.isRTL
          ? getBufferTemplate.call(inputmask).slice().reverse()
          : getBufferTemplate.call(inputmask)
      ).join("");
      if (input.placeholder === bufferTemplate) {
        HandleNativePlaceholder(input, inputmask.originalPlaceholder);
      }
      let nptValue = input.inputmask._valueGet(),
        buffer = getBuffer.call(inputmask).slice();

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

      nptValue = inputmask._valueGet(true);
      if (inputmask.undoValue !== nptValue) {
        const bufferTemplateStr = (
          inputmask.isRTL
            ? getBufferTemplate.call(inputmask).slice().reverse()
            : getBufferTemplate.call(inputmask)
        ).join("");

        if (
          nptValue !== "" ||
          inputmask.undoValue !== bufferTemplateStr ||
          (inputmask.undoValue === bufferTemplateStr &&
            inputmask.maskset.validPositions.length > 0)
        ) {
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
    if (input.getRootNode().activeElement !== input) {
      const bufferTemplate = inputmask.engine
        ? inputmask.engine.getEmptyMask()
        : (inputmask.isRTL
            ? getBufferTemplate.call(inputmask).slice().reverse()
            : getBufferTemplate.call(inputmask)
          ).join("");
      if (showMaskOnHover) {
        inputmask.originalPlaceholder = input.placeholder;
        HandleNativePlaceholder(input, bufferTemplate);
      }
    }
  },
  submitEvent: function () {
    // trigger change on submit if any
    const inputmask = this.inputmask,
      opts = inputmask.opts;

    if (inputmask.undoValue !== inputmask._valueGet(true)) {
      inputmask.$el.trigger("change");
    }
    if (inputmask.engine) {
      if (
        !inputmask.engine.hasValue() &&
        inputmask._valueGet(true) === inputmask.engine.getEmptyMask()
      ) {
        inputmask._valueSet("", true);
      }
      if (opts.clearIncomplete && !inputmask.engine.isComplete()) {
        inputmask._valueSet("", true);
      }
      if (opts.removeMaskOnSubmit) {
        inputmask._valueSet(inputmask.unmaskedvalue(), true);
        setTimeout(function () {
          inputmask._valueSet(inputmask.engine.getDisplayValue(), true);
        }, 0);
      }
      return;
    }
    if (
      /* opts.clearMaskOnLostFocus && */ getLastValidPosition.call(
        inputmask
      ) === -1 &&
      inputmask._valueGet &&
      inputmask._valueGet() === getBufferTemplate.call(inputmask).join("")
    ) {
      inputmask._valueSet(""); // clear masktemplete on submit and still has focus
    }
    if (
      opts.clearIncomplete &&
      isComplete.call(inputmask, getBuffer.call(inputmask)) === false
    ) {
      inputmask._valueSet("");
    }
    if (opts.removeMaskOnSubmit) {
      inputmask._valueSet(inputmask.unmaskedvalue(), true);
      setTimeout(function () {
        writeBuffer(inputmask.el, getBuffer.call(inputmask));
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
