export default function (qunit, Inputmask) {
  const $ = Inputmask.dependencyLib;

  function hasJqueryPlugin() {
    return (
      typeof window !== "undefined" &&
      window.jQuery &&
      window.jQuery.fn &&
      typeof window.jQuery.fn.inputmask === "function"
    );
  }

  function setup(opts, alias) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    if (alias) Inputmask(alias, opts).mask(testmask);
    else Inputmask(opts).mask(testmask);
    testmask.focus();
    return testmask;
  }

  function pressInsert(el) {
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Insert", bubbles: true })
    );
  }

  qunit.module("insertMode toggle", {
    beforeEach() {
      Inputmask.extendDefaults({ inputEventOnly: false });
    }
  });

  qunit.test(
    "no insertMode option -> Insert toggles insertMode",
    function (assert) {
      const el = setup({ mask: "9999" });
      assert.equal(el.inputmask.opts.insertMode, true, "starts true");
      pressInsert(el);
      assert.equal(
        el.inputmask.opts.insertMode,
        false,
        "toggled to false -> " + el.inputmask.opts.insertMode
      );
    }
  );

  qunit.test(
    "insertMode:false in the options blocks the INSERT toggle #2847",
    function (assert) {
      const el = setup({ insertMode: false, mask: "9999" });
      pressInsert(el);
      assert.equal(
        el.inputmask.opts.insertMode,
        false,
        "still false -> " + el.inputmask.opts.insertMode
      );
    }
  );

  qunit.test(
    "datetime alias keeps insertMode:false on the INSERT key #2847",
    function (assert) {
      const el = setup({}, "datetime");
      assert.equal(
        el.inputmask.opts.insertMode,
        false,
        "alias sets insertMode false"
      );
      assert.equal(
        el.inputmask.userOptions.insertMode,
        undefined,
        "userOptions.insertMode undefined"
      );
      pressInsert(el);
      assert.equal(
        el.inputmask.opts.insertMode,
        false,
        "still false after insert -> " + el.inputmask.opts.insertMode
      );
    }
  );

  qunit.test(
    "insertMode:false via data-inputmask blocks the INSERT toggle #2847",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append(
        "<input type=\"text\" id=\"testmask\" data-inputmask=\"'mask':'9999', 'insertMode':'false'\" />"
      );
      const el = document.getElementById("testmask");
      Inputmask().mask(el);
      el.focus();
      assert.equal(el.inputmask.opts.insertMode, false, "attr applied");
      pressInsert(el);
      assert.equal(
        el.inputmask.opts.insertMode,
        false,
        "still false after insert -> " + el.inputmask.opts.insertMode
      );
    }
  );

  if (hasJqueryPlugin()) {
    qunit.test("jQuery plugin insertMode:false", function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const el = document.getElementById("testmask");
      window.jQuery("#testmask").inputmask("9999", { insertMode: false });
      el.focus();
      pressInsert(el);
      assert.equal(
        el.inputmask.opts.insertMode,
        false,
        "still false after insert -> " + el.inputmask.opts.insertMode
      );
    });
  } else {
    qunit.skip("jQuery plugin insertMode:false (no jQuery in this bundle)");
  }

  qunit.test(".option({insertMode:false}) blocks toggle", function (assert) {
    const el = setup({ mask: "9999" });
    el.inputmask.option({ insertMode: false });
    pressInsert(el);
    assert.equal(
      el.inputmask.opts.insertMode,
      false,
      "still false after insert -> " + el.inputmask.opts.insertMode
    );
  });

  qunit.test(
    "insertModeToggle:false blocks the INSERT toggle",
    function (assert) {
      const el = setup({ mask: "9999", insertModeToggle: false });
      assert.equal(el.inputmask.opts.insertMode, true, "starts true");
      pressInsert(el);
      assert.equal(
        el.inputmask.opts.insertMode,
        true,
        "still true -> " + el.inputmask.opts.insertMode
      );
    }
  );

  qunit.test(
    "insertModeToggle:false wins over an explicit insertMode:true",
    function (assert) {
      const el = setup({
        mask: "9999",
        insertMode: true,
        insertModeToggle: false
      });
      pressInsert(el);
      assert.equal(
        el.inputmask.opts.insertMode,
        true,
        "still true -> " + el.inputmask.opts.insertMode
      );
    }
  );

  [
    [0, "-", "-12.34", 1],
    [1, "-", "-12.34", 2],
    [2, "-", "-12.34", 3],
    [1, "--", "12.34", 1],
    [1, ".", "12.34", 3],
    [1, "7", "17.34", 2]
  ].forEach(function ([pos, typed, expected, caret]) {
    qunit.test(
      `decimal 12.34, caret at ${pos}, Insert, then ${typed} gives ${expected}`,
      function (assert) {
        const el = setup({ alias: "decimal" });
        el.inputmask.setValue("12.34");
        $.caret(el, pos);
        pressInsert(el);
        // Not on iPhone, see insertModeVisual in lib/dom/mask.js.
        const visual = el.inputmask.opts.insertModeVisual;
        assert.deepEqual($.caret(el), {
          begin: pos,
          end: pos + Number(visual)
        });
        $(el).Type(typed);
        assert.equal(el.value, expected);
        assert.equal($.caret(el).begin, caret, "caret");
      }
    );
  });

  qunit.test(
    "a minus typed over a real selection replaces it in overwrite mode too",
    function (assert) {
      const el = setup({ alias: "decimal" });
      el.inputmask.setValue("12.34");
      pressInsert(el);
      $.caret(el, 0, 2);
      $(el).Type("-");
      assert.equal(el.value, "-0.34");
    }
  );
}
