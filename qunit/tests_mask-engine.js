import { keys } from "../lib/core/keycode";

export default function (qunit, Inputmask) {
  const $ = Inputmask.dependencyLib;
  qunit.module("Alternative engine");

  function mount(opts) {
    const el = document.createElement("input");
    document.getElementById("qunit-fixture").appendChild(el);
    Inputmask(opts).mask(el);
    el.focus();
    return el;
  }

  qunit.test(
    "a selection changes the code without losing the suffix",
    function (assert) {
      const im = Inputmask({ mask: "(12|13)-99" });
      im.input("1245");
      assert.ok(im.engine);
      assert.equal(im.getValue(), "12-45");
      im.setSelection(1, 2).input("3");
      assert.equal(im.getValue(), "13-45");
      assert.equal(im.unmaskedvalue(), "45");
      assert.true(im.isComplete());
    }
  );

  qunit.test(
    "delete, paste, overwrite and an invalid replacement",
    function (assert) {
      const im = Inputmask({ mask: ["99-99", "999-99"] });
      im.input("12345").setSelection(1).delete("delete");
      assert.equal(im.getValue(), "13-45");
      im.setSelection(1, 4).paste("67");
      assert.equal(im.getValue(), "16-75");
      im.setSelection(0, 2).input("q");
      assert.equal(im.getValue(), "16-75");
      assert.deepEqual(im.getSelection(), { begin: 0, end: 2 });
      const overwrite = Inputmask({
        mask: ["99-99", "999-99"],
        insertMode: false
      });
      overwrite.setValue("1234").setSelection(1).input("8");
      assert.equal(overwrite.getValue(), "18-34");
    }
  );

  qunit.test(
    "setValue leaves the caret at the next slot and JIT hides the tail",
    function (assert) {
      const im = Inputmask({ mask: ["99-99", "aa-aa"], jitMasking: true });
      im.setValue("12").input("3");
      assert.equal(im.getValue(), "12-3");
      im.input("4");
      assert.true(im.isComplete());
      im.setValue("ab", 0).delete("delete");
      assert.equal(im.getValue(), "b");
    }
  );

  qunit.test(
    "a whole-code match survives Backspace on a subscriber digit",
    function (assert) {
      const im = Inputmask({
        mask: ["+44 9999 999999", "+41 99 999 99 99"],
        keepStatic: false
      });
      im.input("49501102279").backspace().input("9");
      assert.equal(im.getValue(), "+44 9501 102279");
      assert.equal(im.getSelection().begin, 15);
    }
  );

  qunit.test(
    "a list entry may end with literal parentheses",
    function (assert) {
      const opts = {
        mask: ["1-(999)", "8 ZZZ 99"],
        definitions: { Z: { validator: "[0-9]" } }
      };
      assert.equal(Inputmask.format("1-(234)", opts), "1-(234)");
      assert.equal(Inputmask.unmask("8 123 45", opts), "12345");
      assert.true(Inputmask.isValid("8 123 45", opts));
      assert.false(Inputmask.isValid("812345", opts));
    }
  );

  qunit.test(
    "validator sees the proposed prefix and hooks can veto a replacement",
    function (assert) {
      const im = Inputmask({
        mask: ["9-X", "aa"],
        definitions: {
          X: {
            validator(ch, ms, pos) {
              return (
                pos === 2 &&
                ms.validPositions[0].input === ch &&
                ms.buffer[1] === "-"
              );
            }
          }
        },
        preValidation(buffer, pos, ch) {
          return ch !== "x";
        },
        postValidation(buffer, pos, ch, result, opts, ms) {
          return ms.validPositions[result.pos].input !== "z";
        }
      });
      im.input("323");
      assert.equal(im.getValue(), "3-3");
      im.setSelection(0, 3).input("xz");
      assert.equal(im.getValue(), "3-3");
      assert.equal(im.maskset.validPositions[2].input, "3");
      im.input("ab");
      assert.equal(im.getValue(), "ab");
    }
  );

  qunit.test(
    "optional suffixes, placeholders, casing and metadata",
    function (assert) {
      const o = {
        mask: [
          { mask: "aa[-99]", id: 1 },
          { mask: "99[-aa]", id: 2 }
        ],
        casing: "upper",
        placeholder: "?"
      };
      const im = Inputmask(o).input("ab1");
      assert.equal(im.getValue(), "AB-1?");
      assert.false(im.isComplete());
      assert.equal(im.getmetadata().id, 1);
      assert.equal(Inputmask.format("12xy", o, true).metadata.id, 2);
      im.setValue("xy");
      assert.true(im.isComplete());
      assert.equal(im.getValue(), "XY");
    }
  );

  qunit.test(
    "a greedy optional tail is visible but not required until started",
    function (assert) {
      const im = Inputmask({ mask: ["99[-99]", "aa[-aa]"], greedy: true });
      im.input("12");
      assert.equal(im.getValue(), "12-__");
      assert.true(im.isComplete());
      im.input("3");
      assert.false(im.isComplete());
      im.backspace();
      assert.true(im.isComplete());
      assert.equal(im.engine.onBlur().value, "12");
    }
  );

  qunit.test(
    "a validator after a join can distinguish competing prefixes",
    function (assert) {
      const im = Inputmask({
        mask: "(9|a|*)X",
        definitions: {
          X: {
            validator(ch, ms, pos) {
              return (
                ch === "!" &&
                pos === 1 &&
                ms.validPositions[0].match.nativeDef === "*"
              );
            }
          }
        }
      }).input("1!");
      assert.equal(im.getValue(), "1!");
      assert.true(im.isComplete());
    }
  );

  qunit.test(
    "the numeric engine and unbounded fallback keep their own behavior",
    function (assert) {
      const im = Inputmask({ mask: "(9|a){+}" }).input("a2");
      assert.equal(im.getValue(), "a2");
      assert.strictEqual(im.engine, undefined);
      assert.equal(Inputmask.format("123", { alias: "integer" }), "123");
    }
  );

  qunit.test(
    "composition and native input use the same selection",
    function (assert) {
      const el = mount({
        mask: ["aa-99", "99-aa"],
        inputEventOnly: true,
        casing: "upper"
      });
      el.dispatchEvent(new Event("compositionstart"));
      $(el).input("ab__-__", 2, undefined, "insertCompositionText", "ab");
      el.dispatchEvent(new Event("compositionend"));
      assert.equal(el.value, "AB-__");
      $(el).input("AB-12__", 5, undefined, "insertText", "12");
      assert.equal(el.value, "AB-12");
      $(el).input("AB-1", 4, undefined, "deleteContentBackward");
      assert.equal(el.value, "AB-1_");
      assert.equal(el.selectionStart, 4);
    }
  );

  qunit.test(
    "Escape restores the selected branch and its keys",
    function (assert) {
      const el = mount({ mask: ["99-99", "aa-aa"], autoUnmask: true });
      el.inputmask.setValue("12-34");
      $.caret(el, 0, 5);
      $(el).Type("abcd");
      assert.equal(el.value, "abcd");
      $(el).SendKey(keys.Escape);
      assert.equal(el.value, "1234");
      assert.equal(el.inputmask._valueGet(), "12-34");
      assert.true(el.inputmask.isComplete());
    }
  );

  qunit.test("focus, hover and clearIncomplete", function (assert) {
    const el = mount({
      mask: ["99-99", "aa-aa"],
      showMaskOnFocus: false,
      clearIncomplete: true
    });
    assert.equal(el.inputmask._valueGet(), "");
    $(el).Type("a");
    assert.equal(el.value, "a_-__");
    el.blur();
    assert.equal(el.value, "");
    $(el).trigger("mouseenter");
    assert.equal(el.placeholder, "__-__");
  });

  qunit.test("Backspace skips a typed separator", function (assert) {
    const im = Inputmask({ mask: ["\\INV-999999", "ORD-9999-99"] });
    im.input("ORD-6191-86").backspace().backspace().backspace();
    assert.equal(im.getValue(), "ORD-619_-__");
    assert.equal(im.getSelection().begin, 7);
  });

  qunit.test(
    "a selected branch allows a hole in a mixed field",
    function (assert) {
      const im = Inputmask({ mask: ["aa-99", "99-aa"] });
      im.input("ab12").setSelection(0).delete("delete");
      assert.equal(im.getValue(), "b_-12");
      assert.equal(im.unmaskedvalue(), "b12");
      assert.false(im.isComplete());
    }
  );

  qunit.test(
    "loading exact text does not add a calling code",
    function (assert) {
      const opts = { mask: ["+55 (99) 99999-9999", "(99) 99999-9999"] };
      const number = "(11) 82297-9668";
      assert.equal(Inputmask.format(number, opts), number);
      assert.equal(
        Inputmask(opts).setSelection(0, 99).paste(number).getValue(),
        number
      );
      const el = document.createElement("input");
      el.value = number;
      document.getElementById("qunit-fixture").appendChild(el);
      Inputmask(opts).mask(el);
      assert.equal(el.value, number);
    }
  );

  qunit.test(
    "a complete card wins until another digit needs the longer mask",
    function (assert) {
      const im = Inputmask({
        mask: ["9999 9999 9999 9999", "\\3\\499 999999 99999"]
      });
      im.setValue("341234567890123");
      assert.equal(im.getValue(), "3412 345678 90123");
      assert.true(im.isComplete());
      im.input("4");
      assert.equal(im.getValue(), "3412 3456 7890 1234");
    }
  );

  qunit.test(
    "validation commands can replace part of the buffer",
    function (assert) {
      const im = Inputmask({
        mask: ["99-99", "aa-aa"],
        postValidation(buffer, pos, ch, result, opts, maskset) {
          if (result && maskset.validPositions[1]) {
            buffer[0] = "4";
            return {
              refreshFromBuffer: { start: 0, end: 1 },
              buffer,
              caret: 1
            };
          }
        }
      }).input("12");
      assert.equal(im.getValue(), "42-__");
      assert.equal(im.getSelection().begin, 1);
    }
  );

  qunit.test(
    "throwing after validation preserves the selection and positions",
    function (assert) {
      const im = Inputmask({
        mask: ["99-99", "999-99"],
        postValidation(buffer, pos, ch) {
          if (ch === "8") throw new Error("veto");
        }
      })
        .input("12")
        .setSelection(0, 1);
      assert.throws(() => im.input("8"), /veto/);
      assert.equal(im.unmaskedvalue(), "12");
      assert.deepEqual(im.getSelection(), { begin: 0, end: 1 });
      im.input("3");
      assert.equal(im.getValue(), "32-__");
    }
  );
  qunit.test(
    "typing does not invent another copy of a card prefix",
    function (assert) {
      const im = Inputmask({
        mask: ["9999 9999 9999 9999", "\\3\\499 999999 99999"]
      });
      im.input("3412345678901");
      assert.equal(im.getValue(), "3412 3456 7890 1___");
      im.input("23");
      assert.equal(im.getValue(), "3412 345678 90123");
    }
  );
  qunit.test(
    "a misplaced space cannot turn an explicit code into data",
    function (assert) {
      const im = Inputmask({ mask: ["+1 (999) 999-9999", "+44 9999 999999"] });
      im.input("+4479 11123456");
      assert.equal(im.getValue(), "+44 7911 123456");
    }
  );

  [["99-99", "999-99"], "(99|aa)-9", "99-99"].forEach(function (mask) {
    qunit.test(
      `leaving an empty ${mask} field reports onincomplete, as leaving a partial one`,
      async function (assert) {
        // the event is triggered with a timeout
        const wait = () => new Promise((resolve) => setTimeout(resolve, 20));
        let count = 0;
        const el = mount({ mask, onincomplete: () => count++ });
        el.blur();
        await wait();
        assert.equal(count, 1, "empty");
        assert.equal(el.value, "");
        el.focus();
        $(el).Type("1");
        el.blur();
        await wait();
        assert.equal(count, 2, "partial");
      }
    );
  });

  qunit.test("createEngine: false uses the general code", function (assert) {
    const im = Inputmask({ mask: ["99-99", "999-99"], createEngine: false });
    assert.equal(im.input("12345").getValue(), "123-45");
    assert.notOk(im.engine);
  });

  // [masks, value, text without autoUnmask, text with autoUnmask]
  [
    [["19999", "299999"], "12345", "12345", "212345"],
    [["299999", "19999"], "12345", "12345", "212345"],
    [["19999", "299999"], "212345", "212345", "212345"],
    [["1-999", "9999"], "1234", "1234", "1234"],
    [["1-999", "2-999"], "123", "1-123", "1-123"]
  ].forEach(function ([mask, value, text, data]) {
    qunit.test(
      `${value} in ${mask.join(" or ")} is the text ${text}, or ${data} with autoUnmask`,
      function (assert) {
        for (const autoUnmask of [false, true]) {
          const expected = autoUnmask ? data : text,
            opts = { mask, autoUnmask },
            el = document.createElement("input");
          el.setAttribute("value", value);
          document.getElementById("qunit-fixture").appendChild(el);
          Inputmask(opts).mask(el);
          assert.equal(el.inputmask._valueGet(), expected, "initial value");
          el.value = "";
          el.value = value;
          assert.equal(el.inputmask._valueGet(), expected, "assigned value");
          const saved = el.value;
          el.value = saved;
          assert.equal(el.inputmask._valueGet(), expected, "saved and loaded");
          assert.equal(Inputmask.format(value, opts), expected, "format()");
        }
      }
    );
  });
}
