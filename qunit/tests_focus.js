// focus and click are handled in a timeout. Keys that arrive before it have to give the same result
// as keys that arrive after it.
export default function (qunit, Inputmask) {
  const $ = Inputmask.dependencyLib;

  qunit.module("Focus");

  function createInput(value = "") {
    $("#qunit-fixture").append(
      `<form><input type="text" id="testmask" value="${value}" /></form>`
    );
    return document.getElementById("testmask");
  }

  // timeouts with the same delay run in the order they are set
  function afterTimeout(callback) {
    setTimeout(callback, 0);
  }

  qunit.test(
    "a field that loses the focus before the timeout stays empty",
    function (assert) {
      const done = assert.async(),
        testmask = createInput();
      Inputmask("99-99").mask(testmask);

      testmask.focus();
      testmask.blur();
      afterTimeout(function () {
        assert.equal(testmask.inputmask._valueGet(), "");
        done();
      });
    }
  );

  qunit.test(
    "a field that a blur listener of the page focuses again shows the mask",
    function (assert) {
      const done = assert.async(),
        testmask = createInput();
      testmask.addEventListener("blur", () => testmask.focus(), { once: true });
      Inputmask("99-99").mask(testmask);

      testmask.focus();
      testmask.blur();
      afterTimeout(function () {
        assert.equal(testmask.inputmask._valueGet(), "__-__");
        done();
      });
    }
  );

  [
    { options: { mask: "+1(99)99" }, typed: "12", result: "+1(12)__" },
    { options: { mask: "99-99" }, value: "12", typed: "34", result: "12-34" },
    { options: { alias: "currency" }, typed: "12", result: "12.00" }
  ].forEach(function ({ options, value, typed, result }) {
    qunit.test(
      `type ${typed} before the focus timeout - ${JSON.stringify(options)}`,
      function (assert) {
        const done = assert.async(),
          testmask = createInput(value);
        Inputmask(options).mask(testmask);

        testmask.focus();
        $("#testmask").Type(typed);
        assert.equal(testmask.inputmask._valueGet(true), result);
        afterTimeout(function () {
          assert.equal(testmask.inputmask._valueGet(true), result);
          done();
        });
      }
    );
  });

  qunit.test("type before the click timeout", function (assert) {
    const done = assert.async(),
      testmask = createInput("12");
    Inputmask("99-99").mask(testmask);

    testmask.focus();
    afterTimeout(function () {
      $.caret(testmask, 5);
      $("#testmask").trigger("click");
      $("#testmask").Type("34");
      assert.equal(testmask.value, "12-34");
      done();
    });
  });

  qunit.test("a key does not undo a form reset", function (assert) {
    const done = assert.async(),
      testmask = createInput();
    Inputmask("99-99").mask(testmask);
    testmask.value = "56-78";

    testmask.form.reset();
    testmask.focus();
    $("#testmask").SendKey("Shift");
    afterTimeout(function () {
      assert.equal(testmask.inputmask.unmaskedvalue(), "");
      done();
    });
  });

  qunit.test(
    "the caret is placed when a focus listener of the page changes an option",
    function (assert) {
      const done = assert.async(),
        testmask = createInput("12");
      Inputmask("99-99").mask(testmask);
      testmask.addEventListener("focus", function () {
        testmask.inputmask.option({ placeholder: "#" });
      });

      testmask.focus();
      testmask.select(); // Firefox and WebKit do this on tab, after the focus event
      afterTimeout(function () {
        $("#testmask").Type("7");
        assert.equal(testmask.value, "12-7#");
        done();
      });
    }
  );

  [
    new Event("keydown"),
    new KeyboardEvent("keydown", { key: "Unidentified" })
  ].forEach(function (keydown) {
    qunit.test(
      `a value filled in with a keydown without a known key is kept - ${keydown.key}`,
      function (assert) {
        const done = assert.async(),
          testmask = createInput();
        Inputmask("99-99").mask(testmask);

        testmask.focus();
        testmask.inputmask.__valueSet.call(testmask, "1234");
        testmask.dispatchEvent(keydown);
        testmask.dispatchEvent(new Event("input"));
        afterTimeout(function () {
          assert.equal(testmask.value, "12-34");
          done();
        });
      }
    );
  });
}
