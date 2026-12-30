import { keys } from "../lib/core/keycode";
import { mobile } from "../lib/dom/environment";

export default function (qunit, Inputmask) {
  const $ = Inputmask.dependencyLib;

  qunit.module("Numeric.Extensions - numeric");
  qunit.test("numeric - type 1234.56", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234.56");
      assert.equal(testmask.value, "1234.56", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("numeric - type 1234.56 + type 7 between 12", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234.56");
      $.caret(testmask, 1);
      $("#testmask").Type("7");
      assert.equal(testmask.value, "17234.56", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test('numeric - type 32 after 5. with digits "0,3"', function (assert) {
    const done = assert.async();
    $("#qunit-fixture").append('<input type="text" id="testmask" value="5" />');
    const input = document.getElementById("testmask");
    Inputmask("numeric", { digits: "0,3", groupSeparator: "," }).mask(input);

    input.focus();
    setTimeout(function () {
      $.caret(input, 2);
      $(input).Type("32");
      assert.equal(input.value, "5.32");
      done();
    }, 0);
  });

  function testAfterFocus(name, options, run, focus = {}) {
    qunit.test(name, function (assert) {
      const done = assert.async(),
        im = Inputmask(options);
      $("#qunit-fixture").append('<input type="text" id="testmask" />');
      const input = document.getElementById("testmask");

      if (!focus.maskLast) im.mask(input);
      if (focus.pointerOver) $(input).trigger("mouseenter");
      input.focus();
      if (focus.maskLast) im.mask(input);
      setTimeout(function () {
        run(input, assert);
        done();
      }, 0);
    });
  }

  function testFormat(value, expected, opts) {
    qunit.test(`format ${value} as ${expected}`, function (assert) {
      assert.equal(
        Inputmask.format(value, { alias: "numeric", prefix: "Rs. ", ...opts }),
        expected
      );
    });
  }

  testFormat("5.23", "Rs. 5.23");
  testFormat("0.25", "Rs. 0.25");
  testFormat("-1234.5", "-Rs. 1234.5");
  testFormat("-5.2", "(Rs. 5.2)", {
    groupSeparator: ",",
    negationSymbol: { front: "(", back: ")" }
  });
  testFormat("Rs.1234", "Rs.1234", { prefix: "Rs." });
  testFormat("-Rs. 50.25", "-Rs. 50.25", { max: 10 });
  testFormat("Rs. 5.00 p.a.", "Rs. 5.00 p.a.", { suffix: " p.a." });
  testFormat("25.12", "0.25.12", { prefix: "0." });
  testFormat("0.25", "0.0.25", { prefix: "0." });
  testFormat("0.25", "0.0.25", { prefix: "0.", autoUnmask: true });
  testFormat("0.25", "0.0.25", {
    prefix: "0.",
    digits: 2,
    digitsOptional: false
  });
  // jitMasking leaves this prefix out, the "0." belongs to the number
  testFormat(0.25, "0.25", {
    prefix: "0.",
    groupSeparator: ",",
    jitMasking: true
  });

  testAfterFocus(
    "type 5.23 with a dot in the prefix and enforceNegative",
    { alias: "numeric", prefix: "Rs. ", enforceNegative: true },
    function (input, assert) {
      $(input).Type("5.23");
      assert.equal(input.value, "-Rs. 5.23");
    }
  );

  testAfterFocus(
    "type 5. with a dot in the prefix and blur",
    { alias: "numeric", prefix: "Rs. " },
    function (input, assert) {
      $(input).Type("5.");
      input.blur();
      assert.equal(input.value, "Rs. 5");
    }
  );

  [
    { name: "tab" },
    { name: "tab without positioning", options: { positionCaretOnTab: false } },
    { name: "tab, pointer over the field", pointerOver: true },
    { name: "masked while it has the focus", maskLast: true }
  ].forEach(function ({ name, options, ...focus }) {
    [
      { mask: { alias: "integer", suffix: " m2" }, result: "25 m2" },
      { mask: { alias: "currency", suffix: " USD" }, result: "25.00 USD" },
      { mask: { alias: "numeric", prefix: "Rs. " }, result: "Rs. 25" }
    ].forEach(function ({ mask, result }) {
      testAfterFocus(
        `type 25 in an empty field - ${name} - ${result}`,
        { ...mask, ...options },
        function (input, assert) {
          $(input).Type("25");
          assert.equal(input.value, result);
        },
        focus
      );
    });
  });

  testAfterFocus(
    'type -.25 in an empty currency with placeholder: ""',
    {
      alias: "currency",
      prefix: "$",
      suffix: " USD",
      placeholder: "",
      positionCaretOnTab: false
    },
    function (input, assert) {
      $(input).Type("-.25");
      assert.equal(input.value, "-$.25 USD");
    }
  );

  qunit.test("set 25 with the suffix m2", function (assert) {
    $("#qunit-fixture").append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask({ alias: "integer", suffix: " m2" }).mask(testmask);

    testmask.value = "25";
    assert.equal(testmask.value, "25 m2");
  });

  testAfterFocus(
    "leaving an untouched currency clears it",
    "currency",
    function (input, assert) {
      input.blur();
      assert.equal(input.inputmask._valueGet(), "");
    }
  );

  [
    { typed: "-05", result: "-$5", prefix: "$", groupSeparator: "," },
    { typed: "05", result: "A10 5", prefix: "A10 " },
    { typed: "-05", result: "-A10 5", prefix: "A10 " },
    { typed: "-05", result: "-AB15", prefix: "AB1", shiftPositions: false }
  ].forEach(function ({ typed, result, ...options }) {
    testAfterFocus(
      `leading zero in front of the number - type ${typed} + blur gives ${result}`,
      { alias: "numeric", ...options },
      function (input, assert) {
        const done = assert.async();
        $(input).Type(typed);
        input.blur();
        setTimeout(function () {
          assert.equal(input.value, result);
          done();
        }, 5);
      }
    );
  });

  testFormat("-05", "-5", {
    alias: "integer",
    prefix: "",
    groupSeparator: ",",
    jitMasking: 3
  });

  testAfterFocus(
    "leading zero in front of the number - the - in the prefix is not the sign",
    { alias: "integer", prefix: "A-1 ", groupSeparator: "," },
    function (input, assert) {
      $(input).Type("5-");
      $.caret(input, input.value.indexOf("5"));
      $(input).Type("0");
      assert.equal(input.inputmask.unmaskedvalue(), "-5");
    }
  );

  qunit.test(
    "a dot in the prefix is not the radix point - enforceNegative + jitMasking + setValue 25",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        prefix: "Rs. ",
        suffix: " kr.",
        jitMasking: true,
        enforceNegative: true
      }).mask(testmask);
      testmask.inputmask.setValue("25");

      assert.equal(testmask.value, "-Rs. 25 kr.", "Result " + testmask.value);
    }
  );

  qunit.test(
    "a dot in the prefix is not the radix point - autoUnmask + isValid + unmask",
    function (assert) {
      const options = { alias: "numeric", prefix: "0.", autoUnmask: true };
      assert.equal(Inputmask.format("25", options), "0.25");
      assert.equal(Inputmask.isValid("0.25", options), true);
      assert.equal(Inputmask.unmask("0.25", options), "25");

      options.alias = "currency";
      options.digits = 0;
      assert.equal(Inputmask.isValid("0.25", options), true);
      assert.equal(Inputmask.unmask("0.25", options), "25");
    }
  );

  qunit.test(
    "a dot in the prefix is not the radix point - autoUnmask + rejected paste",
    function (assert) {
      const done = assert.async();
      $("#qunit-fixture").append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        prefix: "0.",
        autoUnmask: true,
        onBeforePaste: () => false
      }).mask(testmask);

      testmask.value = "25";
      testmask.focus();
      $("#testmask").paste("1");
      setTimeout(function () {
        assert.equal(testmask.value, "25");
        done();
      }, 0);
    }
  );

  qunit.test(
    "a dot in the prefix is not the radix point - autoUnmask + focus + blur",
    function (assert) {
      const done = assert.async();
      $("#qunit-fixture").append(
        '<input type="text" id="testmask" value="25.12" />'
      );
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", { prefix: "0.", autoUnmask: true }).mask(testmask);

      testmask.focus();
      setTimeout(function () {
        testmask.blur();
        assert.equal(testmask.value, "25.12");
        done();
      }, 0);
    }
  );

  function assertDecimal(assert, input, display, value) {
    const options = input.inputmask.userOptions;
    assert.strictEqual(input.inputmask._valueGet(true), display);
    assert.strictEqual(input.value, value);
    assert.true(Inputmask.isValid(display, options));
    assert.strictEqual(Inputmask.unmask(display, options), value);
  }

  [
    { typed: "1.25", key: keys.ArrowDown, expected: "0.25" },
    { typed: "1.12", key: keys.ArrowDown, expected: "0.12" },
    { typed: "-0.75", key: keys.ArrowUp, expected: "0.25" },
    { typed: "1,25", key: keys.ArrowDown, expected: "0,25", radixPoint: "," }
  ].forEach(function ({ typed, key, expected, radixPoint = "." }) {
    const prefix = "0" + radixPoint;
    testAfterFocus(
      `decimal - ${typed} + Ctrl+${key} with prefix ${prefix}`,
      { alias: "decimal", digits: 2, prefix, radixPoint, autoUnmask: true },
      function (input, assert) {
        $(input).Type(typed);
        assert.strictEqual(input.value, typed);
        $(input).SendKey(key, keys.Control);
        assert.strictEqual(input.value, expected);
        input.blur();
        assertDecimal(assert, input, prefix + expected, expected);
      }
    );
  });

  testAfterFocus(
    "decimal - multiplier shortcut with a comma radix",
    { alias: "decimal", radixPoint: ",", groupSeparator: "." },
    function (input, assert) {
      $(input).Type("1,25k");
      assert.strictEqual(input.value, "1.250");
    }
  );

  [
    {
      options: { prefix: "0.", groupSeparator: ",", jitMasking: true },
      expected: "-0.75"
    },
    {
      options: { negationSymbol: { front: "", back: "~" } },
      expected: "0.75~"
    }
  ].forEach(function ({ options, expected }) {
    testAfterFocus(
      `decimal - stepping twice across zero gives ${expected}`,
      { alias: "decimal", digits: 2, autoUnmask: true, ...options },
      function (input, assert) {
        $(input).Type("1.25");
        $(input).SendKey(keys.ArrowDown, keys.Control);
        assertDecimal(assert, input, "0.25", "0.25");
        $(input).SendKey(keys.ArrowDown, keys.Control);
        assertDecimal(assert, input, expected, expected);
      }
    );
  });

  testAfterFocus(
    "decimal - open-ended decimals survive validation after blur",
    { alias: "decimal", digitsOptional: false },
    function (input, assert) {
      $(input).Type("12.34");
      input.blur();
      assertDecimal(assert, input, "12.34", "12.34");
    }
  );

  testAfterFocus(
    "indianns - inserting a digit adds a group before the sign is replayed",
    "indianns",
    function (input, assert) {
      $(input).Type("-12345.67");
      $.caret(input, 1);
      $(input).SendKey("7");
      assert.strictEqual(input.value, "-7,12,345.67");
    }
  );

  [
    { typed: "-25.", expected: "-25", display: "-0.25" },
    { typed: "25.", expected: "25", display: "0.25" },
    { typed: "-0.", expected: "0", display: "0.0" },
    {
      // Removing the radix must preserve digits beyond Number precision (#2715).
      typed: "-9007199254740993.",
      expected: "-9007199254740993",
      display: "-0.9007199254740993"
    },
    {
      typed: "-12345.",
      expected: "-12345",
      display: "-A-1 12,345",
      options: { prefix: "A-1 ", groupSeparator: "," }
    },
    {
      typed: "-25.",
      expected: "(25)",
      display: "(0.25 kg)",
      options: { negationSymbol: { front: "(", back: ")" }, suffix: " kg" }
    }
  ].forEach(function ({ typed, expected, display, options }) {
    testAfterFocus(
      `decimal - leaving ${typed} with ArrowDown shows ${display}`,
      {
        alias: "decimal",
        digits: 2,
        prefix: "0.",
        autoUnmask: true,
        ...options
      },
      function (input, assert) {
        $(input).Type(typed);
        $(input).SendKey(keys.ArrowDown);
        input.blur();
        assertDecimal(assert, input, display, expected);
      }
    );
  });

  function testDigitsOnBlur(typed, result, options) {
    testAfterFocus(
      `enforceDigitsOnBlur - type ${typed} + blur gives ${result}`,
      { alias: "numeric", digits: 3, enforceDigitsOnBlur: true, ...options },
      function (input, assert) {
        $(input).Type(typed);
        input.blur();
        assert.equal(input.value, result);
      }
    );
  }

  testDigitsOnBlur("6", "6,000%", { suffix: "%", radixPoint: "," }); // #2725
  testDigitsOnBlur("6", "Rs. 6.000", { prefix: "Rs. " });
  testDigitsOnBlur("5.23", "Rs.5.230", { prefix: "Rs." });
  testDigitsOnBlur("-5.2", "-5.200 USD", { suffix: " USD" });
  testDigitsOnBlur("6", "A-1 6.000", { prefix: "A-1 " });
  testDigitsOnBlur("6", "(net) 6.000", {
    prefix: "(net) ",
    negationSymbol: { front: "(", back: ")" }
  });
  testDigitsOnBlur("-6", "--6.000", {
    negationSymbol: { front: "--", back: "" }
  });
  testDigitsOnBlur("5.2-", "5.200 USD−", {
    suffix: " USD",
    negationSymbol: { front: "", back: "−" }
  });
  testDigitsOnBlur(".", "0.000%", { suffix: "%" });
  testDigitsOnBlur("5", "5.000 p.a. 2", { suffix: " p.a. 2", placeholder: "" });
  testDigitsOnBlur("5.२", "Rs. 5.२00", { prefix: "Rs. " });
  testDigitsOnBlur("-7", "-7%", {
    suffix: "%",
    digits: 0,
    groupSeparator: " ",
    jitMasking: 3
  });
  testDigitsOnBlur("5.2-", "(Rs. 5.200)", {
    prefix: "Rs. ",
    groupSeparator: ",",
    negationSymbol: { front: "(", back: ")" }
  });
  testDigitsOnBlur("5.2-", "5.200~", {
    negationSymbol: { front: "", back: "~" },
    jitMasking: true
  });
  // digits are entered from right to left: 5 is the last decimal
  testDigitsOnBlur("5", "$0.005", {
    prefix: "$",
    numericInput: true,
    placeholder: ""
  });
  testDigitsOnBlur("5", "-0.005 m2", {
    suffix: " m2",
    numericInput: true,
    enforceNegative: true
  });
  // jitMasking leaves the prefix out
  testDigitsOnBlur("1234", "1 234.000", {
    prefix: "1 ",
    groupSeparator: " ",
    jitMasking: true
  });
  // the mask has to take the dot, or the zeros become a part of the integer
  testDigitsOnBlur("6", "6.000", { digitsOptional: false, jitMasking: 1 });
  testDigitsOnBlur("6", "6.000 m", {
    suffix: " m",
    digitsOptional: false,
    jitMasking: true,
    positionCaretOnClick: "none"
  });
  testDigitsOnBlur("7", "7.", {
    digits: "0,3",
    enforceDigitsOnBlur: false,
    jitMasking: 3
  });
  // jitMasking omits the prefix with groupSeparator without adding a leading zero
  testDigitsOnBlur("6", "6.000%", {
    prefix: "$",
    suffix: "%",
    groupSeparator: ",",
    digitsOptional: false,
    jitMasking: 3
  });
  // a sign that is only behind the number
  testDigitsOnBlur("5.2-", "$5.200 m~", {
    prefix: "$",
    suffix: " m",
    negationSymbol: { front: "", back: "~" },
    jitMasking: true
  });
  // a dot in the suffix does not interfere with enforcing decimal digits
  testDigitsOnBlur("6", "Rs. 6.000 p.a.", { prefix: "Rs. ", suffix: " p.a." });

  testAfterFocus(
    "numericInput - a minus in the suffix is not a sign",
    { alias: "currency", numericInput: true, suffix: "-" },
    function (input, assert) {
      $(input).Type("-52");
      $(input).SendKey(keys.Backspace);
      assert.equal(input.value, "-0.50-");
    }
  );

  ["", "5"].forEach(function (typed) {
    testAfterFocus(
      `currency with placeholder "" - type "${typed}" + clear + blur stays empty`,
      { alias: "currency", placeholder: "", clearMaskOnLostFocus: false },
      function (input, assert) {
        $(input).Type(typed);
        if (typed) $(input).SendKey(keys.Backspace);
        input.blur();
        assert.equal(input.inputmask.unmaskedvalue(), "");
      }
    );
  });

  [
    { name: "tab", clicks: 0 },
    { name: "two clicks", clicks: 2 },
    { name: "no caret positioning", clicks: 1, positionCaretOnClick: "none" }
  ].forEach(function ({ name, clicks, ...options }) {
    qunit.test(
      `5.23 USD - ${name} + backspace the 3 + blur`,
      function (assert) {
        const done = assert.async();
        $("#qunit-fixture").append(
          '<input type="text" id="testmask" value="5.23" />'
        );
        const testmask = document.getElementById("testmask");
        Inputmask("currency", { suffix: " USD", ...options }).mask(testmask);

        testmask.focus();
        for (let i = 0; i < clicks; i++) $("#testmask").trigger("click");
        setTimeout(function () {
          $.caret(testmask, 4);
          $("#testmask").SendKey(keys.Backspace);
          assert.equal(testmask.value, "5.20 USD");
          assert.equal($.caret(testmask).begin, 3);
          testmask.blur();
          assert.equal(testmask.value, "5.20 USD");
          done();
        }, 0);
      }
    );
  });

  qunit.test("Rs. 5.23 USD - delete in front of the dot", function (assert) {
    const done = assert.async();
    $("#qunit-fixture").append(
      '<input type="text" id="testmask" value="5.23" />'
    );
    const testmask = document.getElementById("testmask");
    Inputmask("currency", { prefix: "Rs. ", suffix: " USD" }).mask(testmask);

    testmask.focus();
    setTimeout(function () {
      $.caret(testmask, 5);
      $("#testmask").SendKey(keys.Delete);
      assert.equal(testmask.value, "Rs. 5.30 USD");
      done();
    }, 0);
  });

  qunit.module("Numeric.Extensions - currency");
  qunit.test("currency - type 1234.56", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234.56");
      assert.equal(testmask.value, "$ 1,234.56", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("currency - type 1234.56 + type 7 between 12", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234.56");
      $.caret(testmask, 3);
      $("#testmask").Type("7");
      assert.equal(testmask.value, "$ 17,234.56", "Result " + testmask.value);
      done();
    }, 0);
  });
  qunit.module("Numeric.Extensions - decimal");
  qunit.test("decimal - type 1234.56", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234.56");
      assert.equal(testmask.value, "1234.56", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("decimal - type 1234.56 + type 7 between 12", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234.56");
      $.caret(testmask, 1);
      $("#testmask").Type("7");
      assert.equal(testmask.value, "17234.56", "Result " + testmask.value);
      done();
    }, 0);
  });
  qunit.module("Numeric.Extensions - integer");
  qunit.test("integer - type 1234", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("integer").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234");
      assert.equal(testmask.value, "1234", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("integer - type 1234 + type 7 between 12", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("integer").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234");
      $.caret(testmask, 1);
      $("#testmask").Type("7");
      assert.equal(testmask.value, "17234", "Result " + testmask.value);
      done();
    }, 0);
  });
  qunit.module("Numeric.Extensions - percentage");
  qunit.test("percentage - type 25", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("percentage").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("25");
      assert.equal(testmask.value, "25 %", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("percentage - type 5 + type 7 before 5", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("percentage").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("5");
      $.caret(testmask, 0);
      $("#testmask").Type("7");
      assert.equal(testmask.value, "75 %", "Result " + testmask.value);
      done();
    }, 0);
  });
  qunit.module("Numeric.Extensions - indianns");
  qunit.test("indianns - type 1234567.89", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("indianns").mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234567.89");
      assert.equal(testmask.value, "12,34,567.89", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test(
    "indianns - type 1234567.89 + type 7 between 12",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("indianns").mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("1234567.89");
        $.caret(testmask, 1);
        $("#testmask").Type("7");
        assert.equal(
          testmask.value,
          "1,72,34,567.89",
          "Result " + testmask.value
        );
        done();
      }, 0);
    }
  );

  qunit.module("Numeric.Extensions");

  qunit.test("€ Currency precision 2", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      groupSeparator: ",",
      placeholder: "0",
      digits: 2,
      digitsOptional: false,
      prefix: "€ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234");
      assert.equal(testmask.value, "€ 1,234.00", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("integer type 124 correct to 1234", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      groupSeparator: ","
    }).mask(testmask);

    testmask.focus();
    $("#testmask").Type("124");
    $.caret(testmask, 2);
    $("#testmask").Type("3");
    assert.equal(testmask.value, "1,234", "Result " + testmask.value);
  });

  qunit.test("numeric  type 00000 - Webunity", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      groupSeparator: ","
    }).mask(testmask);

    testmask.focus();
    setTimeout(function () {
      $("#testmask").Type("00000");
      $(testmask).trigger("blur");

      assert.equal(testmask.value, "0", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("numeric -placeholder 0 type 00000 - Webunity", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      groupSeparator: ",",
      placeholder: "0"
    }).mask(testmask);

    testmask.focus();
    setTimeout(function () {
      $("#testmask").Type("00000");
      assert.equal(testmask.value, "0", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test(
    "numeric placeholder 0 prefix € type 0.123 - Webunity",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        groupSeparator: ",",
        placeholder: "0",
        prefix: "€ "
      }).mask(testmask);

      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("0.123");

        assert.equal(testmask.value, "€ 0.123", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test(
    "numeric placeholder 0 prefix € type 0.123 - backspace - Webunity",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        groupSeparator: ",",
        placeholder: "0",
        prefix: "€ "
      }).mask(testmask);

      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("0.123");
        $("#testmask").SendKey(keys.Backspace);

        assert.equal(testmask.value, "€ 0.12", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test(
    "numeric placeholder 0 prefix € type 0.123 + add 1 in front - Webunity",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        groupSeparator: ",",
        placeholder: "0",
        prefix: "€ "
      }).mask(testmask);

      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("0.123");
        $.caret(testmask, 2);
        $("#testmask").Type("1");

        assert.equal(testmask.value, "€ 10.123", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test(
    "numeric placeholder 0 prefix € type 0.123 + add 123 in front - Webunity",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        placeholder: "0",
        prefix: "€ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("0.123");
      $.caret(testmask, 2);
      $("#testmask").Type("123");

      assert.equal(testmask.value, "€ 1230.123", "Result " + testmask.value);
    }
  );

  qunit.test(
    "numeric placeholder 0 prefix € type 0.123 + add 123 in front - Webunity",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        groupSeparator: ",",
        placeholder: "0",
        prefix: "€ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("0.123");
      $.caret(testmask, 2);
      $("#testmask").Type("123");

      assert.equal(testmask.value, "€ 1,230.123", "Result " + testmask.value);
    }
  );

  qunit.test(
    'inputmask("numeric", { prefix: "€ " }") - input 12345.12',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        prefix: "€ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("12345.12");

      assert.equal(testmask.value, "€ 12345.12", "Result " + testmask.value);
    }
  );

  qunit.test(
    'inputmask("decimal", { groupSeparator: "," }") - input 12345.123',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        groupSeparator: ","
      }).mask(testmask);

      testmask.focus();

      $("#testmask").SendKey("1");
      $("#testmask").SendKey("2");
      $("#testmask").SendKey("3");
      $("#testmask").SendKey("4");
      $("#testmask").SendKey("5");
      $("#testmask").SendKey(".");
      $("#testmask").SendKey("1");
      $("#testmask").SendKey("2");
      $("#testmask").SendKey("3");

      assert.equal(testmask.value, "12,345.123", "Result " + testmask.value);
    }
  );

  qunit.test(
    'inputmask("decimal", { groupSeparator: ","}") - input 12345.123 + remove .123',
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        groupSeparator: ","
      }).mask(testmask);

      testmask.focus();

      $("#testmask").Type("12345.123");
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      $(testmask).trigger("blur");
      setTimeout(function () {
        assert.equal(testmask.value, "12,345", "Result " + testmask.value);
        done();
      }, 0);
    }
  );
  qunit.test(
    'inputmask("decimal", { groupSeparator: "," }") - input 12345.123 + replace .123 => .789',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        groupSeparator: ","
      }).mask(testmask);

      testmask.focus();

      $("#testmask").Type("12345.123");
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").Type("789");

      assert.equal(testmask.value, "12,345.789", "Result " + testmask.value);
    }
  );
  qunit.test(
    'inputmask("decimal", { groupSeparator: "," }") - input 12345.123 + select replace .123 => .789',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        groupSeparator: ","
      }).mask(testmask);

      testmask.focus();

      $("#testmask").Type("12345.123");
      // $("#testmask").trigger("click");
      $.caret(testmask, 6, 10);
      $("#testmask").Type(".789");

      assert.equal(testmask.value, "12,345.789", "Result " + testmask.value);
    }
  );
  qunit.test(
    'inputmask("decimal", { groupSeparator: "," }") - input 12345.123 + remove .123',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        groupSeparator: ","
      }).mask(testmask);

      testmask.focus();

      $("#testmask").Type("12345.123");
      // $("#testmask").trigger("click");
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $(testmask).trigger("blur");
      assert.equal(testmask.value, "12,345", "Result " + testmask.value);
    }
  );
  qunit.test(
    'inputmask("decimal") - input 12345.123 + remove .123',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {}).mask(testmask);

      testmask.focus();

      $("#testmask").Type("12345.123");
      // $("#testmask").trigger("click");
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $(testmask).trigger("blur");
      assert.equal(testmask.value, "12345", "Result " + testmask.value);
    }
  );
  qunit.test(
    'inputmask("decimal") - input 12345.123 + replace .123 => .789',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {}).mask(testmask);

      testmask.focus();

      $("#testmask").Type("12345.123");
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.ArrowLeft);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").Type(".789");

      assert.equal(testmask.value, "12345.789", "Result " + testmask.value);
    }
  );

  qunit.test('inputmask("decimal") - maxlength 10', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" maxlength="10" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal").mask(testmask);

    testmask.focus();

    $("#testmask").Type("123456789012345");

    assert.equal(testmask.value, "1234567890", "Result " + testmask.value);
  });

  qunit.test('inputmask("decimal")', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal").mask(testmask);

    testmask.focus();

    $("#testmask").Type("1234567890");
    $.caret(testmask, 0, 10);
    $("#testmask").Type("12345");

    assert.equal(testmask.value, "12345", "Result " + testmask.value);
  });

  qunit.test('inputmask("decimal") - value="1234567890"', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" value="1234567890" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal").mask(testmask);

    testmask.focus();

    $.caret(testmask, 0, 10);
    $("#testmask").Type("12345");

    assert.equal(testmask.value, "12345", "Result " + testmask.value);
  });

  qunit.test('inputmask("decimal")', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal").mask(testmask);

    testmask.focus();

    $("#testmask").Type("1234567890");
    $.caret(testmask, 3, 5);
    $("#testmask").SendKey("0");

    assert.equal(testmask.value, "123067890", "Result " + testmask.value);
  });

  qunit.test('inputmask("decimal") - value="1234567890"', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" value="1234567890" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal").mask(testmask);

    testmask.focus();

    $.caret(testmask, 3, 5);
    $("#testmask").SendKey("0");

    assert.equal(testmask.value, "123067890", "Result " + testmask.value);
  });

  qunit.test(
    'inputmask("decimal") - value="123.45" Replace last integer',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        digits: 2
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("123.45");
      $.caret(testmask, 2, 3);
      $("#testmask").SendKey("7");

      assert.equal(testmask.value, "127.45", "Result " + testmask.value);
    }
  );

  qunit.test(
    'inputmask("decimal", { digits: 2 }) - value="123" - RomeroMsk',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        digits: 2
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("123");
      $.caret(testmask, 0, 3);
      $("#testmask").Type(",,...");
      $("#testmask").Type("45");

      assert.equal(testmask.value, "0.45", "Result " + testmask.value);
    }
  );

  qunit.test(
    "inputmask - Multiple inputs masked, Integer mask doesn't allow typing - #402 - albatrocity",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      $fixture.append('<input type="text" id="testmask2" />');
      const testmask2 = document.getElementById("testmask2");
      Inputmask("integer", {
        groupSeparator: ","
      }).mask(testmask);
      Inputmask("(999)-999-9999").mask(testmask2);

      testmask.focus();
      $("#testmask").Type("12345");

      assert.equal(testmask.value, "12,345", "Result " + testmask.value);

      $("#testmask2").remove();
    }
  );

  qunit.test(
    "decimal alias with groupseparator delete - YoussefTaghlabi",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ".",
        groupSeparator: ",",
        digits: 2,
        allowMinus: true
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("1234567");
      $.caret(testmask, 0);
      $("#testmask").SendKey(keys.Delete);

      assert.equal(testmask.value, "234,567", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias with groupseparator backspace - YoussefTaghlabi",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ".",
        groupSeparator: ",",
        digits: 2,
        allowMinus: true
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("1234567");
      $.caret(testmask, 1);
      $("#testmask").SendKey(keys.Backspace);

      assert.equal(testmask.value, "234,567", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias with minus - type -123456 - YoussefTaghlabi",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ".",
        groupSeparator: ",",
        digits: 2,
        allowMinus: true
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("-123456");

      assert.equal(testmask.value, "-123,456", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias with plus or minus & autogroup - type 123465 - - YoussefTaghlabi",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ".",
        groupSeparator: ",",
        digits: 2,
        allowMinus: true
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("123456");
      $.caret(testmask, 0);
      $("#testmask").SendKey("-");

      assert.equal(testmask.value, "-123,456", "Result " + testmask.value);
    }
  );

  qunit.test("decimal alias with plus or minus & autogroup", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      radixPoint: ".",
      groupSeparator: ",",
      digits: 2,
      allowMinus: true
    }).mask(testmask);

    testmask.focus();
    $("#testmask").Type("1234.56");

    assert.equal(testmask.value, "1,234.56", "Result " + testmask.value);
  });

  qunit.test(
    "decimal alias set value with val() - kochelmonster",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ",",
        groupSeparator: ".",
        digits: 2,
        autoGroup: true,
        suffix: " €"
      }).mask(testmask);

      $("#testmask").val("39.399.392,22 €");

      assert.equal(
        testmask.value,
        "39.399.392,22 €",
        "Result " + testmask.value
      );
    }
  );

  qunit.test(
    'inputmask("decimal") - value="123.1" blur digitsoptional',
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        digits: 3
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("123.1");
      $(testmask).trigger("blur");
      setTimeout(function () {
        assert.equal(testmask.value, "123.1", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test('inputmask("decimal") - value="123.1" blur', function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      digits: 3,
      digitsOptional: false
    }).mask(testmask);

    testmask.focus();
    $("#testmask").val("123.1");
    $(testmask).trigger("blur");
    setTimeout(function () {
      assert.equal(testmask.value, "123.100", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("currency alias - 200000 => replace 2 to 3", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("200000");
      $.caret(testmask, 2, 3);
      $("#testmask").Type("3");
      assert.equal(testmask.value, "$ 300,000.00", "Result " + testmask.value);
      done();
    }, 5);
  });

  qunit.test('inputmask("integer") - -0 - laxmikantG', function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("integer", {
      placeholder: "0"
    }).mask(testmask);

    testmask.focus();
    $("#testmask").Type("-0");
    $(testmask).trigger("blur");
    setTimeout(function () {
      assert.equal(testmask.value, "0", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test('inputmask("integer") - 123- - laxmikantG', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("integer", {
      placeholder: "0"
    }).mask(testmask);

    testmask.focus();
    $("#testmask").Type("123-");

    assert.equal(testmask.value, "-123", "Result " + testmask.value);
  });

  qunit.test(
    'inputmask("decimal") - val("-5000,77"); - ManRueda',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        groupSeparator: ".",
        digits: 2,
        radixPoint: ","
      }).mask(testmask);

      $("#testmask").val("-5000,77");

      assert.equal(testmask.value, "-5.000,77", "Result " + testmask.value);
    }
  );

  qunit.test('inputmask("decimal") - -0 - ManRueda', function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      groupSeparator: ".",
      digits: 2,
      radixPoint: ","
    }).mask(testmask);

    $("#testmask").val("-0");
    $(testmask).trigger("blur");
    setTimeout(function () {
      assert.equal(testmask.value, "0", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test('inputmask("integer") - -5.000,77 - DrSammyD', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("integer", {
      placeholder: "0"
    }).mask(testmask);

    testmask.value = -5000.77;
    $(testmask).trigger("blur");

    assert.equal(testmask.value, "-5001", "Result " + testmask.value);
  });

  qunit.test('inputmask("integer") - 5.000,77 - DrSammyD', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("integer", {
      placeholder: "0",
      radixPoint: ","
    }).mask(testmask);

    $("#testmask").val("5.000,77");
    $(testmask).trigger("blur");

    assert.equal(testmask.value, "5001", "Result " + testmask.value);
  });

  qunit.test(
    'inputmask("decimal placeholder :"" digitsoptional: false) - 123 - loostro',
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="0,00" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ",",
        digits: 2,
        digitsOptional: false,
        groupSeparator: " ",
        allowMinus: false
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      $.caret(testmask, 0);

      setTimeout(function () {
        $("#testmask").Type("123");
        assert.equal(testmask.value, "123,00", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    'inputmask("decimal placeholder :"0" digitsoptional: false) - .12 - YodaJM',
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        digits: 2,
        placeholder: "0",
        digitsOptional: false
      }).mask(testmask);
      testmask.focus();
      $.caret(testmask, 0, 4);

      setTimeout(function () {
        $("#testmask").Type(".12");
        assert.equal(testmask.value, "0.12", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test('inputmask("decimal") - 123456   78 - babupca', function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask({
      alias: "decimal",
      digits: 3,
      allowMinus: false,
      digitsOptional: false,
      placeholder: "0"
    }).mask(testmask);
    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("123456");
      $.caret(testmask, 8);
      $("#testmask").Type("78");
      $.caret(testmask, 5);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "12346.078", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("currency alias - 1234 => del 1", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234");
      $.caret(testmask, 3);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "$ 234.00", "Result " + testmask.value);
      done();
    }, 5);
  });

  qunit.test(
    "currency alias - 0.02 => type 1 in integer part",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("0.02");
        $.caret(testmask, 3);
        $("#testmask").SendKey("1");
        assert.equal(testmask.value, "$ 1.02", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    "currency alias - 0.02 => position before 0 type 1 in integer part",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("0.02");
        $.caret(testmask, 2);
        $("#testmask").SendKey("1");
        assert.equal(testmask.value, "$ 10.02", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    "currency alias - 1.23 => del 1 in integer part",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("1.23");
        $.caret(testmask, 3);
        $("#testmask").SendKey(keys.Backspace);
        assert.equal(testmask.value, "$ 0.23", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test("currency alias - 1234.56 => delete all", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234.56");
      $.caret(testmask, 0, 10);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(
        testmask.inputmask._valueGet(true),
        "$ 0.00",
        "Result " + testmask.inputmask._valueGet(true)
      );
      done();
    }, 5);
  });

  qunit.test(
    "numeric prefix='$' - paste 1234.56 - baileyjames9 & TheAndyBob",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        radixPoint: ".",
        groupSeparator: ",",
        digits: 2,
        autoGroup: true,
        prefix: "$" // No Space, this will truncate the first character
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").paste("1234.56");
        assert.equal(testmask.value, "$1,234.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    "currency alias - 1234.56 => select integer press 1 - babupca",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("1234.56");
        $.caret(testmask, 0, 7);
        $("#testmask").SendKey("1");
        assert.equal(testmask.value, "$ 1.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    "currency alias - 123.56 => select integer press 1 - babupca",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("123.56");
        $.caret(testmask, 0, 5);
        $("#testmask").SendKey("1");
        assert.equal(testmask.value, "$ 1.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    "currency alias - 123.56 => select integer press 1 - babupca",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$"
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("123.56");
        $.caret(testmask, 0, 4);
        $("#testmask").SendKey("1");
        assert.equal(testmask.value, "$1.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test("currency alias - min 1000", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      min: 1000,
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    setTimeout(function () {
      $("#testmask").trigger("blur");
      setTimeout(function () {
        assert.equal(testmask.value, "", "Result " + testmask.value);
        done();
      }, 0);
    }, 0);
  });

  qunit.test("currency alias - max 1000 - type 1234", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      max: 1000,
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("1234");
      $("#testmask").trigger("blur");
      setTimeout(function () {
        assert.equal(testmask.value, "$ 123.00", "Result " + testmask.value);
        done();
      }, 0);
    }, 5);
  });

  qunit.test(
    "currency alias - type 1010 delete first 1 - FilipeZhou",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("1010");
        $.caret(testmask, 3);
        $("#testmask").SendKey(keys.Backspace);
        assert.equal(testmask.value, "$ 10.00", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test(
    "currency alias - type 1010 delete middle 1 - FilipeZhou",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("1010");
        $.caret(testmask, 6);
        $("#testmask").SendKey(keys.Backspace);
        assert.equal(testmask.value, "$ 100.00", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test("currency alias - type -1234 delete -", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("-1234");
      $.caret(testmask, 0);
      $("#testmask").SendKey(keys.Delete);
      assert.equal(testmask.value, "$ 1,234.00", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test(
    "decimal alias - type 12345.12 add 6 in front - freeze - DatXN",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" maxlength=\'8\' />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        digits: 2,
        allowMinus: false
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      $("#testmask").Type("12345.12");
      $.caret(testmask, 0);
      $("#testmask").SendKey("6");
      assert.equal(testmask.value, "12345.12", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias - type 123456789 - add , before 8 - jpontet",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        allowMinus: true,
        digits: 2,
        radixPoint: ",",
        groupSeparator: " ",
        rightAlign: false
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      $("#testmask").Type("123456789");
      $.caret(testmask, 9);
      $("#testmask").SendKey(",");
      assert.equal(testmask.value, "1 234 567,89", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias - type 123456789 - add , before 8 - backspace - jpontet",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        allowMinus: true,
        digits: 2,
        radixPoint: ",",
        groupSeparator: " ",
        rightAlign: false
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      $("#testmask").Type("123456789");
      $.caret(testmask, 9);
      $("#testmask").SendKey(",");
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "123 456 789", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias - type 1234567890 - add , before 9 - jpontet",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        allowMinus: true,
        digits: 2,
        radixPoint: ",",
        groupSeparator: " ",
        rightAlign: false
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      $("#testmask").Type("1234567890");
      $.caret(testmask, 11);
      $("#testmask").SendKey(",");
      assert.equal(testmask.value, "12 345 678,90", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias - type 1234567890 - add , before 9 - backspace - jpontet",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        allowMinus: true,
        digits: 2,
        radixPoint: ",",
        groupSeparator: " ",
        rightAlign: false
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      $("#testmask").Type("1234567890");
      $.caret(testmask, 11);
      $("#testmask").SendKey(",");
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "1 234 567 890", "Result " + testmask.value);
    }
  );

  qunit.test(
    'numeric alias - value="-1234" minvalue = 1000',
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-1234" />');
      const testmask = document.getElementById("testmask");
      testmask.focus();
      Inputmask("numeric", {
        allowMinus: true,
        min: 1000,
        max: 3000
      }).mask(testmask);
      testmask.blur();
      setTimeout(function () {
        assert.equal(testmask.value, "1000", "Result " + testmask.value);
        done();
      }, 100);
    }
  );

  qunit.test(
    'numeric alias - value="-1234" minvalue = -1000',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-1234" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        allowMinus: true,
        min: -1000,
        max: 3000
      }).mask(testmask);

      testmask.blur();
      assert.equal(testmask.value, "-1000", "Result " + testmask.value);
    }
  );

  qunit.test('numeric alias - value="1000" minvalue = 1000', function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" value="1000" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      allowMinus: true,
      min: 1000,
      max: 3000
    }).mask(testmask);

    assert.equal(testmask.value, "1000", "Result " + testmask.value);
  });

  qunit.test(
    'numeric alias - value="-1000" minvalue = -1000',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-1000" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        allowMinus: true,
        min: -1000,
        max: 3000
      }).mask(testmask);

      assert.equal(testmask.value, "-1000", "Result " + testmask.value);
    }
  );

  qunit.test(
    "decimal alias - overwrite decimal value - shahvaiz",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        groupSeparator: ",",
        suffix: "%"
      }).mask(testmask);
      $("#testmask").Type("123.123");
      $.caret(testmask, 4, 7);
      $("#testmask").Type("4");
      assert.equal(testmask.value, "123.4%", "Result " + testmask.value);
    }
  );

  qunit.test('numeric alias - placeholder: "_" - lucafik', function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      digits: 2,
      placeholder: "_",
      digitsOptional: false
    }).mask(testmask);
    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("12");
      assert.equal(testmask.value, "12.__", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test(
    "numeric alias - type 123.123 - delete all - ivodopyanov",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric").mask(testmask);
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("123.123");
        $.caret(testmask, 0, testmask.value.length);
        $("#testmask").SendKey(keys.Delete);
        assert.equal(testmask.value, "", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test("currency alias - 123 - isvalid - ivodopyanov", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("123");
      const isValid = Inputmask("currency", {
        prefix: "$ "
      }).isValid(testmask.value);
      assert.equal(
        isValid,
        true,
        "Result " + $(testmask).val() + " : " + isValid
      );
      done();
    }, 0);
  });
  qunit.test(
    "currency alias - $ 99,999,999.00 - isvalid - ivodopyanov",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      $("#testmask").Type("$ 99,999,999.00");
      const isValid = Inputmask("currency", {
        prefix: "$ "
      }).isValid(testmask.value);
      assert.equal(
        isValid,
        true,
        "Result " + $(testmask).val() + " : " + isValid
      );
    }
  );

  qunit.test("numeric alias - digits 2 type 0.12 - gharlan", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" value="0.12" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      digits: 2
    }).mask(testmask);
    $.caret(testmask, 0, 1);
    $("#testmask").Type("1");
    assert.equal(testmask.value, "1.12", "Result " + testmask.value);
  });
  qunit.test(
    "numeric alias - digits 2 select 0 type 1 - gharlan",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="0.00" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        digits: 2
      }).mask(testmask);
      $.caret(testmask, 0, 1);
      $("#testmask").Type("1");
      assert.equal(testmask.value, "1.00", "Result " + testmask.value);
    }
  );
  qunit.test(
    "decimal alias - value 20,00 select 2 type 5 - schmulschubiak",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="20,00" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ",",
        groupSeparator: " ",
        allowMinus: false,
        digits: 2,
        rightAlign: false
      }).mask(testmask);
      $.caret(testmask, 0, 1);
      $("#testmask").Type("5");
      assert.equal(testmask.value, "50,00", "Result " + testmask.value);
    }
  );
  qunit.test(
    "currency numericInput true - type 10020 - jaisonerick",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        allowMinus: false,
        rightAlign: false,
        groupSeparator: ".",
        radixPoint: ",",
        numericInput: true,
        digits: 2,
        prefix: "R$ ",
        unmaskAsNumber: false
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("10020");
        assert.equal(
          $(testmask).val(),
          "R$ 100,20",
          "Result " + $(testmask).val()
        );
        done();
      }, 0);
    }
  );

  qunit.test("numeric - type 978-3498064365 - andreasba", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric").mask(testmask);
    $("#testmask").Type("978-3498064365");
    assert.equal(
      $(testmask).val(),
      "-9783498064365",
      "Result " + $(testmask).val()
    );
  });
  qunit.test("numeric - type 978-3498064365 - andreasba", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      allowMinus: false
    }).mask(testmask);
    testmask.focus();
    $("#testmask").Type("978-3498064365");
    assert.equal(
      $(testmask).val(),
      "9783498064365",
      "Result " + $(testmask).val()
    );
  });
  qunit.test(
    "currency alias - isvalid - ivodopyanov - htmlmasta",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        prefix: "$ "
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        let i, isValid;
        for (i = 0; i < 10; i++) {
          $("#testmask").Type("9");
          isValid = Inputmask("currency", {
            prefix: "$ "
          }).isValid(testmask.value);
          assert.equal(
            isValid,
            true,
            'Value: "' + testmask.value + '"; isValid: ' + isValid
          );
        }
        done();
      }, 0);
    }
  );
  qunit.test("currency - goto last decimal place type 2", async (assert) => {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);
    testmask.focus();
    await new Promise((resolve) => setTimeout(resolve, 0));
    $.caret(testmask, 5);
    $("#testmask").Type("2");
    assert.equal($(testmask).val(), "$ 0.02", "Result " + $(testmask).val());
  });

  qunit.test("decimal minvalue 0,3 - enter 0,2 - Aifz", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask({
      alias: "decimal",
      radixPoint: ",",
      digits: "2",
      min: "0,3",
      max: "5",
      allowMinus: false
    }).mask(testmask);
    testmask.focus();
    $("#testmask").Type("0,2");
    setTimeout(function () {
      testmask.blur();
      assert.equal($(testmask).val(), "0,3", "Result " + $(testmask).val());
      done();
    }, 100);
  });

  qunit.test("currency max = 100 - type 200 - zigtechjs", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("percentage", {
      placeholder: "_",
      digitsOptional: false,
      digits: 2,
      max: 100,
      enforceDigitsOnBlur: true
    }).mask(testmask);
    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("200");
      testmask.blur();
      assert.equal(testmask.value, "20.00 %", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test(
    "Numbers get swapped when cursor near suffix. #1278 - xklepio",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ",",
        digits: "2",
        autoUnmask: false,
        suffix: " €"
      }).mask(testmask);
      testmask.focus();
      $.caret(testmask, 1);
      $("#testmask").Type("52");
      assert.equal(testmask.value, "52 €", "Result " + testmask.value);
    }
  );

  qunit.test("numeric + numericInput #1328 - douglasdtc", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      groupSeparator: ".",
      radixPoint: ",",
      numericInput: true,
      digits: 2
    }).mask(testmask);
    testmask.focus();
    $("#testmask").val("237,38");

    assert.equal(testmask.value, "237,38", "Result " + testmask.value);
  });

  qunit.test("numeric + type -", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      negationSymbol: { front: "(", back: ")" },
      prefix: "$ "
    }).mask(testmask);
    testmask.focus();
    $.caret(testmask, 1);
    $("#testmask").Type("-");

    assert.equal(testmask.value, "($ 0.00)", "Result " + testmask.value);
  });

  qunit.test("numeric + type 123 - select partial type 0", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ "
    }).mask(testmask);
    testmask.focus();
    $("#testmask").val("123");
    $.caret(testmask, 0, 5);
    $("#testmask").Type("0");

    assert.equal(testmask.value, "$ 0.00", "Result " + testmask.value);
  });

  qunit.test(
    'numeric + groupSeparator: "  " backspace, - krajcot',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        digits: 0,
        groupSeparator: " ",
        prefix: "$ "
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("1");
      $.caret(testmask, 3);
      $("#testmask").SendKey(keys.Backspace);

      assert.equal(
        testmask.inputmask._valueGet(true),
        "$ 0",
        "Result " + testmask.inputmask._valueGet(true)
      );
    }
  );

  qunit.test(
    'numeric + groupSeparator: "  " delete, - krajcot',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        digits: 0,
        groupSeparator: " ",
        prefix: "$ "
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("1");
      $.caret(testmask, 2);
      $("#testmask").SendKey(keys.Delete);

      assert.equal(
        testmask.inputmask._valueGet(true),
        "$ 0",
        "Result " + testmask.inputmask._valueGet(true)
      );
    }
  );

  qunit.test("minvalue, - serGlazkov", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask({
      alias: "integer",
      autoUnmask: false,
      rightAlign: false,
      min: 18,
      max: 80,
      prefix: "",
      suffix: " %"
    }).mask(testmask);
    testmask.focus();
    $("#testmask").Type("30");
    $.caret(testmask, 1);
    $("#testmask").SendKey(keys.Delete);
    $("#testmask").Type("1");
    assert.equal(testmask.value, "31 %", "Result " + testmask.value);
  });

  qunit.test("groupseparator ' ' - krajcot", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      groupSeparator: " ",
      suffix: " €",
      prefix: "",
      digits: 0,
      inputEventOnly: false
    }).mask(testmask);
    testmask.focus();
    $("#testmask").Type("0");
    setTimeout(function () {
      assert.equal(testmask.value, "0 €", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("decimal set 0.50", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      radixPoint: ",",
      groupSeparator: ".",
      digits: 2,
      removeMaskOnSubmit: false,
      enforceDigitsOnBlur: true,
      inputType: "number"
    }).mask(testmask);

    $(testmask).val("0.50");
    testmask.blur();
    assert.equal(testmask.value, "0,50", "Result " + testmask.value);
  });

  qunit.test("decimal set 1.000", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      radixPoint: ",",
      groupSeparator: ".",
      digits: 2,
      removeMaskOnSubmit: false
    }).mask(testmask);

    $(testmask).val("1.000");

    assert.equal(testmask.value, "1.000", "Result " + testmask.value);
  });
  qunit.test("decimal set 1234.56", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      radixPoint: ",",
      groupSeparator: ".",
      digits: 2,
      removeMaskOnSubmit: false,
      inputType: "number"
    }).mask(testmask);

    $(testmask).val("1234.56");

    assert.equal(testmask.value, "1.234,56", "Result " + testmask.value);
  });

  qunit.test("currency  set 100.00 - NurGuz", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      radixPoint: ",",
      inputType: "number",
      prefix: "$ "
    }).mask(testmask);

    $(testmask).val("100.00");

    assert.equal(testmask.value, "$ 100,00", "Result " + testmask.value);
  });

  qunit.test("decimal suffix: years => yers - marcelokohl", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      suffix: " years",
      rightAlign: false,
      onBeforeMask: function (value, opts) {
        return value;
      }
    }).mask(testmask);

    $(testmask).val("1");

    assert.equal(testmask.value, "1 years", "Result " + testmask.value);
  });

  qunit.test(
    "decimal type 38700 delete 7 type 8 - Borzák Attila",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", { groupSeparator: "," }).mask(testmask);

      $(testmask).Type("38800");
      $.caret(testmask, 3);
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").Type("8");

      assert.equal(testmask.value, "38,800", "Result " + testmask.value);
    }
  );

  qunit.test("decimal type 100. delete - Borzák Attila", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", { groupSeparator: "," }).mask(testmask);

    $(testmask).Type("100.");
    $("#testmask").SendKey(keys.Backspace);

    assert.equal(testmask.value, "100", "Result " + testmask.value);
  });

  // The block that makes #1351 work shipped in beta.25 without a test of its
  // own. Deleting in the integer part has to take the digit out and repad the
  // fraction, otherwise the fixed digit count is silently lost, and the caret
  // has to stay in the integer part instead of falling into the fraction.
  qunit.test(
    "currency + delete in the integer part repads the fraction",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        max: "99999999.99",
        alias: "currency",
        prefix: "",
        autoUnmask: true
      }).mask(testmask);

      // the engine removes the digit for Backspace but not for a Delete in
      // the integer part, so the Delete case is the one that needs the
      // repad - without it "2.34" cannot lose its leading digit
      $(testmask).Type("2.34");
      $.caret(testmask, 0);
      $("#testmask").SendKey(keys.Delete);
      assert.equal(testmask.value, "0.34", "Result " + testmask.value);

      // and the radix dance: Backspace in the integer part leaves the caret
      // on the integer digit next to the radix point, not in the fraction
      const $fixture2 = $("#qunit-fixture");
      $fixture2.append('<input type="text" id="testmask2" />');
      const testmask2 = document.getElementById("testmask2");
      Inputmask({
        max: "99999999.99",
        alias: "currency",
        prefix: "",
        autoUnmask: true
      }).mask(testmask2);
      $(testmask2).Type("2.34");
      $.caret(testmask2, 1);
      $("#testmask2").SendKey(keys.Backspace);
      assert.equal(testmask2.value, "0.34", "Result " + testmask2.value);
      assert.deepEqual(
        $.caret(testmask2),
        { begin: 1, end: 1 },
        "caret stays left of the radix point"
      );
    }
  );

  qunit.test("Currency digits and delete #1351 - kousenlsn", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask({
      max: "99999999.99",
      alias: "currency",
      prefix: "",
      autoUnmask: true
    }).mask(testmask);

    $(testmask).Type("1.23");
    $.caret(testmask, 0);
    $("#testmask").SendKey(keys.Delete);
    $("#testmask").SendKey(keys.Delete);
    $("#testmask").SendKey(keys.Delete);
    $("#testmask").SendKey(keys.Delete);

    assert.equal(testmask.value, "0.00", "Result " + testmask.value);
  });

  qunit.test(
    "numeric + (negationSymbol = parentheses) + (clearIncomplete = true) + type -123. then blur",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        rightAlign: false,
        digits: 3,
        enforceDigitsOnBlur: true,
        groupSeparator: ",",
        negationSymbol: {
          front: "(",
          back: ")"
        },
        clearIncomplete: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").val("-123.");
      testmask.blur();

      assert.equal(testmask.value, "(123.000)", "Result " + testmask.value);
    }
  );

  qunit.test("numeric rounding with digits 0 - dianavele", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" value="123,67"/>');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      radixPoint: ",",
      groupSeparator: ".",
      digits: 0,
      showMaskOnHover: false,
      showMaskOnFocus: false,
      placeholder: "0",
      digitsOptional: false,
      clearMaskOnLostFocus: false
    }).mask(testmask);

    assert.equal(testmask.value, "124", "Result " + testmask.value);
  });

  qunit.test("set 0.001 - ghost", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" value="0.001"/>');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      digits: 3,
      digitsOptional: false,
      suffix: " €",
      rightAlign: 0,
      groupSeparator: ".",
      radixPoint: ",",
      placeholder: "0",
      autoUnmask: true,
      removeMaskOnSubmit: true,
      inputType: "number"
    }).mask(testmask);

    assert.equal(testmask.value, "0,001", "Result " + testmask.value);
  });

  qunit.test(
    "percentage digits: 2 max: 1000.01 - jamesRUSS2 #2177",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("percentage", {
        digits: 2,
        max: "1000.01"
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("9999");

      assert.equal(testmask.value, "999 %", "Result " + testmask.value);
    }
  );

  qunit.test(
    "'Decimal'. New entered value is automatically prefixed with '.' #2189",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal").mask(testmask);

      testmask.focus();
      $("#testmask").Type("123.45");
      $.caret(testmask, 0, "123.45".length);
      $("#testmask").Type("1");
      assert.equal(testmask.value, "1", "Result " + testmask.value);
    }
  );

  qunit.test("Decimal - select all type radixpoint - #2188", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      digits: 8,
      digitsOptional: false,
      max: 999999999,
      placeholder: "0.00000000",
      rightAlign: false,
      showMaskOnHover: false
    }).mask(testmask);

    testmask.focus();
    $("#testmask").Type("123.45");
    $.caret(testmask, 0, "0.00000000".length);
    $("#testmask").Type(".1");
    assert.equal(testmask.value, "0.10000000", "Result " + testmask.value);
  });

  qunit.test("Decimal - set 0.0000001 - #2110", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("decimal", {
      alias: "decimal",
      placeholder: "",
      digits: 7,
      digitsOptional: true,
      groupSeparator: " ",
      autoGroup: true,
      showMaskOnHover: false,
      showMaskOnFocus: false,
      clearIncomplete: false
    }).mask(testmask);

    $("#testmask").val("0.0000001");
    assert.equal(testmask.value, "0.0000001", "Result " + testmask.value);
  });

  qunit.test("currency type 1234.56 + backspace x4", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask"/>');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      prefix: "$ ",
      inputEventOnly: false
    }).mask(testmask);
    testmask.focus();
    $.caret(testmask, 3);
    setTimeout(function () {
      $(testmask).Type("1234.56");
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "$ 123.00", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("numeric 1 - #1617 - inputEventOnly false", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      groupSeparator: ".",
      radixPoint: ",",
      placeholder: "0",
      digits: 2,
      digitsOptional: false,
      clearMaskOnLostFocus: false,
      inputEventOnly: false
    }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $(testmask).Type("56,03");
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "5,00", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test(
    "digitsOptional: true + suffix not working as expected. can't enter decimal digits #2212",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        groupSeparator: ",",
        suffix: " EUR",
        digits: 2,
        digitsOptional: true // BUG
      }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $(testmask).Type("1234.56");
        assert.equal(
          testmask.value,
          "1,234.56 EUR",
          "Result " + testmask.value
        );
        done();
      }, 0);
    }
  );

  qunit.test(
    "initial 12345 - add new number at the end with positionCaretOnClick: select, using END key - #2223",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        positionCaretOnClick: "select",
        radixFocus: true,
        digitsOptional: false,
        digits: 2,
        _radixDance: true,
        numericInput: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      $(testmask).Type("12345");
      setTimeout(function () {
        $("#testmask").SendKey(keys.End);
        $(testmask).Type("6");
        assert.equal(testmask.value, "1234.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    "initial 123.45 - add new number at the end with positionCaretOnClick: select, using END key - #2223",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="123.45" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        positionCaretOnClick: "select",
        radixFocus: true,
        digitsOptional: false,
        digits: 2,
        _radixDance: true,
        numericInput: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").SendKey(keys.End);
        $(testmask).Type("6");

        assert.equal(testmask.value, "1234.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );
  qunit.test(
    "initial 12345 - add new number at the end with positionCaretOnClick: select, using RIGHT key - #2223",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        positionCaretOnClick: "select",
        radixFocus: true,
        digitsOptional: false,
        digits: 2,
        _radixDance: true,
        numericInput: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      $(testmask).Type("12345");
      setTimeout(function () {
        $("#testmask").SendKey(keys.ArrowRight);
        $(testmask).Type("6");
        assert.equal(testmask.value, "1234.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );
  qunit.test(
    "initial 123.45 - add new number at the end with positionCaretOnClick: select, using RIGHT key - #2223",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="123.45" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        positionCaretOnClick: "select",
        radixFocus: true,
        digitsOptional: false,
        digits: 2,
        _radixDance: true,
        numericInput: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").SendKey(keys.ArrowRight);
        $(testmask).Type("6");
        assert.equal(testmask.value, "1234.56", "Result " + testmask.value);
        done();
      }, 5);
    }
  );

  qunit.test(
    "numeric digitsOptional true initial value 123.4",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="123.4" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        max: 999.99,
        digits: 2,
        digitsOptional: true
      }).mask(testmask);
      assert.equal(testmask.value, "123.4", "Result " + testmask.value);
    }
  );
  qunit.test(
    "numeric digitsOptional false initial value 123.4",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="123.4" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        max: 999.99,
        digits: 2,
        digitsOptional: false
      }).mask(testmask);
      assert.equal(testmask.value, "123.40", "Result " + testmask.value);
    }
  );

  qunit.test("numeric clear value - honboubao", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask"/>');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      radixPoint: ",",
      placeholder: "_",
      digits: 2,
      digitsOptional: false
    }).mask(testmask);
    testmask.value = "";

    assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
  });

  qunit.test(
    "Set negative value in percentage - estraschnov",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ".",
        groupSeparator: ",",
        autoGroup: true,
        suffix: " %",
        clearMaskOnLostFocus: false
      }).mask(testmask);

      testmask.value = -54;

      assert.equal(testmask.value, "-54 %", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "setvalue() removes number before comma when positionCaretOnClick and digitsOptional are set. #2457",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "numeric",
        digits: 2,
        digitsOptional: false,
        positionCaretOnClick: "select",
        suffix: " €"
      }).mask(testmask);
      testmask.inputmask.setValue(12.36);

      assert.equal(
        testmask.value,
        "12.36 €",
        'Result "' + testmask.value + '"'
      );
    }
  );

  qunit.test(
    "Highlighting Values with Negative Numbers #2714",
    function (assert) {
      runNegativeSelectionOverwriteCase(assert, "-3");
    }
  );

  function runNegativeSelectionOverwriteCase(assert, initialValue) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask"/>');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", {
      digits: 0,
      groupSeparator: ",",
      shortcuts: null
    }).mask(testmask);

    $(testmask).Type(initialValue);
    $.caret(testmask, 0, testmask.value.length);

    $(testmask).Type("4");
    assert.equal(
      testmask.value,
      "4",
      'Result "' + testmask.value + '" for ' + initialValue
    );
  }

  qunit.test(
    "Highlighting Values with Negative Numbers -30 #2714",
    function (assert) {
      runNegativeSelectionOverwriteCase(assert, "-30");
    }
  );

  qunit.test(
    "Highlighting Values with Negative Numbers -300 #2714",
    function (assert) {
      runNegativeSelectionOverwriteCase(assert, "-300");
    }
  );

  qunit.test(
    "Highlighting Values with Negative Numbers -3000 #2714",
    function (assert) {
      runNegativeSelectionOverwriteCase(assert, "-3000");
    }
  );

  qunit.test(
    "Typing over selected value with decimal digits - #2893",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("percentage", {
        digits: 1,
        clearMaskOnEmpty: true,
        showMaskOnHover: false,
        inputType: "number",
        radixPoint: ".",
        groupSeparator: ","
      }).mask(testmask);

      $(testmask).Type("5.0");
      $.caret(testmask, 0, testmask.value.length);
      $(testmask).Type("4");
      assert.equal(testmask.value, "4 %", 'Result "' + testmask.value + '"');
      $(testmask).Type(".2");
      assert.equal(testmask.value, "4.2 %", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "Numeric field value resets to min value if min > 0 and value is blank - #2863",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        min: 10,
        max: 100,
        digits: 2,
        shortcuts: null
      }).mask(testmask);
      // blank value on focus should NOT reset to min
      $(testmask).Type("");
      $(testmask).trigger("blur");
      assert.equal(
        testmask.value,
        "",
        "Blank value should stay blank, not reset to min"
      );
      // whitespace value should also NOT reset to min
      $(testmask).Type("   ");
      $(testmask).trigger("blur");
      assert.equal(
        testmask.value,
        "",
        "Whitespace value should stay blank, not reset to min"
      );
    }
  );

  qunit.test(
    "decimal with suffix - blank or whitespace value is not reset to min - #2863",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        radixPoint: ",",
        groupSeparator: ".",
        placeholder: "",
        digits: 2,
        suffix: " \u20ac",
        rightAlign: true,
        autoUnmask: true,
        min: 10
      }).mask(testmask);

      // the 5.x strict setvalue path skips onBeforeMask, so the clamp lives in
      // the numeric onBeforeWrite hook; a blank value must not read as 0
      testmask.inputmask.setValue("");
      assert.equal(testmask.value, "", "Blank value stays empty");

      testmask.inputmask.setValue(" ");
      assert.equal(testmask.value, "", "Whitespace value stays empty");

      $(testmask).val(" ");
      testmask.blur();
      assert.equal(testmask.value, "", "Whitespace value stays empty on blur");
    }
  );

  qunit.test(
    "Initial value with group separator and radix point - #2850",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        alias: "numeric",
        groupSeparator: ",",
        autoGroup: true,
        digits: 2,
        radixPoint: ".",
        digitsOptional: false,
        allowMinus: false,
        prefix: "",
        placeholder: ""
      }).mask(testmask);
      testmask.inputmask.setValue("10000.23");
      assert.equal(
        testmask.value,
        "10,000.23",
        'Result "' + testmask.value + '"'
      );
    }
  );

  qunit.test(
    "decimal min/max - type negative value with radix - #2846",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        digits: 3,
        min: -100,
        max: 30,
        shortcuts: null
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("-32.123");
      setTimeout(function () {
        assert.equal(
          $(testmask).val(),
          "-32.123",
          'Result "' + $(testmask).val() + '"'
        );
        done();
      }, 100);
    }
  );

  qunit.test(
    "Unable to replace deleted characters right of decimal with placeholder - #2801",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        digits: 2,
        groupSeparator: "",
        radixPoint: ".",
        shortcuts: null,
        placeholder: "0"
      }).mask(testmask);
      $(testmask).Type("12.34");
      // Position caret after radix point
      $.caret(testmask, 4, 4);
      // Delete "34"
      $("#testmask").SendKey(keys.Delete);
      $("#testmask").SendKey(keys.Delete);
      // Should be able to type new digits
      $(testmask).Type("56");
      assert.equal(testmask.value, "12.56", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test("Currency set null value - #2789", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask"/>');
    const testmask = document.getElementById("testmask");
    Inputmask("currency").mask(testmask);
    testmask.value = null;
    assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
  });

  qunit.test(
    "Minus is being deleted with the first digit #2860",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        digits: 0,
        groupSeparator: ",",
        shortcuts: null
      }).mask(testmask);
      $(testmask).Type("-1234");
      $.caret(testmask, 2, 2);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "-234", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test("Clearing value leaves sticky minus #2890", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask"/>');
    const testmask = document.getElementById("testmask");
    Inputmask("currency", {
      autoUnmask: true,
      digitsOptional: true,
      placeholder: "",
      rightAlign: false,
      substituteRadixPoint: false,
      enforceDigitsOnBlur: true
    }).mask(testmask);
    $(testmask).Type("-123");
    $("#testmask").SendKey(keys.Backspace);
    $("#testmask").SendKey(keys.Backspace);
    $("#testmask").SendKey(keys.Backspace);
    assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
  });

  function currency2890Options() {
    return {
      autoUnmask: true,
      digitsOptional: true,
      placeholder: "",
      rightAlign: false,
      substituteRadixPoint: false,
      enforceDigitsOnBlur: true
    };
  }

  qunit.test(
    "Clearing value leaves lone radix on select-all + delete #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("100.");
      testmask.blur();
      assert.equal(testmask.value, "100.00", 'Result "' + testmask.value + '"');
      testmask.focus();
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Delete);
      const masked = testmask.inputmask._valueGet();
      assert.equal(
        masked,
        "",
        'masked "' + masked + '" value "' + testmask.value + '"'
      );
    }
  );

  qunit.test(
    "Clearing value leaves lone radix on select-all + backspace #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("100.");
      testmask.blur();
      assert.equal(testmask.value, "100.00", 'Result "' + testmask.value + '"');
      testmask.focus();
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "Clearing value leaves lone radix on backspace digits #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("100.");
      testmask.blur();
      assert.equal(testmask.value, "100.00", 'Result "' + testmask.value + '"');
      testmask.focus();
      $.caret(testmask, testmask.value.length, testmask.value.length);
      for (let i = 0; i < 6; i++) {
        $("#testmask").SendKey(keys.Backspace);
      }
      assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "Clearing value leaves lone radix on select-all + delete without blur #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("100.");
      assert.equal(testmask.value, "100.", 'Result "' + testmask.value + '"');
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Delete);
      assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "Clearing value leaves lone radix on backspace the radix #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("100.");
      assert.equal(testmask.value, "100.", 'Result "' + testmask.value + '"');
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "Clearing value leaves lone radix without autoUnmask #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        digitsOptional: true,
        placeholder: "",
        rightAlign: false,
        substituteRadixPoint: false,
        enforceDigitsOnBlur: true
      }).mask(testmask);
      $(testmask).Type("100.");
      testmask.blur();
      assert.equal(testmask.value, "100.00", 'Result "' + testmask.value + '"');
      testmask.focus();
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Delete);
      const masked = testmask.inputmask._valueGet();
      assert.equal(
        masked,
        "",
        'masked "' + masked + '" value "' + testmask.value + '"'
      );
    }
  );

  qunit.test(
    "Clearing value leaves lone radix after click focus #2890",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("100.");
      testmask.blur();
      assert.equal(testmask.value, "100.00", 'Result "' + testmask.value + '"');
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $.caret(testmask, 0, testmask.value.length);
        $("#testmask").SendKey(keys.Delete);
        assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
        done();
      }, 50);
    }
  );

  qunit.test(
    "Clearing value leaves lone radix on select digits around radix #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("100.");
      testmask.blur();
      assert.equal(testmask.value, "100.00", 'Result "' + testmask.value + '"');
      testmask.focus();
      $.caret(testmask, 0, 3);
      $("#testmask").SendKey(keys.Delete);
      assert.equal(
        testmask.value,
        ".00",
        'after delete 100 -> value "' + testmask.value + '"'
      );
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Delete);
      assert.equal(
        testmask.value,
        "",
        'after delete .00 -> value "' + testmask.value + '"'
      );
    }
  );

  qunit.test(
    "Clearing value leaves sticky minus typed alone #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("-");
      assert.equal(testmask.value, "-", 'Result "' + testmask.value + '"');
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "Clearing value leaves sticky minus paren negationSymbol #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", {
        ...currency2890Options(),
        negationSymbol: { front: "(", back: ")" }
      }).mask(testmask);
      $(testmask).Type("(1");
      assert.equal(testmask.value, "(1)", 'Result "' + testmask.value + '"');
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
    }
  );

  qunit.test(
    "Clearing value leaves sticky minus on select-all + delete #2890",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask"/>');
      const testmask = document.getElementById("testmask");
      Inputmask("currency", currency2890Options()).mask(testmask);
      $(testmask).Type("-123");
      assert.equal(testmask.value, "-123", 'Result "' + testmask.value + '"');
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Delete);
      assert.equal(testmask.value, "", 'Result "' + testmask.value + '"');
    }
  );

  function decimal2615Test(name, opts, actions, expected) {
    qunit.test("decimal $ - " + name + " - #2615", function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        digits: 2,
        prefix: "$",
        ...opts
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        actions(testmask);
        assert.equal(testmask.value, expected, "Result " + testmask.value);
        done();
      }, 0);
    });
  }

  decimal2615Test(
    "cursor at 0, type 5",
    {},
    function (testmask) {
      $.caret(testmask, 0);
      $("#testmask").SendKey("5");
    },
    "$5"
  );

  decimal2615Test(
    "type -, cursor at 0, type 5",
    {},
    function (testmask) {
      $("#testmask").SendKey("-");
      $.caret(testmask, 0);
      $("#testmask").SendKey("5");
    },
    "-$5"
  );

  decimal2615Test(
    "delete all, cursor at 0, type 5",
    {},
    function (testmask) {
      $("#testmask").Type("123");
      $.caret(testmask, 0, testmask.value.length);
      $("#testmask").SendKey(keys.Delete);
      $.caret(testmask, 0);
      $("#testmask").SendKey("5");
    },
    "$5"
  );

  decimal2615Test(
    "digitsOptional:false, cursor at 0, type 5",
    { digitsOptional: false },
    function (testmask) {
      $.caret(testmask, 0);
      $("#testmask").SendKey("5");
    },
    "$5.00"
  );

  decimal2615Test(
    "type 12345, cursor at 0, type 6 - non-regression",
    {},
    function (testmask) {
      $("#testmask").Type("12345");
      $.caret(testmask, 0);
      $("#testmask").SendKey("6");
    },
    "$612345"
  );

  decimal2615Test(
    "cursor at 0, type 56",
    {},
    function (testmask) {
      $.caret(testmask, 0);
      $("#testmask").SendKey("5");
      $("#testmask").SendKey("6");
    },
    "$56"
  );

  decimal2615Test(
    "radixPoint ',' groupSeparator ' ', cursor at 0, type 5",
    { radixPoint: ",", groupSeparator: " " },
    function (testmask) {
      $.caret(testmask, 0);
      $("#testmask").SendKey("5");
    },
    "$5"
  );

  decimal2615Test(
    "cursor at 0, type full-width digit \uFF15",
    {},
    function (testmask) {
      $.caret(testmask, 0);
      $("#testmask").SendKey("\uFF15");
    },
    "$\uFF15"
  );

  // Probe tests for prefix "$ " and cursor inside prefix
  decimal2615Test(
    "prefix '$ ' - cursor at 0, type 5",
    { prefix: "$ " },
    function (testmask) {
      $.caret(testmask, 0);
      $("#testmask").SendKey("5");
    },
    "$ 5"
  );

  decimal2615Test(
    "prefix '$ ' - cursor at 1 (middle of prefix), type 5",
    { prefix: "$ " },
    function (testmask) {
      $.caret(testmask, 1);
      $("#testmask").SendKey("5");
    },
    "$ 5"
  );

  decimal2615Test(
    "type 12345, cursor at 0, type 67",
    {},
    function (testmask) {
      $("#testmask").Type("12345");
      $.caret(testmask, 0);
      $("#testmask").SendKey("6");
      $("#testmask").SendKey("7");
    },
    "$6712345"
  );

  decimal2615Test(
    "prefix '$ ' - type 12345, cursor at 0, type 67",
    { prefix: "$ " },
    function (testmask) {
      $("#testmask").Type("12345");
      $.caret(testmask, 0);
      $("#testmask").SendKey("6");
      $("#testmask").SendKey("7");
    },
    "$ 6712345"
  );

  // ---- min/max bug reproductions ----

  [
    {
      label:
        "numeric min=-100 max=30 digits=3 SMOO=true - Type '-77777' clamps to min #2846",
      alias: "numeric",
      opts: {
        min: -100,
        max: 30,
        digits: 3,
        setMinMaxOnOverflow: true
      },
      type: "-77777",
      expected: "-100"
    },
    {
      label: "numeric min=120 max=2345 - Type '1111' passes through",
      alias: "numeric",
      opts: { min: 120, max: 2345, digits: 0 },
      type: "1111",
      expected: "1111"
    },
    {
      label: "integer min=250 - Type '1500' passes through #2284",
      alias: "integer",
      opts: { min: 250 },
      type: "1500",
      expected: "1500"
    },
    {
      label:
        "numeric min=-100 max=30 digits=3 - Type '-32' passes through #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 3 },
      type: "-32",
      expected: "-32"
    },
    {
      label:
        "numeric min=-100 max=30 digits=3 - Type '-32.123' passes through #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 3 },
      type: "-32.123",
      expected: "-32.123"
    },
    {
      label:
        "numeric min=-100 max=30 - Type '50' rejects '0' (would exceed max 30) #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0 },
      type: "50",
      expected: "5"
    },
    {
      label: "numeric min=-100 max=30 - Type '-30' at exact max boundary #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0 },
      type: "-30",
      expected: "-30"
    },
    {
      label:
        "numeric max=30 digits=3 no min - Type '-5.5' passes through #2846",
      alias: "numeric",
      opts: { max: 30, digits: 3 },
      type: "-5.5",
      expected: "-5.5"
    },
    {
      label:
        "numeric max=30 digits=3 - Type '30.1' rejects '1' (would exceed max 30)",
      alias: "numeric",
      opts: { max: 30, digits: 3 },
      type: "30.1",
      expected: "30."
    },
    {
      label:
        "numeric min=-100 max=30 digits=3 - Type '99999' rejected (above max) #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 3 },
      type: "99999",
      expected: "9"
    },
    {
      label:
        "decimal allowMinus min=-999 SMOO=true - Type '-1000' clamps to min #951",
      alias: "decimal",
      opts: { min: -999, digits: 0, setMinMaxOnOverflow: true },
      type: "-1000",
      expected: "-999"
    },
    {
      label: "numeric min=-100 max=30 SMOO=true - Type '-777' clamps to min",
      alias: "numeric",
      opts: {
        min: -100,
        max: 30,
        digits: 0,
        setMinMaxOnOverflow: true
      },
      type: "-777",
      expected: "-100"
    },
    {
      label:
        "numeric min=-100 SMOO=false - Type '-777' rejects keystroke below min, symmetric to above max #2846",
      alias: "numeric",
      opts: {
        min: -100,
        max: 30,
        digits: 0,
        setMinMaxOnOverflow: false
      },
      type: "-777",
      expected: "-77"
    },
    {
      label:
        "numeric min=-100 default SMOO - Type '-777' rejects (default SMOO is false) #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0 },
      type: "-777",
      expected: "-77"
    },
    {
      label:
        "numeric min=-10 max=-1 SMOO=false - Type '-50' rejects below min in negative-only range #2846",
      alias: "numeric",
      opts: {
        min: -10,
        max: -1,
        digits: 0,
        setMinMaxOnOverflow: false
      },
      type: "-50",
      expected: "-5"
    },
    {
      label:
        "numeric min=-10 max=-1 SMOO=true - Type '-50' clamps to min in negative-only range #2846",
      alias: "numeric",
      opts: {
        min: -10,
        max: -1,
        digits: 0,
        setMinMaxOnOverflow: true
      },
      type: "-50",
      expected: "-10"
    },
    {
      label:
        "numeric min=0 allowMinus SMOO=false - Type '-5' rejects (negation disallowed) #2846",
      alias: "numeric",
      opts: {
        min: 0,
        max: 100,
        digits: 0,
        setMinMaxOnOverflow: false
      },
      type: "-5",
      expected: "5"
    },
    {
      label: "numeric min=0 allowMinus SMOO=true - Type '-5' clamps to 0 #2846",
      alias: "numeric",
      opts: {
        min: 0,
        max: 100,
        digits: 0,
        setMinMaxOnOverflow: true
      },
      type: "-5",
      expected: "0"
    },
    {
      label: "numeric min=-100 max=30 - Type '-100' at exact min boundary",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0 },
      type: "-100",
      expected: "-100"
    },
    {
      label:
        "numeric min=-100 max=30 digits=3 SMOO=true - Type '-100.5' clamps to min",
      alias: "numeric",
      opts: {
        min: -100,
        max: 30,
        digits: 3,
        setMinMaxOnOverflow: true
      },
      type: "-100.5",
      expected: "-100"
    },
    // #2846 negation-ambiguity guard: a '-' that comes from a literal
    // (suffix, groupSeparator) in the buffer must not be reparsed as unary
    // minus. Otherwise an above-max positive could sneak past as its negation
    // within min ÔÇö so |min| > max below, making the bypass observable (50 vs
    // -50, 100000 vs -100000 both fit their respective mins).
    {
      label:
        "numeric min=-100 max=30 suffix='-' - Type '50' must not bypass max via suffix negation check",
      alias: "numeric",
      opts: { min: -100, max: 30, suffix: "-", digits: 0 },
      type: "50",
      expected: "5-"
    },
    // Sign and groupSeparator are stored separately, so valid thousands up to
    // max=99999 are accepted while 100000 is still rejected (#2846).
    {
      label:
        "numeric min=-200000 max=99999 groupSeparator='-' - Type '100000' must not bypass max via groupSeparator negation check",
      alias: "numeric",
      opts: { min: -200000, max: 99999, groupSeparator: "-", digits: 0 },
      type: "100000",
      expected: "10-000"
    },
    {
      label:
        "numeric prefix='$' groupSeparator='.' radixPoint=',' min=-4000 digits=3 - Type '-3578' formats correctly",
      alias: "numeric",
      opts: {
        prefix: "$",
        groupSeparator: ".",
        radixPoint: ",",
        digits: 3,
        min: -4000,
        max: 4000,
        allowMinus: true
      },
      type: "-3578",
      expected: "-$3.578"
    },
    {
      label:
        "numeric prefix='$' groupSeparator='.' radixPoint=',' min=-4000 digits=3 - Type '-3578,965' (manual radix) formats correctly",
      alias: "numeric",
      opts: {
        prefix: "$",
        groupSeparator: ".",
        radixPoint: ",",
        digits: 3,
        min: -4000,
        max: 4000,
        allowMinus: true
      },
      type: "-3578,965",
      expected: "-$3.578,965"
    },
    {
      label:
        "numeric min=0 SMOO=false - Type '-5' rejects '-' upfront, no orphan '-0'",
      alias: "numeric",
      opts: { min: 0, max: 100, digits: 0 },
      type: "-5",
      expected: "5"
    },
    {
      label:
        "integer max=0 SMOO=false - toggle '-' off on '-0' normalizes to '0'",
      alias: "integer",
      opts: { max: 0 },
      type: "-0-",
      expected: "0"
    },
    // a sign flip out of range: setMinMaxOnOverflow puts the boundary it
    // crossed in the field, as an overflowing keystroke does #2846
    {
      label:
        "numeric min=-100 max=30 default - toggle '-' off '-50' is refused #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0 },
      type: "-50-",
      expected: "-50"
    },
    {
      label:
        "numeric min=-100 max=30 SMOO=true - toggle '-' off '-50' sets max #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0, setMinMaxOnOverflow: true },
      type: "-50-",
      expected: "30"
    },
    {
      label:
        "numeric min=-100 max=30 SMOO=true - toggle '-' off '-20' stays in range #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0, setMinMaxOnOverflow: true },
      type: "-20-",
      expected: "20"
    },
    {
      label:
        "numeric min=-30 max=100 SMOO=true - toggle '-' onto '50' sets min #2846",
      alias: "numeric",
      opts: { min: -30, max: 100, digits: 0, setMinMaxOnOverflow: true },
      type: "50-",
      expected: "-30"
    }
  ].forEach(function (tc) {
    qunit.test(tc.label, function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask(tc.alias, tc.opts).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type(tc.type);
        const msg = tc.label + " - got " + testmask.value;
        assert.equal(testmask.value, tc.expected, msg);
        done();
      }, 0);
    });
  });

  // ---- blur entry path (focus ÔåÆ optional Type ÔåÆ blur ÔåÆ assert) ----

  [
    {
      label: "numeric min=120 - value below min is clamped on blur",
      alias: "numeric",
      opts: { min: 120, max: 2345, digits: 0 },
      type: "50",
      expected: "120"
    },
    {
      label: "numeric min=120 - empty field stays empty on blur",
      alias: "numeric",
      opts: { min: 120, max: 2345, digits: 0 },
      type: "",
      expected: ""
    },
    {
      label: "numeric min=-100 max=30 - negative value clamped on blur #2846",
      alias: "numeric",
      opts: { min: -100, max: 30, digits: 0 },
      type: "-50",
      expected: "-50"
    },
    // https://github.com/RobinHerbots/Inputmask/issues/2863
    {
      label: "numeric min=1 - focus then blur empty field stays empty #2863",
      alias: "numeric",
      opts: { min: 1, digits: 0 },
      type: "",
      expected: ""
    },
    {
      label: "integer min=0 max=10 - empty field stays empty on blur",
      alias: "integer",
      opts: { min: 0, max: 10, rightAlign: false, clearIncomplete: true },
      type: "",
      expected: ""
    }
  ].forEach(function (tc) {
    qunit.test(tc.label, function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask(tc.alias, tc.opts).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        if (tc.type) $("#testmask").Type(tc.type);
        testmask.blur();
        setTimeout(function () {
          assert.equal(
            testmask.value,
            tc.expected,
            tc.label + " - got " + testmask.value
          );
          done();
        }, 0);
      }, 0);
    });
  });

  // https://github.com/RobinHerbots/Inputmask/issues/1763
  qunit.test(
    "integer min=1 max=255 - clear via val('') should stay empty #1763",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("integer", {
        min: 1,
        max: 255
      }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("100");
        testmask.blur();
        setTimeout(function () {
          assert.equal(testmask.value, "100", "Value should be 100");
          $("#testmask").val("");
          assert.equal(
            testmask.value,
            "",
            "After val('') field should be empty - got " + testmask.value
          );
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "integer min=1 max=255 - val('') then blur stays empty #1763",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("integer", {
        min: 1,
        max: 255
      }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("100");
        testmask.blur();
        setTimeout(function () {
          $("#testmask").val("");
          testmask.focus();
          testmask.blur();
          setTimeout(function () {
            assert.equal(
              testmask.value,
              "",
              "After val('') + blur field should stay empty - got " +
                testmask.value
            );
            done();
          }, 0);
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric min=-10 max=-1 - val('') stays empty not clamped to max #1763",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        min: -10,
        max: -1,
        digits: 0
      }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("-5");
        testmask.blur();
        setTimeout(function () {
          assert.equal(testmask.value, "-5", "Value should be -5");
          $("#testmask").val("");
          assert.equal(
            testmask.value,
            "",
            "After val('') field should be empty - got " + testmask.value
          );
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric min=-100 max=30 - val('50') clamped to max",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        min: -100,
        max: 30,
        digits: 0
      }).mask(testmask);
      $("#testmask").val("50");
      setTimeout(function () {
        assert.equal(
          testmask.value,
          "30",
          "val('50') should clamp to max 30 - got " + testmask.value
        );
        done();
      }, 0);
    }
  );

  qunit.test(
    "numeric min=-100 max=30 - toggle negation from -50 rejected (|50| > max)",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        min: -100,
        max: 30,
        digits: 0
      }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("-50");
        assert.equal(testmask.value, "-50", "Should have -50");
        // Toggle negation off - blocked because 50 > max 30
        $("#testmask").Type("-");
        setTimeout(function () {
          assert.equal(
            testmask.value,
            "-50",
            "Negation removal blocked because |50| > max 30 - got " +
              testmask.value
          );
          done();
        }, 0);
      }, 0);
    }
  );

  // ---- reproductions from GitHub issues ----

  // https://github.com/RobinHerbots/Inputmask/issues/2485
  // Currency-prefixed decimal (groupSeparator ".", radixPoint ",") with a
  // negative min: typing the fractional part (with a manual separator) must
  // not raise a RangeError. NOTE: the issue's auto-grouping part (raw digits
  // without a manual separator) is still broken on 5.x and uncovered here.
  qunit.test(
    "numeric prefix='$' groupSeparator='.' radixPoint=',' min=-4000 digits=3 - Type '-3578,965' no RangeError #2485",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        prefix: "$",
        groupSeparator: ".",
        radixPoint: ",",
        digits: 3,
        min: -4000,
        max: 4000,
        allowMinus: true
      }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        assert.ok(
          (function () {
            try {
              $("#testmask").Type("-3578,965");
              return true;
            } catch (e) {
              return false;
            }
          })(),
          "No RangeError while typing -3578,965"
        );
        assert.equal(testmask.value, "-$3.578,965", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  // https://github.com/RobinHerbots/Inputmask/issues/2829
  qunit.test(
    "numeric min=1 - programmatic input.value='' stays empty #2829",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { min: 1 }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("5");
        testmask.blur();
        setTimeout(function () {
          assert.equal(testmask.value, "5", "Value should be 5");
          $("#testmask").val("");
          assert.equal(
            testmask.value,
            "",
            "Programmatic val('') should clear - got " + testmask.value
          );
          done();
        }, 0);
      }, 0);
    }
  );

  // https://github.com/RobinHerbots/Inputmask/issues/2863
  qunit.test(
    "numeric min=1 - whitespace-only value stays empty on blur #2863",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { min: 1, digits: 0 }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").val(" ");
        testmask.blur();
        setTimeout(function () {
          assert.equal(
            testmask.value,
            "",
            "Whitespace-only field should stay empty on blur - got " +
              testmask.value
          );
          done();
        }, 0);
      }, 0);
    }
  );

  // ---- setvalue min/max clamping (#2846) ----
  // The 5.x strict setvalue path skips onBeforeMask, so clamping lives in the
  // numeric onBeforeWrite hook (its "input"/"checkval"/"blur" cases): checkval
  // writes accept every char and the final whole-value write clamps to the
  // min/max boundary.

  [
    // ---- above-max clamping with SMOO=false ----
    {
      label:
        "integer min=-999 max=999 SMOO=false - setvalue('10000') clamps to max #2846",
      alias: "integer",
      opts: { min: -999, max: 999, setMinMaxOnOverflow: false },
      value: "10000",
      expected: "999"
    },
    {
      label:
        "integer min=0 max=50 SMOO=false - setvalue('99') clamps to max #2846",
      alias: "integer",
      opts: { min: 0, max: 50, setMinMaxOnOverflow: false },
      value: "99",
      expected: "50"
    },
    {
      label:
        "integer min=0 max=500 SMOO=false - setvalue('123456') clamps to max #2846",
      alias: "integer",
      opts: { min: 0, max: 500, setMinMaxOnOverflow: false },
      value: "123456",
      expected: "500"
    },
    {
      label:
        "numeric max=30.5 digits=1 SMOO=false - setvalue('99.9') clamps to max #2846",
      alias: "numeric",
      opts: { max: 30.5, digits: 1, setMinMaxOnOverflow: false },
      value: "99.9",
      expected: "30.5"
    },

    // Bignum precision (#2715, #2775 duplicate): values beyond
    // Number.MAX_SAFE_INTEGER must round-trip through setvalue intact,
    // not collapse through parseFloat.
    {
      label:
        "numeric digits=2 - setvalue preserves bignum precision (no #2715 regression)",
      alias: "numeric",
      opts: { digits: 2, groupSeparator: ",", radixPoint: "." },
      value: "99,999,999,999,999,999,999,999.00",
      expected: "99,999,999,999,999,999,999,999.00"
    },

    // ---- below-min clamping ----
    // Negative-below-min and positive-below-min hit different branches in
    // postValidation, so each is covered.
    {
      label:
        "integer min=-999 max=999 SMOO=false - setvalue('-10000') clamps to min #2846",
      alias: "integer",
      opts: { min: -999, max: 999, setMinMaxOnOverflow: false },
      value: "-10000",
      expected: "-999"
    },
    // Positive-below-min: postValidation's min branch only refreshes for
    // negative values, so positive-below-min relies on the whole-value
    // onBeforeWrite clamp on the setvalue path.
    {
      label:
        "integer min=10 max=999 SMOO=false - setvalue('5') clamps to min #2846",
      alias: "integer",
      opts: { min: 10, max: 999, setMinMaxOnOverflow: false },
      value: "5",
      expected: "10"
    },
    {
      label: "numeric digits=0 min=100 - setvalue('50') clamps to min #2846",
      alias: "numeric",
      opts: { digits: 0, min: 100 },
      value: "50",
      expected: "100"
    },

    // The whole-value onBeforeWrite clamp absorbs most overflows; SMOO=true
    // exercises the postValidation SMO branch for interactive typing.
    {
      label: "integer max=999 SMOO=true - setvalue('5000') clamps to max",
      alias: "integer",
      opts: { min: 0, max: 999, setMinMaxOnOverflow: true },
      value: "5000",
      expected: "999"
    },

    // ---- formatted input (prefix + groupSeparator + radix) ----
    // The numeric parser strips prefix/suffix/groupSeparator before the
    // min/max comparison, so formatted programmatic values clamp correctly
    // instead of NaN-passing through.
    {
      label:
        "numeric prefix='$' groupSeparator=',' max=1000 SMOO=false - setvalue clamps to max #2846",
      alias: "numeric",
      opts: {
        prefix: "$",
        groupSeparator: ",",
        radixPoint: ".",
        digits: 2,
        min: 0,
        max: 1000,
        setMinMaxOnOverflow: false
      },
      value: "12345",
      expected: "$1,000"
    },
    {
      label:
        "numeric prefix='$' groupSeparator=',' max=1000 SMOO=false - setvalue('$5,000.00') clamps to max #2846",
      alias: "numeric",
      opts: {
        prefix: "$",
        groupSeparator: ",",
        radixPoint: ".",
        digits: 2,
        min: 0,
        // The setvalue path now runs onBeforeMask, which string-clamps the
        // whole value to the +/-boundary and alignDigits keeps the explicit
        // radix ("$1,000.00", not "$1,000"). integers-only output is covered
        // by the "12345" row above.
        max: 1000,
        setMinMaxOnOverflow: false
      },
      value: "$5,000.00",
      expected: "$1,000.00"
    },
    // With digitsOptional: false the mask is not alternative, so the setvalue
    // clamp boundary keeps the mandatory fractional digits: ""$1,000.00""
    // instead of ""$1,000"".
    {
      label:
        "numeric prefix='$' groupSeparator=',' max=1000 digitsOptional=false SMOO=false - setvalue('$5,000.00') clamps to max #2846",
      alias: "numeric",
      opts: {
        prefix: "$",
        groupSeparator: ",",
        radixPoint: ".",
        digits: 2,
        digitsOptional: false,
        min: 0,
        max: 1000,
        setMinMaxOnOverflow: false
      },
      value: "$5,000.00",
      expected: "$1,000.00"
    },
    // Symmetric counterpart of the "$5,000.00" above-max test: formatted
    // below-min input must also clamp (not coerce to NaN and pass through).
    {
      label:
        "numeric groupSeparator=',' min=10000 - setvalue('1,234') clamps to min #2846",
      alias: "numeric",
      opts: {
        groupSeparator: ",",
        radixPoint: ".",
        digits: 2,
        min: 10000,
        max: 99999
      },
      value: "1,234",
      expected: "10,000"
    },

    // Setvalue must not throw when onBeforeMask is null (frameworks
    // sometimes nullify alias hooks).
    {
      label: "numeric onBeforeMask=null - setvalue does not throw #2846",
      alias: "numeric",
      opts: { digits: 0, max: 50, onBeforeMask: null },
      value: "10",
      expected: "10"
    },

    // European locale: a formatted "1.234,56" string (radixPoint=",",
    // groupSeparator=".") must pass through in-range. The setvalue path runs
    // onBeforeMask, whose integerPart/decimalPart normalization tolerates the
    // groupSeparator; the min/max clamp keeps the in-range value untouched.
    {
      label:
        "numeric radixPoint=',' groupSeparator='.' - setValue('1234,56') preserves in-range value #2846",
      alias: "numeric",
      opts: {
        radixPoint: ",",
        groupSeparator: ".",
        digits: 2,
        min: 0,
        max: 2000
      },
      value: "1234,56",
      expected: "1.234,56"
    },

    // ---- baseline pass-through cases ----
    // In-range setvalue must pass through unchanged.
    {
      label:
        "numeric min=0 max=100 - setvalue('50') passes through in-range #2846",
      alias: "numeric",
      opts: { digits: 0, min: 0, max: 100 },
      value: "50",
      expected: "50"
    },
    // Empty input must not trigger the min clamp ÔÇö parseNumeric returns ""
    // and the clamp block is guarded by `initialValue !== ""`.
    {
      label: "numeric min=10 - setvalue('') leaves field empty #2846",
      alias: "numeric",
      opts: { digits: 0, min: 10, max: 999 },
      value: "",
      expected: ""
    },
    // Number arg below min: covers typeof==="number" normalization plus
    // the clamp branch in one path.
    {
      label: "numeric min=100 - setvalue(50) as number clamps to min #2846",
      alias: "numeric",
      opts: { digits: 0, min: 100, max: 999 },
      value: 50,
      expected: "100"
    },

    // After clamping a negative input up to a non-negative min, the
    // original "-" must not be re-prepended onto the boundary.
    {
      label:
        "integer min=10 max=100 - setvalue('-5') clamps to '10' (no stray '-' re-prepended)",
      alias: "integer",
      opts: { min: 10, max: 100 },
      value: "-5",
      expected: "10"
    }
  ].forEach(function (tc) {
    qunit.test(tc.label, function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask(tc.alias, tc.opts).mask(testmask);
      testmask.inputmask.setValue(tc.value);
      assert.equal(
        testmask.value,
        tc.expected,
        tc.label + " - got " + testmask.value
      );
    });
  });

  qunit.test(
    "native change/input events fire when backspacing fractional part - #2793",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      let keydownFired = 0,
        changeFired = 0,
        inputFired = 0;

      // Use digitsOptional: false to ensure value stays "0.00" when fractional part deleted
      Inputmask("numeric", {
        digits: 2,
        digitsOptional: false,
        radixPoint: ".",
        onKeyDown: function (e) {
          keydownFired++;
        }
      }).mask(testmask);

      // Track native events
      $(testmask).on("change", function () {
        changeFired++;
      });
      $(testmask).on("input", function () {
        inputFired++;
      });

      testmask.focus();
      // Type ".45" - only fractional part
      $(testmask).Type(".45");
      assert.equal(testmask.value, "0.45", "After typing .45");

      // Backspace twice to delete "45"
      $(testmask).SendKey("Backspace");
      $(testmask).SendKey("Backspace");

      setTimeout(function () {
        assert.equal(
          testmask.value,
          "0.00",
          "After backspacing twice with digitsOptional: false"
        );
        assert.ok(
          keydownFired >= 2,
          "onKeyDown should fire for each backspace, got " + keydownFired
        );
        assert.ok(
          changeFired >= 2,
          "native change event should fire for each backspace, got " +
            changeFired
        );
        assert.ok(
          inputFired >= 2,
          "native input event should fire for each backspace, got " + inputFired
        );
        done();
      }, 0);
    }
  );

  // Backspacing the last decimal digit left the empty mask plus the radix,
  // which the negation-delete check mistook for a lone sign and cleared the
  // whole field.
  [
    { typed: "0.5", expected: "0." },
    { typed: "1.5", expected: "1." }
  ].forEach(function (tc) {
    qunit.test(
      "numeric - type " + tc.typed + " then Backspace keeps the value",
      function (assert) {
        const done = assert.async(),
          $fixture = $("#qunit-fixture");
        $fixture.append('<input type="text" id="testmask" />');
        const testmask = document.getElementById("testmask");
        Inputmask({ alias: "decimal" }).mask(testmask);

        testmask.focus();
        $("#testmask").trigger("click");
        setTimeout(function () {
          $("#testmask").Type(tc.typed);
          $.caret(testmask, tc.typed.length);
          $("#testmask").SendKey(keys.Backspace);
          setTimeout(function () {
            assert.equal(
              testmask.value,
              tc.expected,
              "Result " + testmask.value
            );
            done();
          }, 0);
        }, 0);
      }
    );
  });

  qunit.test(
    "numeric - type -5 then Backspace clears the orphan sign",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal" }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-5");
        $.caret(testmask, 2);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  // a value that is negative but holds no entered digit is cleared, while a
  // negative value that still has one is left alone
  qunit.test(
    "numeric - type -0.5 then Backspace keeps the value",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal" }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-0.5");
        $.caret(testmask, 4);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "-0.", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric - Backspace inside a negative value keeps the value",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal" }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-5460");
        $.caret(testmask, 3);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "-560", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + mandatory digits - Backspace on the last digit clears -0.00",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-0.05" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal", numericInput: true, digits: 2 }).mask(
        testmask
      );

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $.caret(testmask, testmask.value.length);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + digit in the suffix - initial value keeps the suffix digit out of the number",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-5 m2" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal", suffix: " m2" }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        assert.equal(testmask.value, "-5 m2", "masked " + testmask.value);
        $.caret(testmask, 2);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric - Backspace on -0.005 keeps the entered decimal zeros",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal" }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-.005");
        assert.equal(testmask.value, "-0.005", "typed " + testmask.value);
        $.caret(testmask, 6);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "-0.00", "C1 " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + a period in the suffix - Backspace on the last digit clears",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-0.05" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        numericInput: true,
        digits: 2,
        suffix: " USD."
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $.caret(testmask, 5);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "C2a " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + a period in the prefix - Backspace keeps the entered zeros",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        digits: 0,
        prefix: "v.",
        stripLeadingZeroes: false
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-005");
        assert.equal(testmask.value, "-v.005", "typed " + testmask.value);
        $.caret(testmask, 6);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "-v.00", "C2b " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + digit in the suffix - Backspace next to it clears",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-5 m2" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal", suffix: " m2" }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        assert.equal(testmask.value, "-5 m2", "masked " + testmask.value);
        $.caret(testmask, 2);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "C3 " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + a hyphen in the suffix - Backspace keeps the value",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="0.05" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        numericInput: true,
        digits: 2,
        suffix: " pre-tax"
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $.caret(testmask, 4);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "0.00 pre-tax", "D1 " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + parenthetical negation - Backspace on the last digit clears",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-0.05" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        numericInput: true,
        digits: 2,
        negationSymbol: { front: "(", back: ")" }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        assert.equal(testmask.value, "(0.05)", "masked " + testmask.value);
        $.caret(testmask, 5);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "D2 " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  // the sign can sit at the back only, and then it is the one that has to be
  // recognised as the orphan
  qunit.test(
    "numeric + trailing-only negation - Backspace clears the orphan sign",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        negationSymbol: { front: "", back: "−" }
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("5-");
        $.caret(testmask, 1);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  // a negative value keeps its digits: the cleanup is for a lone sign, and the
  // caret landing on the sign in the reversed buffer is not that
  qunit.test(
    "numeric - type -55 then Backspace keeps the remaining digit",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal" }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-55");
        $.caret(testmask, 3);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "-5", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric - deleting the sign of -50 keeps the digits",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal" }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-50");
        $.caret(testmask, 1);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "50", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + a two character negation symbol - Backspace on the digit clears",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        negationSymbol: { front: "--", back: "" }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-5");
        const before = testmask.value;
        $.caret(testmask, 3);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(before, "--5", "typed " + before);
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + jitMasking and a prefix - Backspace on the digit clears",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({ alias: "decimal", jitMasking: true, prefix: "$ " }).mask(
        testmask
      );
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-5");
        const before = testmask.value;
        $.caret(testmask, 4);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(before, "-$ 5", "typed " + before);
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + paired negation - deleting one half clears",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        negationSymbol: { front: "(", back: ")" }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-50");
        const before = testmask.value;
        $.caret(testmask, 0);
        $("#testmask").SendKey(keys.Delete);
        setTimeout(function () {
          assert.equal(before, "(50)", "typed " + before);
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + trailing-only negation - Backspace keeps the remaining digit",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        negationSymbol: { front: "", back: "−" }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("55-");
        assert.equal(testmask.value, "55−", "typed " + testmask.value);
        $.caret(testmask, 2);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "5−", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + paired negation and a hyphen in the suffix - Backspace keeps the value",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        negationSymbol: { front: "(", back: ")" },
        suffix: " pre-tax"
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("55");
        $.caret(testmask, 2);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "5 pre-tax", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  qunit.test(
    "numeric + jitMasking, a prefix and a digit in the suffix - Backspace clears the orphan sign",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        jitMasking: true,
        prefix: "$ ",
        suffix: " m2"
      }).mask(testmask);
      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("-5");
        $.caret(testmask, 4);
        $("#testmask").SendKey(keys.Backspace);
        setTimeout(function () {
          assert.equal(testmask.value, "", "Result " + testmask.value);
          done();
        }, 0);
      }, 0);
    }
  );

  // Deleting a digit re-ran the alternation in generalise mode, which
  // replays the surviving input into a fresh maskset. A static in the way
  // made the replay lose track of where it had put the previous character,
  // so the next one was inserted before it and crossed the radix point.
  [
    { label: "suffix", opts: {}, typed: "1.5", caret: 3, expected: "1.%" },
    {
      label: "jitMasking",
      opts: { jitMasking: true },
      typed: "0.5",
      caret: 3,
      expected: "0.%"
    },
    {
      label: "jitMasking, two fraction digits",
      opts: { jitMasking: true },
      typed: "12.55",
      caret: 5,
      expected: "12.5%"
    },
    {
      // digitsOptional false drops the alternation, jitMasking brings it back,
      // and the replay then takes its own branch for the first input
      label: "mandatory digits with jitMasking",
      opts: { digits: 2, digitsOptional: false, jitMasking: true },
      typed: "12.55",
      caret: 5,
      expected: "12.5%"
    },
    {
      label: "prefix, no suffix",
      opts: { prefix: "$ ", suffix: "" },
      typed: "1.5",
      caret: 5,
      expected: "$ 1."
    },
    {
      label: "groupSeparator",
      opts: { groupSeparator: "," },
      typed: "1234.5",
      caret: 7,
      expected: "1,234.%"
    },
    { label: "negative", opts: {}, typed: "-1.5", caret: 4, expected: "-1.%" }
  ].forEach(function (tc) {
    qunit.test(
      "numeric - Backspace keeps the digits on their side of the radix (" +
        tc.label +
        ")",
      function (assert) {
        const done = assert.async(),
          $fixture = $("#qunit-fixture");
        $fixture.append('<input type="text" id="testmask" />');
        const testmask = document.getElementById("testmask");
        Inputmask(
          Object.assign({ alias: "decimal", suffix: "%" }, tc.opts)
        ).mask(testmask);

        testmask.focus();
        $("#testmask").trigger("click");
        setTimeout(function () {
          $("#testmask").Type(tc.typed);
          $.caret(testmask, tc.caret);
          $("#testmask").SendKey(keys.Backspace);
          setTimeout(function () {
            assert.equal(
              testmask.value,
              tc.expected,
              "Result " + testmask.value
            );
            done();
          }, 0);
        }, 0);
      }
    );
  });

  ["", "$ "].forEach(function (prefix) {
    qunit.test(
      "currency - Backspace after a decimal separator typed in an empty field goes back to the whole digits (prefix '" +
        prefix +
        "')",
      function (assert) {
        const done = assert.async(),
          $fixture = $("#qunit-fixture");
        $fixture.append('<input type="text" id="testmask" />');
        const testmask = document.getElementById("testmask");
        Inputmask({ alias: "currency", prefix }).mask(testmask);

        testmask.focus();
        setTimeout(function () {
          $("#testmask").Type(".");
          $("#testmask").SendKey(keys.Backspace);
          $("#testmask").Type("5");
          assert.equal(testmask.value, prefix + "5.00");
          done();
        }, 0);
      }
    );
  });

  qunit.test(
    "currency - a decimal separator typed inside the whole digits goes to the fixed decimals",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("currency").mask(testmask);

      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type("12");
        $.caret(testmask, 1);
        $("#testmask").Type(".5");
        assert.equal(testmask.value, "12.50");
        done();
      }, 0);
    }
  );

  // Taking the sign off a negative value is that value crossing max, and
  // setMinMaxOnOverflow sets the boundary there and then, as it does for an
  // overflowing keystroke, instead of leaving the value to be clamped on blur.
  // Only the pure flip counts - the sign and nothing else - so deleting a
  // digit stays ordinary editing. #2846
  [
    {
      label: "Backspace on the sign",
      typed: "-50",
      key: "Backspace",
      caret: 1,
      expected: "30"
    },
    {
      label: "Delete on the sign",
      typed: "-50",
      key: "Delete",
      caret: 0,
      expected: "30"
    },
    {
      label: "Backspace, caret after the prefix",
      typed: "-50",
      key: "Backspace",
      caret: 3,
      opts: { prefix: "$ " },
      expected: "$ 30"
    },
    {
      label: "in range, no boundary",
      typed: "-20",
      key: "Backspace",
      caret: 1,
      expected: "20"
    },
    {
      label: "a digit, not the sign",
      typed: "-50",
      key: "Backspace",
      caret: 3,
      expected: "-5"
    }
  ].forEach(function (tc) {
    qunit.test(
      "numeric min=-100 max=30 SMOO=true - removing the sign sets max (" +
        tc.label +
        ")",
      function (assert) {
        const done = assert.async(),
          $fixture = $("#qunit-fixture");
        $fixture.append('<input type="text" id="testmask" />');
        const testmask = document.getElementById("testmask");
        Inputmask(
          "numeric",
          Object.assign(
            {
              min: -100,
              max: 30,
              digits: 0,
              setMinMaxOnOverflow: true
            },
            tc.opts
          )
        ).mask(testmask);

        testmask.focus();
        setTimeout(function () {
          $("#testmask").Type(tc.typed);
          $.caret(testmask, tc.caret);
          $("#testmask").SendKey(keys[tc.key]);
          setTimeout(function () {
            assert.equal(
              testmask.value,
              tc.expected,
              "Result " + testmask.value
            );
            done();
          }, 0);
        }, 0);
      }
    );
  });

  // Ported from the tests of #2904. Their expectations encoded the refusal
  // that PR proposed; here the deletion goes through with the option off and
  // clamps on blur, and the option puts the crossed boundary in the field at
  // once, as it does for an overflowing keystroke. So each case carries the
  // value shown straight after the deletion (afterAct) and the value the field
  // ends up at (expected) - those differ with the option off, and the helper
  // asserts both.
  function signDeletionTest(name, opts, tc) {
    qunit.test(name, function (assert) {
      const done = assert.async();
      $("#qunit-fixture").append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", opts).mask(testmask);

      testmask.focus();
      setTimeout(function () {
        $("#testmask").Type(tc.typed);
        if (tc.shown !== undefined) {
          assert.equal(
            testmask.value,
            tc.shown,
            "starting value " + testmask.value
          );
        }
        const seen = tc.act(testmask);
        setTimeout(function () {
          const immediate =
            tc.afterAct === undefined ? tc.expected : tc.afterAct;
          if (Array.isArray(immediate)) {
            assert.deepEqual(seen, immediate, "Result " + seen.join(" > "));
          } else {
            assert.equal(testmask.value, immediate, "Result " + testmask.value);
          }
          if (tc.caretWithin) {
            // a deletion collapses the selection onto it
            const pos = $.caret(testmask);
            assert.ok(
              pos.begin === pos.end &&
                pos.begin >= tc.caretWithin[0] &&
                pos.begin <= tc.caretWithin[1],
              "Caret " + pos.begin + "-" + pos.end
            );
          }
          if (!tc.blur) {
            done();
            return;
          }
          $("#testmask").trigger("blur");
          setTimeout(function () {
            assert.equal(
              testmask.value,
              tc.expected,
              "after blur " + testmask.value
            );
            done();
          }, 0);
        }, 0);
      }, 0);
    });
  }

  function press(key, begin, end) {
    return function (el) {
      $.caret(el, begin, end === undefined ? begin : end);
      $(el).SendKey(keys[key]);
    };
  }

  function typeOver(chars, begin, end) {
    return function (el) {
      $.caret(el, begin, end);
      $(el).Type(chars);
    };
  }

  // headless Chrome refuses clipboard writes; cutEvent only needs its
  // writeText call to resolve
  function cut(begin, end) {
    return function (el) {
      const clipboard = Object.getOwnPropertyDescriptor(
        window.navigator,
        "clipboard"
      );
      Object.defineProperty(window.navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: function () {
            return Promise.resolve();
          }
        }
      });
      $.caret(el, begin, end);
      try {
        $(el).trigger("cut");
      } finally {
        if (clipboard) {
          Object.defineProperty(window.navigator, "clipboard", clipboard);
        } else {
          delete window.navigator.clipboard;
        }
      }
    };
  }

  // a sign flip out of range, in both modes. Off, the digits the user left
  // stay and blur clamps them to the boundary; on, the boundary is what the
  // field shows straight away.
  function signFlipCases(label, baseOpts, cases) {
    cases.forEach(function (tc) {
      const opts = Object.assign({}, baseOpts, tc.opts);
      signDeletionTest(
        "numeric - removing the sign past max, option off (" + label + ")",
        Object.assign({ setMinMaxOnOverflow: false }, opts),
        Object.assign({ blur: true }, tc, {
          afterAct: tc.unsigned,
          expected: tc.boundary
        })
      );
      signDeletionTest(
        "numeric - removing the sign past max, option on (" + label + ")",
        Object.assign({ setMinMaxOnOverflow: true }, opts),
        Object.assign({}, tc, {
          afterAct: tc.boundary,
          expected: tc.boundary
        })
      );
    });
  }

  const signMax30 = { min: -100, max: 30, digits: 0 };

  signFlipCases("max 30", signMax30, [
    {
      label: "Backspace",
      typed: "-50",
      act: press("Backspace", 1),
      unsigned: "50",
      boundary: "30"
    },
    {
      label: "Delete",
      typed: "-50",
      act: press("Delete", 0),
      unsigned: "50",
      boundary: "30"
    },
    {
      label: "cut the sign",
      typed: "-50",
      act: cut(0, 1),
      unsigned: "50",
      boundary: "30"
    },
    {
      label: "Ctrl+Backspace on the sign",
      typed: "-50",
      act: function (el) {
        $.caret(el, 1);
        $(el).SendKey(keys.Backspace, keys.Control);
      },
      unsigned: "50",
      boundary: "30"
    },
    {
      label: "a selected sign, Backspace",
      typed: "-50",
      act: press("Backspace", 0, 1),
      unsigned: "50",
      boundary: "30"
    },
    {
      label: "a selected sign, Delete",
      typed: "-50",
      act: press("Delete", 0, 1),
      unsigned: "50",
      boundary: "30"
    },
    {
      label: "prefix",
      typed: "-50",
      act: press("Backspace", 1),
      opts: { prefix: "$ " },
      unsigned: "$ 50",
      boundary: "$ 30"
    },
    {
      // Backspace skips the static prefix and reaches the sign from here
      label: "prefix, caret after it",
      typed: "-50",
      act: press("Backspace", 3),
      opts: { prefix: "$ " },
      unsigned: "$ 50",
      boundary: "$ 30"
    },
    {
      label: "prefix, sign and prefix selected, Backspace",
      typed: "-50",
      act: press("Backspace", 0, 3),
      opts: { prefix: "$ " },
      unsigned: "$ 50",
      boundary: "$ 30"
    },
    {
      label: "prefix, sign and prefix selected, Delete",
      typed: "-50",
      act: press("Delete", 0, 3),
      opts: { prefix: "$ " },
      unsigned: "$ 50",
      boundary: "$ 30"
    }
  ]);

  // in range the sign simply goes, no boundary either way
  signDeletionTest(
    "numeric - removing the sign within range - Backspace",
    Object.assign({ setMinMaxOnOverflow: false }, signMax30),
    { typed: "-20", act: press("Backspace", 1), expected: "20", blur: true }
  );
  signDeletionTest(
    "numeric - removing the sign within range, option on - Backspace",
    Object.assign({ setMinMaxOnOverflow: true }, signMax30),
    { typed: "-20", act: press("Backspace", 1), expected: "20", blur: true }
  );

  // no max, nothing to cross
  signDeletionTest(
    "numeric - no max - removing the sign of -50",
    { min: -100, max: null, digits: 0, setMinMaxOnOverflow: false },
    { typed: "-50", act: press("Backspace", 1), expected: "50", blur: true }
  );

  // a typed "-" is a sign flip too, and the option reaches it the same way it
  // reaches a deletion: off, the flip out of range is refused and the value
  // stands; on, the boundary it crossed goes in the field. Both directions -
  // to positive past max, to negative past min. #2904 expected the flip to be
  // refused in either mode, which is the refusal this supersedes.
  [
    {
      label: "-50 to 50, max 30",
      typed: "-50",
      opts: { min: -100, max: 30 },
      boundary: "30"
    },
    {
      label: "50 to -50, min -30",
      typed: "50",
      opts: { min: -30, max: 100 },
      boundary: "-30"
    }
  ].forEach(function (tc) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric - typing - out of range (" +
          tc.label +
          ", setMinMaxOnOverflow " +
          setMinMax +
          ")",
        Object.assign({ digits: 0, setMinMaxOnOverflow: setMinMax }, tc.opts),
        {
          typed: tc.typed,
          act: typeOver("-", 0, 0),
          afterAct: setMinMax ? tc.boundary : tc.typed,
          expected: setMinMax ? tc.boundary : tc.typed,
          blur: true
        }
      );
    });
  });

  // deleting a digit is ordinary editing, and so is taking the sign together
  // with a digit - neither is a flip, so the option does not come into it
  [
    {
      label: "a digit, not the sign",
      act: press("Backspace", 3, 3),
      expected: "-5"
    },
    {
      label: "the sign and a digit",
      act: press("Delete", 0, 2),
      expected: "0"
    },
    {
      // half a paired sign still clears the value, max or not
      label: "parenthetical negation",
      act: press("Backspace", 1, 1),
      expected: "",
      opts: { negationSymbol: { front: "(", back: ")" } }
    }
  ].forEach(function (tc) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric max=30 - deleting part of -50, option " +
          setMinMax +
          " (" +
          tc.label +
          ")",
        Object.assign({ setMinMaxOnOverflow: setMinMax }, signMax30, tc.opts),
        Object.assign({ typed: "-50" }, tc)
      );
    });
  });

  // a lone sign holds no number to push past max - it can still be cleared
  signDeletionTest(
    "numeric max=-1 - Backspace on a lone sign clears it",
    { min: -100, max: -1, digits: 0, setMinMaxOnOverflow: false },
    { typed: "-", act: press("Backspace", 0, 1), expected: "" }
  );

  // replacing a selection by typing is keyboard validation already: off, a
  // digit past max is refused; on, it puts the boundary in, as any overflowing
  // keystroke does. A digit within max goes through either way.
  [
    {
      label: "the sign and a digit with a digit past max",
      act: typeOver("9", 0, 2),
      expected: "-50",
      boundary: "30"
    },
    {
      label: "the sign and a digit with a digit within max",
      act: typeOver("2", 0, 2),
      expected: "20"
    },
    { label: "a digit, sign kept", act: typeOver("9", 1, 2), expected: "-90" }
  ].forEach(function (tc) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric max=30 - replacing a selection by typing, option " +
          setMinMax +
          " (" +
          tc.label +
          ")",
        Object.assign({ setMinMaxOnOverflow: setMinMax }, signMax30),
        Object.assign(
          { typed: "-50" },
          tc,
          tc.boundary ? { afterAct: setMinMax ? tc.boundary : tc.expected } : {}
        )
      );
    });
  });

  // with a negative max clearing the whole value leaves no number at all -
  // that is not a value above max, so it goes through
  ["Backspace", "Delete", "cut"].forEach(function (how) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric max=-1 - clearing -50 with " +
          how +
          ", option " +
          setMinMax +
          " empties the field",
        { min: -100, max: -1, digits: 0, setMinMaxOnOverflow: setMinMax },
        {
          typed: "-50",
          act: how === "cut" ? cut(0, 3) : press(how, 0, 3),
          expected: ""
        }
      );
    });
  });

  // the value the user is left with keeps its exact digits - nothing is
  // rounded past 2^53, written in exponent notation, or stripped of its
  // separators. The boundary lands on max, so the digits only survive the
  // deletion itself, not the clamp.
  [
    {
      label: "beyond 2^53",
      typed: "-9007199254740993",
      opts: {},
      unsigned: "9007199254740993",
      boundary: "30"
    },
    {
      label: "a tiny fraction",
      typed: "-0.0000001",
      opts: { max: 0, digits: 7 },
      unsigned: "0.0000001",
      boundary: "0"
    },
    {
      label: "group separators",
      typed: "-1234",
      opts: { max: 1000, groupSeparator: "," },
      shown: "-1,234",
      unsigned: "1,234",
      boundary: "1,000"
    }
  ].forEach(function (tc) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric - deleting the sign keeps the exact number, option " +
          setMinMax +
          " (" +
          tc.label +
          ")",
        Object.assign(
          { min: null, max: 30, digits: 0, setMinMaxOnOverflow: setMinMax },
          tc.opts
        ),
        {
          typed: tc.typed,
          shown: tc.shown,
          act: press("Delete", 0),
          afterAct: setMinMax ? tc.boundary : tc.unsigned,
          expected: setMinMax ? tc.boundary : tc.unsigned
        }
      );
    });
  });

  // an affix with a digit and a two character symbol are carried over as they
  // were rather than retyped, and the value is not parsed out of the shown
  // text: an unmaskAsNumber option, or a prefix that is also the radix, make
  // no difference to what the deletion leaves behind
  [
    {
      label: "prefix with a digit",
      opts: { prefix: "v2 " },
      unsigned: "v2 50",
      boundary: "v2 30"
    },
    {
      label: "suffix with a digit",
      opts: { suffix: " m2" },
      unsigned: "50 m2",
      boundary: "30 m2"
    },
    {
      label: "two character negation symbol",
      opts: { negationSymbol: { front: "--", back: "" } },
      unsigned: "50",
      boundary: "30"
    },
    {
      label: "unmaskAsNumber, a tiny fraction",
      opts: { min: null, max: 0, digits: 7, unmaskAsNumber: true },
      typed: "-0.0000001",
      unsigned: "0.0000001",
      boundary: "0"
    },
    {
      label: "unmaskAsNumber, beyond 2^53",
      opts: { min: null, max: 30, unmaskAsNumber: true },
      typed: "-9007199254740993",
      unsigned: "9007199254740993",
      boundary: "30"
    }
  ].forEach(function (tc) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric - deleting the sign, option " +
          setMinMax +
          " (" +
          tc.label +
          ")",
        Object.assign(
          { min: -100, max: 30, digits: 0, setMinMaxOnOverflow: setMinMax },
          tc.opts
        ),
        {
          typed: tc.typed === undefined ? "-50" : tc.typed,
          act: press("Delete", 0),
          afterAct: setMinMax ? tc.boundary : tc.unsigned,
          expected: setMinMax ? tc.boundary : tc.unsigned
        }
      );
    });
  });

  // deleting digits moves a negative value towards zero, past a negative max
  // on the way - ordinary editing, which typing passes through as well
  [
    {
      label: "digits of -1000, max -50",
      opts: { min: -1000, max: -50, setMinMaxOnOverflow: true },
      typed: "-1000",
      expected: ["-100", "-10", "-1"]
    },
    {
      label: "digits of -1000, max -50, no setMinMaxOnOverflow",
      opts: { min: -1000, max: -50, setMinMaxOnOverflow: false },
      typed: "-1000",
      expected: ["-100", "-10", "-1"]
    },
    {
      label: "digits of 1000, min 50",
      opts: { min: 50, max: 1000, setMinMaxOnOverflow: true },
      typed: "1000",
      expected: ["100", "10", "1"]
    }
  ].forEach(function (tc) {
    signDeletionTest(
      "numeric - Backspace keeps deleting digits (" + tc.label + ")",
      Object.assign({ digits: 0 }, tc.opts),
      {
        typed: tc.typed,
        act: function (el) {
          $.caret(el, el.value.length);
          return tc.expected.map(function () {
            $(el).SendKey(keys.Backspace);
            return el.value;
          });
        },
        expected: tc.expected
      }
    );
  });

  // with a negative max the flip is refused too, like typing "-" - off it goes
  // through and clamps on blur, on the negative boundary is set at once.
  // Taking the sign together with a digit is not a flip and goes through.
  [
    { label: "Backspace on the sign", act: press("Backspace", 1, 1) },
    { label: "Delete on the sign", act: press("Delete", 0, 1) }
  ].forEach(function (tc) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric max=-1 - removing the sign of -50, option " +
          setMinMax +
          " (" +
          tc.label +
          ")",
        { max: -1, digits: 0, setMinMaxOnOverflow: setMinMax },
        {
          typed: "-50",
          act: tc.act,
          // off, the digits the user is left with are shown until blur
          // clamps them to the negative boundary
          afterAct: setMinMax ? "-1" : "50",
          expected: "-1",
          blur: !setMinMax
        }
      );
    });
  });
  [false, true].forEach(function (setMinMax) {
    signDeletionTest(
      "numeric max=-1 - the sign and a digit selected, option " +
        setMinMax +
        " - is not a flip",
      { max: -1, digits: 0, setMinMaxOnOverflow: setMinMax },
      { typed: "-50", act: press("Delete", 0, 2), expected: "0" }
    );
  });

  // jitMasking builds the mask as the value is written, so the affixes and the
  // mandatory digits may not be rendered yet when the boundary lands. #2904
  [
    {
      label: "prefix not yet shown",
      opts: { max: 1000, jitMasking: true, prefix: "$ ", groupSeparator: " " },
      typed: "-1234",
      shown: "-1 234",
      // the prefix is not rendered yet and stays out, the mask catches up
      unsigned: "1 234",
      boundary: "1 000"
    },
    {
      label: "mandatory digits not yet shown",
      opts: {
        min: -100,
        max: 30,
        digits: 2,
        digitsOptional: false,
        jitMasking: true,
        prefix: "$ "
      },
      typed: "-50",
      shown: "-$ 50",
      unsigned: "$ 50",
      boundary: "$ 30.00"
    }
  ].forEach(function (tc) {
    [false, true].forEach(function (setMinMax) {
      signDeletionTest(
        "numeric - Delete before the sign, option " +
          setMinMax +
          " (jitMasking, " +
          tc.label +
          ")",
        Object.assign({ digits: 0, setMinMaxOnOverflow: setMinMax }, tc.opts),
        {
          typed: tc.typed,
          shown: tc.shown,
          act: press("Delete", 0),
          afterAct: setMinMax ? tc.boundary : tc.unsigned,
          expected: setMinMax ? tc.boundary : tc.unsigned
        }
      );
    });
  });

  qunit.module("Numeric.Extensions - caret on click with suffix");

  qunit.test(
    "numeric + suffix ' EUR' - click inside the digits keeps the caret at the click position when there is no radixpoint",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="1234 EUR" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { suffix: " EUR" }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $.caret(testmask, 0);
        $("#testmask").trigger("click");
        // clickEvent is deferred by EventRuler (setTimeout 0)
        setTimeout(function () {
          assert.equal(testmask.value, "1234 EUR", "Value " + testmask.value);
          assert.equal(
            $.caret(testmask).begin,
            0,
            "Caret " + $.caret(testmask).begin
          );
          done();
        }, 10);
      }, 0);
    }
  );

  qunit.test(
    "numeric + suffix ' EUR' - click from behind the suffix puts the caret at the end of the digits",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="1234 EUR" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { suffix: " EUR" }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $.caret(testmask, 8);
        $("#testmask").trigger("click");
        setTimeout(function () {
          assert.equal(testmask.value, "1234 EUR", "Value " + testmask.value);
          assert.equal(
            $.caret(testmask).begin,
            4,
            "Caret " + $.caret(testmask).begin
          );
          done();
        }, 10);
      }, 0);
    }
  );

  qunit.test(
    "numeric + suffix ' EUR' - click on an empty field puts the caret at the end of the digits",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { suffix: " EUR" }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $("#testmask").trigger("click");
        setTimeout(function () {
          assert.equal(
            $.caret(testmask).begin,
            1,
            "Caret " + $.caret(testmask).begin
          );
          done();
        }, 100);
      }, 0);
    }
  );

  qunit.test(
    "numeric + suffix ' EUR' - click inside the digits keeps the caret at the click position when there is a radixpoint",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append(
        '<input type="text" id="testmask" value="1234.56 EUR" />'
      );
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { suffix: " EUR" }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $.caret(testmask, 0);
        $("#testmask").trigger("click");
        setTimeout(function () {
          assert.equal(
            testmask.value,
            "1234.56 EUR",
            "Value " + testmask.value
          );
          assert.equal(
            $.caret(testmask).begin,
            0,
            "Caret " + $.caret(testmask).begin
          );
          done();
        }, 10);
      }, 0);
    }
  );

  qunit.test(
    "numeric + suffix ' EUR' - click from behind the suffix puts the caret at the end of the digits when there is a radixpoint",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append(
        '<input type="text" id="testmask" value="1234.56 EUR" />'
      );
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { suffix: " EUR" }).mask(testmask);
      testmask.focus();
      setTimeout(function () {
        $.caret(testmask, 8);
        $("#testmask").trigger("click");
        setTimeout(function () {
          assert.equal(
            testmask.value,
            "1234.56 EUR",
            "Value " + testmask.value
          );
          assert.equal(
            $.caret(testmask).begin,
            7,
            "Caret " + $.caret(testmask).begin
          );
          done();
        }, 10);
      }, 0);
    }
  );

  qunit.module("Numeric.Extensions - enforceNegative");
  qunit.test("enforceNegative - type 50 becomes -50", function (assert) {
    const done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", { enforceNegative: true }).mask(testmask);

    testmask.focus();
    $("#testmask").trigger("click");
    setTimeout(function () {
      $("#testmask").Type("50");
      assert.equal(testmask.value, "-50", "Result " + testmask.value);
      done();
    }, 0);
  });

  qunit.test("enforceNegative - setValue and initial value", function (assert) {
    const $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" value="50" />');
    const testmask = document.getElementById("testmask");
    Inputmask("numeric", { enforceNegative: true }).mask(testmask);
    assert.equal(testmask.value, "-50", "initial value");

    testmask.inputmask.setValue("12.34");
    assert.equal(testmask.value, "-12.34", "setValue decimal");
  });

  qunit.test(
    "enforceNegative - keeps existing negative and blocks toggle off",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { enforceNegative: true }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("-50");
      assert.equal(testmask.value, "-50", "typed negative");
      $("#testmask").SendKey("-");
      assert.equal(testmask.value, "-50", "toggle blocked");
    }
  );

  qunit.test(
    "enforceNegative - zero stays zero and empty stays empty",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", { enforceNegative: true }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("0");
      $(testmask).trigger("blur");
      setTimeout(function () {
        assert.equal(testmask.value, "0", "zero");
        testmask.inputmask.setValue("");
        assert.equal(testmask.value, "", "empty");
        done();
      }, 0);
    }
  );

  qunit.test(
    "enforceNegative - overrides allowMinus false for numeric entry",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        enforceNegative: true,
        allowMinus: false
      }).mask(testmask);

      testmask.focus();
      $("#testmask").trigger("click");
      setTimeout(function () {
        $("#testmask").Type("50");
        assert.equal(testmask.value, "-50", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test(
    "enforceNegative - decimal auto-formats negative value (#2173)",
    function (assert) {
      const done = assert.async(),
        $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        enforceNegative: true,
        digits: 2,
        enforceDigitsOnBlur: true,
        rightAlign: false
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("12");
      $(testmask).trigger("blur");
      setTimeout(function () {
        assert.equal(testmask.value, "-12.00", "Result " + testmask.value);
        done();
      }, 0);
    }
  );

  qunit.test(
    "enforceNegative - typed negative decimal stays negative (#2173)",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", {
        enforceNegative: true,
        digits: 2,
        allowMinus: true
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("-12.34");
      assert.equal(testmask.value, "-12.34", "Result " + testmask.value);
    }
  );

  qunit.test(
    "enforceNegative - ignores positive min/max (#2173)",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        enforceNegative: true,
        min: 10,
        max: 30
      }).mask(testmask);

      testmask.focus();
      $("#testmask").Type("50");
      assert.equal(testmask.value, "-50", "Result " + testmask.value);
    }
  );

  qunit.test(
    "enforceNegative - keeps negative min/max (#2173)",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("numeric", {
        enforceNegative: true,
        max: -10
      }).mask(testmask);

      testmask.inputmask.setValue("-5");
      assert.equal(testmask.value, "-10", "Result " + testmask.value);
    }
  );

  qunit.module("Numeric.Extensions - exact decimal model");

  testAfterFocus(
    "fractional step 0.1 avoids IEEE-754 float drift (0.1 + 0.1 + 0.1 === 0.3)",
    { alias: "decimal", step: 0.1 },
    function (input, assert) {
      $(input).Type("0.1");
      $(input).SendKey(keys.ArrowUp, keys.Control);
      assert.strictEqual(input.value, "0.2");
      $(input).SendKey(keys.ArrowUp, keys.Control);
      assert.strictEqual(input.value, "0.3");
      $(input).SendKey(keys.ArrowDown, keys.Control);
      $(input).SendKey(keys.ArrowDown, keys.Control);
      $(input).SendKey(keys.ArrowDown, keys.Control);
      assert.strictEqual(input.value, "0");
      $(input).SendKey(keys.ArrowDown, keys.Control);
      assert.strictEqual(input.value, "-0.1");
    }
  );

  testAfterFocus(
    "open-ended decimal stepping 1.12 - 1 === 0.12 without float noise",
    { alias: "decimal", prefix: "0.", autoUnmask: true },
    function (input, assert) {
      $(input).Type("1.12");
      $(input).SendKey(keys.ArrowDown, keys.Control);
      assert.strictEqual(input.value, "0.12");
      assert.strictEqual(input.inputmask._valueGet(true), "0.0.12");
    }
  );

  testAfterFocus(
    "multiplier shortcut 1.15k === 1150 without float drift",
    { alias: "decimal" },
    function (input, assert) {
      $(input).Type("1.15k");
      assert.strictEqual(input.value, "1150");
    }
  );

  testAfterFocus(
    "stepping above Number.MAX_SAFE_INTEGER preserves exact integer digits (#2715)",
    { alias: "integer", step: 1 },
    function (input, assert) {
      $(input).Type("9007199254740992");
      $(input).SendKey(keys.ArrowUp, keys.Control);
      assert.strictEqual(input.value, "9007199254740993");
      $(input).SendKey(keys.ArrowUp, keys.Control);
      assert.strictEqual(input.value, "9007199254740994");
      $(input).SendKey(keys.ArrowDown, keys.Control);
      assert.strictEqual(input.value, "9007199254740993");
    }
  );

  qunit.test(
    "min/max validation and clamping work exactly beyond Number.MAX_SAFE_INTEGER (#2715)",
    function (assert) {
      const opts = {
        alias: "integer",
        min: "9007199254740992",
        max: "9007199254740995"
      };
      assert.true(Inputmask.isValid("9007199254740993", opts));
      assert.false(Inputmask.isValid("9007199254740991", opts));
      assert.false(Inputmask.isValid("9007199254740996", opts));
      assert.strictEqual(
        Inputmask.format("9007199254740999", opts),
        "9007199254740995"
      );
      assert.strictEqual(
        Inputmask.format("9007199254740990", opts),
        "9007199254740992"
      );
    }
  );

  qunit.test(
    "bignum precision preserved via .val(), setValue(), and format() rounding (#2715)",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      const opts = {
        alias: "numeric",
        digits: 2,
        groupSeparator: ",",
        radixPoint: "."
      };
      Inputmask(opts).mask(testmask);
      const huge = "99,999,999,999,999,999,999,999.00";
      $(testmask).val(huge);
      assert.strictEqual(testmask.value, huge, ".val() preserves bignum");
      testmask.inputmask.setValue(huge);
      assert.strictEqual(testmask.value, huge, "setValue() preserves bignum");
      assert.strictEqual(
        Inputmask.format("99999999999999999999999.996", opts),
        "100,000,000,000,000,000,000,000.00",
        "exact carry propagation when rounding bignums"
      );
    }
  );

  testAfterFocus(
    "tiny fractional step stays in decimal notation without scientific notation",
    { alias: "decimal", digits: 7, step: "0.0000002" },
    function (input, assert) {
      $(input).Type("0.0000001");
      $(input).SendKey(keys.ArrowUp, keys.Control);
      assert.strictEqual(input.value, "0.0000003");
    }
  );

  qunit.test(
    "numericInput: true respects caret position and selection on insert and delete",
    function (assert) {
      const im = Inputmask("currency", { numericInput: true });
      im.input("123456");
      assert.strictEqual(im.value, "1,234.56");

      // Inserting at a mid-number caret inserts at the caret rather than appending.
      im.setSelection(1, 1).input("9");
      assert.strictEqual(im.value, "19,234.56");
      assert.strictEqual(im.caret.begin, 2);

      // Selecting all and pressing Delete clears the value rather than dropping 1 digit.
      im.setSelection(0, im.value.length).delete("delete");
      assert.strictEqual(im.value, "0.00");

      // Partial selection replacement in numericInput mode.
      im.input("123456");
      assert.strictEqual(im.value, "1,234.56");
      im.setSelection(2, 5).delete("backspace");
      assert.strictEqual(im.value, "1.56");
    }
  );

  qunit.test(
    "validation hooks (preValidation, postValidation, onBeforeWrite) run on numeric fields",
    function (assert) {
      const hookLog = [];
      const im = Inputmask("decimal", {
        preValidation(buf, pos, char) {
          hookLog.push("pre:" + char);
          return char !== "4";
        },
        postValidation(buf, pos, char) {
          hookLog.push("post:" + char);
          return char !== "6";
        }
      });
      im.input("1456");
      assert.strictEqual(im.value, "15");
      assert.strictEqual(im.unmaskedValue, "15");
      assert.deepEqual(hookLog, [
        "pre:1",
        "post:1",
        "pre:4",
        "pre:5",
        "post:5",
        "pre:6",
        "post:6"
      ]);

      const writes = [];
      const imWrite = Inputmask("decimal", {
        onBeforeWrite(e, buf) {
          writes.push(buf.join(""));
          if (buf.join("") === "99") {
            return { refreshFromBuffer: true, buffer: ["5", "0"] };
          }
        }
      });
      imWrite.input("99");
      assert.strictEqual(imWrite.value, "50");
      assert.deepEqual(writes, ["9", "99"]);
    }
  );

  qunit.test(
    "explicit custom mask with decimal alias preserves decimal point on unmask",
    function (assert) {
      const opts = { alias: "decimal", mask: "9{1,3}[.99]" };
      const im = Inputmask(opts);
      im.input("12.34");
      assert.strictEqual(im.value, "12.34");
      assert.strictEqual(im.unmaskedValue, "12.34");
      assert.strictEqual(Inputmask.unmask("12.34", opts), "12.34");
      assert.strictEqual(
        Inputmask.unmask("12.34", { ...opts, unmaskAsNumber: true }),
        12.34
      );
      assert.strictEqual(Inputmask.format("12.34", opts), "12.34");
      assert.true(Inputmask.isValid("12.34", opts));
    }
  );

  qunit.test(
    "negation symbols colliding with affixes never flip positive values negative",
    function (assert) {
      const parenUsd = {
        alias: "decimal",
        digits: 2,
        negationSymbol: { front: "(", back: ")" },
        suffix: " (USD)"
      };
      assert.strictEqual(Inputmask.format("5.00", parenUsd), "5.00 (USD)");
      assert.strictEqual(
        Inputmask(parenUsd).setValue("5.00 (USD)").value,
        "5.00 (USD)"
      );
      assert.true(Inputmask.isValid("5.00 (USD)", parenUsd));
      assert.strictEqual(Inputmask.format("-5.00", parenUsd), "(5.00 (USD))");
      assert.strictEqual(
        Inputmask(parenUsd).setValue("(5.00 (USD))").value,
        "(5.00 (USD))"
      );
      assert.true(Inputmask.isValid("(5.00 (USD))", parenUsd));

      const dashPrefix = { alias: "decimal", digits: 2, prefix: "-USD " };
      assert.strictEqual(Inputmask.format("5.00", dashPrefix), "-USD 5.00");
      assert.strictEqual(
        Inputmask(dashPrefix).setValue("-USD 5.00").value,
        "-USD 5.00"
      );
      assert.true(Inputmask.isValid("-USD 5.00", dashPrefix));
      assert.strictEqual(Inputmask.format("-5.00", dashPrefix), "--USD 5.00");
      assert.true(Inputmask.isValid("--USD 5.00", dashPrefix));

      const pureDash = { alias: "decimal", digits: 2, prefix: "-" };
      assert.strictEqual(Inputmask.format("5", pureDash), "-5");
      assert.strictEqual(Inputmask.format("-5", pureDash), "--5");
      assert.strictEqual(Inputmask(pureDash).setValue("-5").value, "--5");
      assert.strictEqual(Inputmask(pureDash).setValue("--5").value, "--5");
      assert.strictEqual(Inputmask.unmask("-5", pureDash), "5");
      assert.true(Inputmask.isValid("-5", pureDash));
      assert.true(Inputmask.isValid("--5", pureDash));

      // Plain numbers set on numeric-looking prefixes (-, 0., 1) and jitMasking
      // with suffixes must not strip leading sign/digits as prefix.
      function checkUnmasked(opts, value, expected) {
        assert.strictEqual(
          Inputmask(opts).setValue(value).unmaskedValue,
          expected,
          `setValue(${value}) with ${JSON.stringify(opts)}`
        );
      }

      const negationSymbol = { front: "(", back: ")" };
      checkUnmasked(
        { alias: "decimal", prefix: "-", negationSymbol },
        "-0.25",
        "(0.25)"
      );
      checkUnmasked({ alias: "currency", prefix: "-" }, "-5.2", "-5.20");
      checkUnmasked(
        {
          alias: "currency",
          prefix: "-",
          groupSeparator: "",
          suffix: ",-",
          jitMasking: true
        },
        "-0.25",
        "-0.25"
      );
      checkUnmasked(
        { alias: "decimal", prefix: "-", jitMasking: true, min: -5000 },
        "-5.2",
        "-5.2"
      );
      checkUnmasked(
        { alias: "numeric", prefix: "0.", suffix: " 1/2", jitMasking: true },
        "0.5",
        "0.5"
      );
      checkUnmasked(
        {
          alias: "numeric",
          prefix: "-",
          suffix: " p.a.",
          jitMasking: true,
          negationSymbol
        },
        "-5.2",
        "(5.2)"
      );
      checkUnmasked(
        {
          alias: "currency",
          prefix: "0.",
          groupSeparator: "",
          suffix: " %",
          jitMasking: true,
          negationSymbol
        },
        "0.5",
        "0.50"
      );
      checkUnmasked(
        { alias: "decimal", prefix: "0.", suffix: "%", jitMasking: true },
        "-0.25",
        "-0.25"
      );
      checkUnmasked(
        {
          alias: "decimal",
          prefix: "-",
          suffix: " m2",
          jitMasking: true,
          negationSymbol
        },
        "-5.2",
        "(5.2)"
      );
      checkUnmasked({ alias: "decimal", prefix: "1" }, "12", "12");
    }
  );

  qunit.test(
    "range digits '2,4' pads to minDigits and percentage clamps negative values to 0 %",
    function (assert) {
      const rangeOpts = { alias: "decimal", digits: "2,4" };
      assert.strictEqual(Inputmask.format("25", rangeOpts), "25.00");
      assert.strictEqual(Inputmask(rangeOpts).setValue("25").value, "25.00");
      assert.strictEqual(Inputmask.format("25.123", rangeOpts), "25.123");
      assert.true(Inputmask.isValid("25.00", rangeOpts));
      assert.true(Inputmask.isValid("25.1234", rangeOpts));

      const pctOpts = { alias: "percentage" };
      assert.strictEqual(Inputmask.format("-5", pctOpts), "0 %");
      assert.strictEqual(Inputmask(pctOpts).setValue("-5").value, "0 %");
    }
  );

  qunit.test(
    "stored values with affix hyphen/digit, -. blur, huge currency step, ambiguous 0. paste, and typing after suffix",
    function (assert) {
      // 1. prefix "INV-", stored "INV-25" must not negate
      const invOpts = { alias: "decimal", prefix: "INV-" };
      assert.strictEqual(Inputmask(invOpts).setValue("INV-25").value, "INV-25");
      assert.strictEqual(
        Inputmask({ ...invOpts, jitMasking: true }).setValue("INV-25").value,
        "INV-25"
      );
      assert.strictEqual(Inputmask.format("INV-25", invOpts), "INV-25");

      // 2. suffix " m2", stored "25 m2" must not absorb the "2"
      const m2Opts = { alias: "decimal", suffix: " m2" };
      assert.strictEqual(Inputmask(m2Opts).setValue("25 m2").value, "25 m2");
      assert.strictEqual(Inputmask(m2Opts).setValue("25 m2").unmaskedValue, "25");
      assert.strictEqual(Inputmask.format("25 m2", m2Opts), "25 m2");

      // 3. "-." typed in empty placeholder:"" Number field clears on blur
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask("decimal", { placeholder: "", autoUnmask: true }).mask(testmask);
      testmask.focus();
      $(testmask).Type("-.");
      testmask.blur();
      assert.strictEqual(testmask.value, "");
      assert.strictEqual(testmask.inputmask.unmaskedvalue(), "");

      // 4. Ctrl+ArrowDown on -999,999,999,999,999.00 steps without throwing
      $fixture.append('<input type="text" id="testmask2" />');
      const curr = document.getElementById("testmask2");
      Inputmask("currency").mask(curr);
      curr.inputmask.setValue("-999,999,999,999,999.00");
      curr.focus();
      $(curr).SendKey(keys.ArrowDown, keys.Control);
      assert.strictEqual(curr.value, "-1,000,000,000,000,000.00");

      // 5. "0.25" pasted with prefix "0.", mandatory decimals, autoUnmask: true
      const pasteOpts = {
        alias: "decimal",
        prefix: "0.",
        digits: 2,
        digitsOptional: false,
        autoUnmask: true
      };
      const imPaste = Inputmask(pasteOpts);
      imPaste.paste("0.25");
      assert.strictEqual(imPaste.value, "0.0.25");
      assert.strictEqual(imPaste.unmaskedValue, "0.25");
      imPaste.setValue("").paste("0.0.25");
      assert.strictEqual(imPaste.value, "0.0.25");
      assert.strictEqual(imPaste.unmaskedValue, "0.25");

      // 6. Typing "25" after suffix " m2" keeps both digits
      const imSuffix = Inputmask(m2Opts);
      imSuffix.setSelection(imSuffix.value.length, imSuffix.value.length).input("25");
      assert.strictEqual(imSuffix.value, "25 m2");
      assert.strictEqual(imSuffix.unmaskedValue, "25");
    }
  );

  qunit.test(
    "write contract: format/setValue take a value, unmask/isValid take display text, and input.value matches what you read",
    function (assert) {
      const dash = { alias: "decimal", prefix: "-", radixPoint: "," };
      const dotPrefix = { alias: "decimal", prefix: "0." };

      // format() and setValue() read plain numbers literally, and non-plain text as display
      assert.strictEqual(Inputmask.format("-5,2", dash), "--5,2");
      assert.strictEqual(Inputmask(dash).setValue("-5,2").value, "--5,2");
      assert.strictEqual(Inputmask(dash).setValue("-5,2").unmaskedValue, "-5,2");
      assert.strictEqual(Inputmask(dotPrefix).setValue("0.25").value, "0.0.25");
      assert.strictEqual(
        Inputmask({ alias: "currency", prefix: "$ " }).setValue("$5.20").value,
        "$ 5.20"
      );
      assert.strictEqual(
        Inputmask({
          alias: "numeric",
          prefix: "Rs. ",
          inputType: "number"
        }).setValue("Rs. 5.23").value,
        "Rs. 5.23"
      );

      // unmask() and isValid() always take display text
      assert.strictEqual(Inputmask.unmask("-5,2", dash), "5,2");
      assert.strictEqual(Inputmask.unmask("--5,2", dash), "-5,2");
      assert.true(Inputmask.isValid("-5,2", dash));
      assert.strictEqual(
        Inputmask(dash).setValue(Inputmask.unmask("-5,2", dash)).value,
        "-5,2"
      );

      // input.value = ... and initial value match what you read:
      // display text without autoUnmask/inputType:"number", value with them
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" value="-5,2" />');
      const el = document.getElementById("testmask");
      Inputmask(dash).mask(el);
      assert.strictEqual(el.value, "-5,2");
      assert.strictEqual(el.inputmask.unmaskedvalue(), "5,2");

      // Assigning the text the field already shows changes nothing
      el.value = el.value;
      assert.strictEqual(el.value, "-5,2");
      assert.strictEqual(el.inputmask.unmaskedvalue(), "5,2");

      // setValue() still reads plain "-5,2" as a negative value
      el.inputmask.setValue("-5,2");
      assert.strictEqual(el.value, "--5,2");
      assert.strictEqual(el.inputmask.unmaskedvalue(), "-5,2");

      // Assigning input.value = "-5,2" reads display text (+5.2) when autoUnmask is off
      el.value = "-5,2";
      assert.strictEqual(el.value, "-5,2");
      assert.strictEqual(el.inputmask.unmaskedvalue(), "5,2");

      // prefix "0.": input.value = "0.25" reads display (25), setValue("0.25") reads value (0.25)
      $fixture.append('<input type="text" id="testmask2" />');
      const elDot = document.getElementById("testmask2");
      Inputmask(dotPrefix).mask(elDot);
      elDot.value = "0.25";
      assert.strictEqual(elDot.value, "0.25");
      assert.strictEqual(elDot.inputmask.unmaskedvalue(), "25");
      elDot.inputmask.setValue("0.25");
      assert.strictEqual(elDot.value, "0.0.25");
      assert.strictEqual(elDot.inputmask.unmaskedvalue(), "0.25");

      // With autoUnmask: true, input.value = "-5,2" reads a negative value, even when display is "-5,2"
      $fixture.append('<input type="text" id="testmask3" value="-5,2" />');
      const elAuto = document.getElementById("testmask3");
      Inputmask({ ...dash, autoUnmask: true }).mask(elAuto);
      assert.strictEqual(elAuto.value, "-5,2");
      assert.strictEqual(elAuto.inputmask._valueGet(true), "--5,2");
      elAuto.inputmask.setValue("5,2");
      assert.strictEqual(elAuto.inputmask._valueGet(true), "-5,2");
      elAuto.value = "-5,2";
      assert.strictEqual(elAuto.value, "-5,2");
      assert.strictEqual(elAuto.inputmask._valueGet(true), "--5,2");

      // With inputType: "number" and autoUnmask: false, assigning already-shown display is a no-op
      $fixture.append('<input type="text" id="testmask4" />');
      const elNum = document.getElementById("testmask4");
      Inputmask({
        alias: "decimal",
        prefix: "-",
        inputType: "number"
      }).mask(elNum);
      elNum.inputmask.setValue("5.2");
      assert.strictEqual(elNum.value, "-5.2");
      elNum.value = elNum.value;
      assert.strictEqual(elNum.value, "-5.2");
      assert.strictEqual(elNum.inputmask.unmaskedvalue(), "5.2");

      // Incomplete wrapper (prefix without suffix under jitMasking) is not unwrapped
      $fixture.append('<input type="text" id="testmask5" value="-5.2" />');
      const elJit = document.getElementById("testmask5");
      Inputmask({
        alias: "decimal",
        prefix: "-",
        suffix: " m2",
        jitMasking: true
      }).mask(elJit);
      assert.strictEqual(elJit.value, "--5.2 m2");
      assert.strictEqual(elJit.inputmask.unmaskedvalue(), "-5.2");
      elJit.value = "-5.2 m2";
      assert.strictEqual(elJit.value, "-5.2 m2");
      assert.strictEqual(elJit.inputmask.unmaskedvalue(), "5.2");
    }
  );

  qunit.test(
    "own mask 99.99, escaped affixes, unmask clamping, empty format, maskset facade, digits:1 trailing zero, and negative min typing",
    function (assert) {
      // 1. Own mask "99.99" preserves full value instead of dancing to "00.12"
      const own = { alias: "decimal", mask: "99.99" };
      assert.strictEqual(Inputmask(own).setValue("12.34").value, "12.34");
      assert.strictEqual(
        Inputmask(own).setValue("12.34").unmaskedValue,
        "12.34"
      );
      assert.strictEqual(Inputmask.format("12.34", own), "12.34");
      assert.strictEqual(Inputmask.unmask("12.34", own), "12.34");

      // 2. Escaped characters in prefix / suffix are unescaped via opts.escapeChar
      assert.strictEqual(
        Inputmask.format("12.5", { alias: "decimal", prefix: "\\$" }),
        "$12.5"
      );
      assert.strictEqual(
        Inputmask({ alias: "decimal", prefix: "\\$" }).setValue("12.5").value,
        "$12.5"
      );
      assert.strictEqual(
        Inputmask.format("12.5", { alias: "decimal", suffix: " \\%" }),
        "12.5 %"
      );

      // 3. unmask() clamps to configured bounds (matching upstream / comind.7)
      assert.strictEqual(
        Inputmask.unmask("150 %", { alias: "percentage" }),
        "100"
      );
      assert.strictEqual(
        Inputmask.unmask("-5 %", { alias: "percentage" }),
        "0"
      );

      // 4. format("") renders empty mask template (e.g. "$0.00" for currency with prefix "$")
      assert.strictEqual(
        Inputmask.format("", { alias: "currency", prefix: "$" }),
        "$0.00"
      );
      assert.strictEqual(
        Inputmask.format("", {
          alias: "currency",
          prefix: "$",
          jitMasking: true
        }),
        ""
      );

      // 5. inputmask.maskset compat facade exposes validPositions/maskLength without throwing
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const el = document.getElementById("testmask");
      Inputmask("currency", { prefix: "$" }).mask(el);
      el.inputmask.setValue("12.34");
      assert.ok(el.inputmask.maskset, "maskset exists on engine-backed input");
      assert.strictEqual(el.inputmask.maskset.maskLength, 6);
      assert.ok(Array.isArray(el.inputmask.maskset.validPositions));
      assert.strictEqual(el.inputmask.maskset.p, 0);

      // 6. Trailing zeroes beyond maxDigits are trimmed so formatted output passes isValid
      const d1 = { alias: "numeric", digits: 1, digitsOptional: true };
      const formattedD1 = Inputmask.format("5.50", d1);
      assert.strictEqual(formattedD1, "5.5");
      assert.true(Inputmask.isValid(formattedD1, d1));

      // 7. Negative min allows typing "-" even when allowMinus defaults to false (e.g. percentage)
      const pctNeg = { alias: "percentage", min: -50 };
      const imPctSet = Inputmask(pctNeg).setValue("-5");
      assert.strictEqual(imPctSet.value, "-5 %");
      const imPctType = Inputmask(pctNeg).input("-5");
      assert.strictEqual(imPctType.value, "-5 %");
      assert.strictEqual(imPctType.unmaskedValue, "-5");

      // 8. Negative max on percentage overrides default min:0 for both setValue and typing
      const pctMaxNeg = { alias: "percentage", max: -5 };
      assert.strictEqual(Inputmask(pctMaxNeg).setValue("-10").value, "-10 %");
      assert.strictEqual(Inputmask(pctMaxNeg).input("-10").value, "-10 %");

      // 9. Empty field with nullable: false returns 0 for unmaskAsNumber and template for string
      assert.strictEqual(
        Inputmask({
          alias: "currency",
          nullable: false,
          unmaskAsNumber: true
        }).unmaskedvalue(),
        0
      );
      assert.strictEqual(
        Inputmask({
          alias: "currency",
          nullable: false,
          unmaskAsNumber: false
        }).unmaskedvalue(),
        "0.00"
      );

      // 10. Fixed-length own masks on numeric aliases don't pad trailing zeros or drop decimals
      const mask5 = { alias: "numeric", mask: "99999" };
      $fixture.append('<input type="text" id="testmask5" />');
      const el5 = document.getElementById("testmask5");
      Inputmask(mask5).mask(el5);
      el5.focus();
      $(el5).Type("12");
      el5.blur();
      assert.strictEqual(el5.value, "12");
      assert.strictEqual(el5.inputmask.unmaskedvalue(), "12");

      $fixture.append('<input type="text" id="testmask5b" value="12" />');
      const el5b = document.getElementById("testmask5b");
      Inputmask(mask5).mask(el5b);
      el5b.focus();
      el5b.blur();
      assert.strictEqual(el5b.value, "12");
      assert.strictEqual(el5b.inputmask.unmaskedvalue(), "12");

      const mask32 = { alias: "decimal", mask: "999.99" };
      $fixture.append('<input type="text" id="testmask32" value="12.34" />');
      const el32 = document.getElementById("testmask32");
      Inputmask(mask32).mask(el32);
      el32.focus();
      el32.blur();
      assert.strictEqual(el32.value, "12.34");
      assert.strictEqual(el32.inputmask.unmaskedvalue(), "12.34");
      assert.strictEqual(Inputmask(mask32).input("12.34").value, "12.34");
      assert.strictEqual(Inputmask(mask32).input("123.45").value, "123.45");
      assert.strictEqual(Inputmask(mask32).input("1234").value, "123");
      assert.false(Inputmask.isValid("1234.56", mask32));
      assert.true(Inputmask.isValid("12.34", mask32));

      // Non-numeric structural custom mask falls back cleanly without "0" placeholders
      const hyphenMask = Inputmask({ alias: "numeric", mask: "999-99" }).input(
        "12"
      );
      assert.strictEqual(hyphenMask.value, "12-");
      assert.strictEqual(hyphenMask.unmaskedValue, "12");

      // 11. Numpad keys (location === 3) are not mistaken for shortcuts
      $fixture.append('<input type="text" id="testpad" />');
      const elPad = document.getElementById("testpad");
      Inputmask("currency", { prefix: "$" }).mask(elPad);
      elPad.focus();
      for (const ch of ["-", "1", "2", ".", "5"]) {
        const kd = new KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: ch,
          location: 3
        });
        elPad.dispatchEvent(kd);
        if (!kd.defaultPrevented) {
          elPad.dispatchEvent(
            new KeyboardEvent("keypress", {
              bubbles: true,
              cancelable: true,
              key: ch,
              location: 3
            })
          );
        }
      }
      assert.strictEqual(elPad.value, "-$12.50");
    }
  );

  qunit.test(
    "explicit masks in numeric aliases: repeat, definitions, braces, and #447 completeness",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture");
      const firstDigit = { x: { validator: "[1-3]" } };

      function mount(opts, source, input) {
        const el = document.createElement("input");
        el.type = "text";
        if (source === "stored") el.value = input;
        fixture.appendChild(el);
        Inputmask(opts).mask(el);
        if (source === "assigned") el.value = input;
        return el;
      }

      function runCase(
        opts,
        input,
        expectedBySource,
        expectedComplete,
        expectedUnmasked
      ) {
        for (const source of ["typed", "stored", "assigned"]) {
          const el = mount(opts, source, input),
            label = `${opts.mask} (${source} ${input})`;
          if (source === "typed") {
            el.focus();
            $(el).Type(input);
          }
          if (
            expectedComplete !== undefined &&
            (source !== "stored" || !opts.clearIncomplete)
          ) {
            assert.strictEqual(
              el.inputmask.isComplete(),
              expectedComplete,
              `${label} isComplete before blur`
            );
          }
          if (source !== "typed") el.focus();
          el.blur();

          const expected =
            typeof expectedBySource === "string"
              ? expectedBySource
              : expectedBySource[source];
          assert.strictEqual(el.value, expected, `${label} display`);
          assert.strictEqual(
            el.inputmask.unmaskedvalue(),
            expectedUnmasked ?? expected,
            `${label} unmasked`
          );
          if (expectedComplete !== undefined && expected !== "") {
            assert.strictEqual(
              el.inputmask.isComplete(),
              expectedComplete,
              `${label} isComplete after blur`
            );
          }
        }
      }

      // 1. Standard mask fallback when repeat is set or non-9 definitions are present
      runCase({ alias: "numeric", mask: "9", repeat: 5 }, "12345", "12345");
      runCase({ alias: "numeric", mask: "#99" }, "F12", "F12");
      runCase({ alias: "numeric", mask: "&99" }, "C12", "C12");
      runCase({ alias: "numeric", mask: "A999" }, "B12", "B12");
      runCase(
        { alias: "numeric", mask: "x99", definitions: firstDigit },
        "312",
        "312"
      );

      // 2. Brace quantifiers 9{n} and 9{m,n} handled by semantic numeric engine
      runCase({ alias: "numeric", mask: "9{3}[.99]" }, "12.3", "12.3");
      runCase({ alias: "numeric", mask: "9{1,5}", max: 500 }, "700", {
        stored: "500",
        assigned: "500",
        typed: "70"
      });
      runCase(
        {
          alias: "numeric",
          mask: "9{1,5}",
          max: 500,
          setMinMaxOnOverflow: true
        },
        "700",
        "500"
      );
      runCase({ alias: "numeric", mask: "9{1,5}" }, "-5", "5");
      runCase(
        { alias: "numeric", mask: "9{1,5}", allowMinus: true },
        "-5",
        "-5"
      );
      runCase({ alias: "numeric", mask: "99999" }, "-5", "5");
      runCase(
        { alias: "numeric", mask: "99999", allowMinus: true },
        "-5",
        "-5"
      );

      // 3. Grouped/optional whole digits with decimals, literal prefix dot, and standard-engine suffix
      runCase({ alias: "numeric", mask: "9,999.99" }, "12.34", "12.34");
      runCase({ alias: "numeric", mask: "9[99].99" }, "12.34", "12.34");
      runCase(
        { alias: "numeric", mask: "Rs. 9,999" },
        "1234",
        "Rs. 1,234",
        undefined,
        "1234"
      );
      runCase(
        { alias: "numeric", mask: "9,999 kg" },
        "12",
        "12 kg",
        undefined,
        "12"
      );

      runCase({ alias: "numeric", mask: "9,999", max: 500 }, "700", {
        stored: "500",
        assigned: "500",
        typed: "70"
      });
      runCase(
        { alias: "numeric", mask: "99,99,999" },
        "123456",
        "1,23,456",
        undefined,
        "123456"
      );

      // Groups that are not thousands can be a code: filled from the left
      const code = { alias: "numeric", mask: "999 99 99" };
      runCase(code, "1234567", "123 45 67", undefined, "1234567");
      runCase(code, "123", "123  ", undefined, "123");
      assert.strictEqual(
        Inputmask.format("123.45", {
          alias: "numeric",
          mask: "999.99",
          radixPoint: ""
        }),
        "123.45"
      );
      assert.strictEqual(Inputmask.format(1234567, code), "123 45 67");
      assert.strictEqual(Inputmask.unmask(1234567, code), "1234567");
      assert.false(Inputmask.isValid(1234567, code), "not formatted");

      // Delete before the 1 in 1,234.56 keeps the decimal point (typed, stored, assigned)
      for (const source of ["typed", "stored", "assigned"]) {
        const el = mount(
          { alias: "numeric", mask: "9,999.99" },
          source,
          "1,234.56"
        );
        el.focus();
        if (source === "typed") $(el).Type("1234.56");
        assert.strictEqual(
          el.value,
          "1,234.56",
          `9,999.99 (${source}) initial 1,234.56`
        );
        $.caret(el, 0);
        $(el).SendKey(keys.Delete);
        el.blur();
        assert.strictEqual(
          el.value,
          "234.56",
          `9,999.99 (${source}) after Delete before 1`
        );
        assert.strictEqual(
          el.inputmask.unmaskedvalue(),
          "234.56",
          `9,999.99 (${source}) unmasked after Delete before 1`
        );
      }

      // 4. Standard-engine fallback completeness (#447) with clearIncomplete
      runCase(
        { alias: "numeric", mask: "9", repeat: 10, clearIncomplete: true },
        "123",
        "123",
        true
      );
      runCase(
        { alias: "numeric", mask: "[999]", clearIncomplete: true },
        "12",
        "12",
        true
      );
      runCase(
        { alias: "numeric", mask: "9[99]", clearIncomplete: true },
        "12",
        "12",
        true
      );
      runCase(
        { alias: "numeric", mask: "99|999", clearIncomplete: true },
        "123",
        "123",
        true
      );
      runCase(
        {
          alias: "numeric",
          mask: "x99",
          definitions: firstDigit,
          clearIncomplete: true
        },
        "31",
        "31",
        true
      );
      runCase(
        { alias: "numeric", mask: "A99", clearIncomplete: true },
        "B1",
        "",
        false
      );
      runCase(
        { alias: "numeric", mask: "A99", clearIncomplete: true },
        "B12",
        "B12",
        true
      );

      // 5. Explicit masks whose suffix contains a digit do not absorb the suffix digit
      for (const [opts, raw, formatted] of [
        [{ alias: "numeric", mask: "9,999 m2" }, "10", "10 m2"],
        [{ alias: "numeric", mask: "9,999 m2" }, "1234", "1,234 m2"],
        [{ alias: "numeric", mask: "99,999 m2" }, "5", "5 m2"],
        [
          { alias: "numeric", mask: "$ 9.999 m2", radixPoint: "," },
          "10",
          "$ 10 m2"
        ],
        [{ alias: "numeric", mask: "9[99] m2" }, "12", "12 m2"]
      ]) {
        const fmt = Inputmask.format(raw, opts);
        assert.strictEqual(fmt, formatted, `${opts.mask} format(${raw})`);
        assert.strictEqual(
          Inputmask.unmask(fmt, opts),
          raw,
          `${opts.mask} unmask(format(${raw}))`
        );
        assert.strictEqual(
          Inputmask.isValid(fmt, opts),
          true,
          `${opts.mask} isValid(${fmt})`
        );

        for (const source of ["stored", "assigned"]) {
          const el = mount(opts, source, formatted);
          el.focus();
          el.blur();
          assert.strictEqual(
            el.value,
            formatted,
            `${opts.mask} (${source} ${formatted}) display`
          );
          assert.strictEqual(
            el.inputmask.unmaskedvalue(),
            raw,
            `${opts.mask} (${source} ${formatted}) unmasked`
          );
        }
      }
      runCase(
        { alias: "numeric", mask: "9,999 m2" },
        "1234",
        "1,234 m2",
        undefined,
        "1234"
      );
      runCase(
        { alias: "numeric", mask: "9[99] m2" },
        "12",
        "12 m2",
        undefined,
        "12"
      );

      // 6. Explicit masks preserve leading zeros unless stripLeadingZeroes: true
      //    (explicit masks with numericInput: true and fields without an explicit mask keep stripping)
      runCase({ alias: "numeric", mask: "99999" }, "00123", "00123");
      runCase({ alias: "numeric", mask: "99999" }, "00000", "00000");
      runCase({ alias: "numeric", mask: "9{1,5}" }, "00123", "00123");
      runCase({ alias: "numeric", mask: "999.99" }, "001.23", "001.23");
      runCase(
        { alias: "numeric", mask: "9[99] m2" },
        "012",
        "012 m2",
        undefined,
        "012"
      );
      assert.strictEqual(
        Inputmask.format("00123", { alias: "numeric", mask: "99999" }),
        "00123",
        "99999 format('00123') keeps leading zeros"
      );
      assert.strictEqual(
        Inputmask.unmask("00123", { alias: "numeric", mask: "99999" }),
        "00123",
        "99999 unmask('00123') keeps leading zeros"
      );
      assert.strictEqual(
        Inputmask.isValid("00123", { alias: "numeric", mask: "99999" }),
        true,
        "99999 isValid('00123')"
      );
      runCase(
        { alias: "numeric", mask: "99999", stripLeadingZeroes: true },
        "00123",
        "123"
      );
      runCase(
        { alias: "numeric", mask: "999.99", stripLeadingZeroes: true },
        "001.23",
        "1.23"
      );
      runCase(
        { alias: "numeric", mask: "99999", numericInput: true },
        "00123",
        "123"
      );
      {
        const el = mount({
          alias: "numeric",
          mask: "999.99",
          numericInput: true
        });
        el.focus();
        $(el).Type("00123");
        el.blur();
        assert.strictEqual(
          el.value,
          "1.23",
          "999.99 numericInput: true still strips leading zeros"
        );
      }
      runCase({ alias: "numeric" }, "00123", "123");
      runCase({ alias: "integer" }, "00123", "123");
    }
  );

  qunit.test(
    "Japanese desktop IME composition and pre-focus fallback input (#2662)",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture"),
        nativeValueDesc = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        );

      function nativeEdit(el, inputType, data) {
        const cur = nativeValueDesc.get.call(el),
          start = el.selectionStart ?? cur.length,
          end = el.selectionEnd ?? start,
          from =
            inputType === "deleteContentBackward" && start === end
              ? Math.max(0, start - 1)
              : start,
          text = data ?? "",
          caret = from + text.length;
        nativeValueDesc.set.call(
          el,
          cur.slice(0, from) + text + cur.slice(end)
        );
        el.setSelectionRange(caret, caret);

        const evt = new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          composed: true,
          inputType,
          data
        });
        if (evt.inputType !== inputType) {
          Object.defineProperty(evt, "inputType", { value: inputType });
        }
        if (data !== undefined && evt.data !== data) {
          Object.defineProperty(evt, "data", { value: data });
        }
        el.dispatchEvent(evt);
      }

      function dispatchKey(el, type, key) {
        el.dispatchEvent(
          new KeyboardEvent(type, {
            bubbles: true,
            cancelable: true,
            key
          })
        );
      }

      function mountFocused(opts, runFocusNow = true) {
        const el = document.createElement("input");
        el.type = "text";
        fixture.appendChild(el);
        Inputmask(opts).mask(el);
        el.focus();
        if (runFocusNow) {
          // Trigger focus initialization immediately as when focus has settled
          const { value, caret } = el.inputmask.engine.onFocus();
          el.inputmask._valueSet(value, true);
          el.setSelectionRange(caret, caret);
        }
        return el;
      }

      function typeDesktopIme(el, chars, keyName, commitPerChar) {
        for (const ch of chars) {
          dispatchKey(el, "keydown", keyName);
          if (ch === "<") {
            nativeEdit(el, "deleteContentBackward", null);
          } else {
            nativeEdit(el, "insertCompositionText", ch);
            if (commitPerChar) nativeEdit(el, "insertText", ch);
          }
          dispatchKey(el, "keyup", keyName);
        }
      }

      // 1. Desktop Japanese IME: keydown Unidentified/Process + insertCompositionText + duplicate insertText
      //    (the #2662 workaround is desktop-only by design; skip on mobile devices)
      if (!mobile) {
        for (const keyName of ["Unidentified", "Process"]) {
          for (const [opts, chars, expectedVal, expectedUnmasked] of [
            [{ alias: "currency" }, "1234", "1,234.00", "1234.00"],
            [
              { alias: "currency", prefix: "$ " },
              "-12.5",
              "-$ 12.50",
              "-12.50"
            ],
            [{ alias: "currency", numericInput: true }, "1234", "12.34", "12.34"],
            [
              {
                alias: "numeric",
                digits: 2,
                groupSeparator: ".",
                radixPoint: ","
              },
              "0.05",
              "0,05",
              "0,05"
            ],
            [
              { alias: "numeric", groupSeparator: ",", suffix: " kg" },
              "1234<",
              "123 kg",
              "123"
            ]
          ]) {
            const el = mountFocused(opts);
            typeDesktopIme(el, chars, keyName, true);
            assert.strictEqual(
              el.inputmask._valueGet(true),
              expectedVal,
              `${keyName} committed ${JSON.stringify(opts)} "${chars}" display`
            );
            assert.strictEqual(
              el.inputmask.unmaskedvalue(),
              expectedUnmasked,
              `${keyName} committed ${JSON.stringify(opts)} "${chars}" unmasked`
            );
          }
        }
      }

      // 2. Open composition: inputFallBackEvent rewrites oldVal first even when
      //    the masked output equals nativeVal, ending Chrome's open composition
      {
        const el = mountFocused({ alias: "currency" });
        const writes = [];
        const origValueSet = el.inputmask._valueSet;
        el.inputmask._valueSet = function (v, overrule) {
          writes.push(v);
          return origValueSet.call(this, v, overrule);
        };
        typeDesktopIme(el, "1234", "Unidentified", false);
        assert.strictEqual(
          el.inputmask._valueGet(true),
          "1,234.00",
          "open composition currency 1234 display"
        );
        // On digit "2", nativeVal is already "12.00" (matching final display);
        // writing oldVal "1.00" first is what forces Chrome to close the open composition.
        assert.ok(
          writes.includes("1.00") && writes.includes("12.00"),
          "open composition rewrites previous display value before final value"
        );
        const idxRestore = writes.indexOf("1.00", 1);
        const idxFinal = writes.indexOf("12.00");
        assert.ok(
          idxRestore !== -1 && idxRestore < idxFinal,
          "restores '1.00' before committing '12.00'"
        );
      }

      // 3. Fallback input arriving before deferred focusEvent settles
      {
        const el1 = mountFocused({ alias: "numeric", mask: "99999" }, false);
        typeDesktopIme(el1, "-12", "Unidentified", false);
        assert.strictEqual(
          el1.inputmask._valueGet(true),
          "12",
          "pre-focus composition on 99999 '-12' does not absorb placeholder 0"
        );

        const el2 = mountFocused(
          {
            alias: "numeric",
            digits: 2,
            groupSeparator: ".",
            radixPoint: ","
          },
          false
        );
        for (const ch of "0.05") {
          nativeEdit(el2, "insertText", ch);
        }
        assert.strictEqual(
          el2.inputmask._valueGet(true),
          "0,05",
          "pre-focus insertText '0.05' preserves radix substitute"
        );

        const el3 = mountFocused({ alias: "percentage" }, false);
        for (const ch of "-12") {
          nativeEdit(el3, "insertText", ch);
        }
        assert.strictEqual(
          el3.inputmask._valueGet(true),
          "12 %",
          "pre-focus insertText on percentage '-12' keeps 12 %"
        );
      }
    }
  );

  qunit.test(
    "explicit masks preserve oversized stored amounts and roll back non-fitting partial pastes",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture"),
        opts = { alias: "numeric", mask: "999.99", numericInput: true };
      let seq = 0;

      function mount(maskOpts, initialVal) {
        const el = document.createElement("input");
        el.type = "text";
        el.id = "exp-over-" + ++seq;
        if (initialVal !== undefined) el.value = initialVal;
        fixture.appendChild(el);
        Inputmask(maskOpts).mask(el);
        return el;
      }

      // Stored, setValue, and assigned oversized amounts are preserved as incomplete
      const stored = mount(opts, "12345.67");
      assert.strictEqual(stored.value, "12345.67");
      assert.strictEqual(stored.inputmask.unmaskedvalue(), "12345.67");
      assert.false(stored.inputmask.isComplete());

      const im = Inputmask(opts).setValue("12345.67");
      assert.strictEqual(im.value, "12345.67");
      assert.false(im.isComplete());
      assert.strictEqual(
        im.setSelection(im.value.length, im.value.length).backspace().value,
        "1234.56"
      );
      assert.strictEqual(im.backspace().value, "123.45");
      assert.true(im.isComplete());

      // Whole-field and empty pastes cap digits to mask capacity
      const elPaste = mount(opts);
      elPaste.focus();
      elPaste.inputmask.engine.onFocus();
      elPaste.inputmask._valueSet(
        elPaste.inputmask.engine.getDisplayValue(),
        true
      );
      $(elPaste).paste("12345.67");
      assert.strictEqual(elPaste.value, "123.45");
      assert.strictEqual(elPaste.inputmask.unmaskedvalue(), "123.45");
      assert.true(elPaste.inputmask.isComplete());

      elPaste.inputmask.setValue("12.34");
      elPaste.select();
      $(elPaste).paste("98765.43");
      assert.strictEqual(elPaste.value, "987.65");
      elPaste.select();
      $(elPaste).paste("5");
      assert.strictEqual(elPaste.value, "5.00");

      elPaste.value = "12345.67";
      assert.strictEqual(elPaste.value, "12345.67");
      assert.false(elPaste.inputmask.isComplete());

      im.setValue("12345.67");
      im.setSelection(0, im.value.length).paste("12345.67");
      assert.strictEqual(im.value, "123.45");
      assert.true(im.isComplete());
      assert.strictEqual(
        Inputmask({ ...opts, mask: "$ 9,999.99 kg" }).paste("$ 12,345.67 kg")
          .value,
        "$ 1,234.56 kg"
      );
      assert.strictEqual(Inputmask(opts).paste("00012.34").value, "12.34");
      assert.strictEqual(Inputmask(opts).paste("999.995").value, "999.99");
      assert.strictEqual(
        Inputmask({ ...opts, mask: "9.9999" }).paste("123").value,
        "0.0123"
      );
      assert.strictEqual(
        im.setValue("12.34").setSelection(0, 1).paste("98765").value,
        "982.34"
      );

      // Partial paste on an oversized amount rolls back when no pasted digit fits
      const elOver = mount(opts, "1234.56");
      elOver.focus();
      $.caret(elOver, 2);
      $(elOver).paste("98");
      assert.strictEqual(elOver.value, "1234.56");
      assert.strictEqual(elOver.inputmask.unmaskedvalue(), "1234.56");
      assert.false(elOver.inputmask.isComplete());

      const imOver = Inputmask(opts).setValue("1234.56");
      assert.strictEqual(imOver.setSelection(2, 2).paste("98").value, "1234.56");
      assert.strictEqual(
        imOver.setSelection(1, 2).paste("98").value,
        "1234.56",
        "single selected digit is not deleted when none of the pasted digits fit"
      );
      assert.strictEqual(
        imOver.setSelection(1, 3).paste("98").value,
        "194.56",
        "two selected digits make room for one pasted digit"
      );

      // Partial paste parses the spliced text as one amount (clamping to max);
      // explicit masks still roll back when no integer digit fits
      const imMax = Inputmask({ alias: "numeric", max: 150 }).setValue("123");
      assert.strictEqual(imMax.setSelection(1, 2).paste("98").value, "150");
      const imAlpha = Inputmask({ alias: "numeric" }).setValue("123");
      assert.strictEqual(imAlpha.setSelection(1, 2).paste("ab").value, "13");
      assert.strictEqual(
        imAlpha.setValue("123").setSelection(0, 3).paste("ab").value,
        "123"
      );

      // Non-numericInput explicit mask preserves oversized stored amount and allows Backspace
      const imPlain = Inputmask({ alias: "numeric", mask: "999.99" }).setValue(
        "12345.67"
      );
      assert.strictEqual(imPlain.value, "12345.67");
      assert.false(imPlain.isComplete());
      assert.strictEqual(
        imPlain.setSelection(1, 2).paste("98").value,
        "12345.67"
      );
      assert.strictEqual(imPlain.setSelection(5, 5).backspace().value, "1234.67");
      assert.strictEqual(
        imPlain.setSelection(0, imPlain.value.length).paste("12345.67").value,
        "123.67"
      );
      assert.true(imPlain.isComplete());

      // Explicit numericInput keeps significant zero with empty placeholder & preserves scale
      const emptyPhOpts = {
          alias: "numeric",
          mask: "999.99 m2",
          numericInput: true,
          placeholder: ""
        },
        imEmptyPh = Inputmask(emptyPhOpts).input("5");
      assert.strictEqual(imEmptyPh.getValue(), "0.05 m2");
      assert.strictEqual(imEmptyPh.unmaskedvalue(), "0.05");
      assert.strictEqual(
        Inputmask.unmask(imEmptyPh.getValue(), emptyPhOpts),
        "0.05"
      );
      assert.strictEqual(
        Inputmask({
          alias: "numeric",
          numericInput: true,
          mask: "Rs. 9.999,9{3} kg",
          radixPoint: ","
        })
          .setValue("5")
          .getValue(),
        "Rs. 5,000 kg"
      );
    }
  );

  qunit.test(
    "multi-digit composition replacement keeps caret before decimals, deduplicates, and rounds integer amounts",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture");
      let seq = 0;

      function mountFocused(opts) {
        const el = document.createElement("input");
        el.type = "text";
        el.id = "ime-multi-" + ++seq;
        fixture.appendChild(el);
        Inputmask(opts).mask(el);
        el.focus();
        el.inputmask.engine.onFocus();
        el.inputmask._valueSet(el.inputmask.engine.getDisplayValue(), true);
        const pos = el.inputmask.engine.getInitialCaret();
        el.setSelectionRange(pos, pos);
        return el;
      }

      // 1. Multi-digit composition into empty currency keeps caret before ".00" and deduplicates
      {
        const el = mountFocused({ alias: "currency" });
        $(el).SendKey(keys.Process);
        $(el).input("012.00", 3, 3, "insertCompositionText", "12");
        assert.strictEqual(el.value, "12.00");
        assert.strictEqual(el.selectionStart, 2);
        if (!mobile) {
          $(el).input("1212.00", 4, 4, "insertText", "12");
          assert.strictEqual(el.value, "12.00");
          assert.strictEqual(el.inputmask.unmaskedvalue(), "12.00");
        }
      }

      // 2. Multi-digit composition replacing full currency selection keeps caret before ".00" and deduplicates
      {
        const el = mountFocused({ alias: "currency" });
        el.inputmask.setValue("34.56");
        el.select();
        $(el).SendKey(keys.Process);
        $(el).input("12", 2, 2, "insertCompositionText", "12");
        assert.strictEqual(el.value, "12.00");
        assert.strictEqual(el.selectionStart, 2);
        if (!mobile) {
          $(el).input("1212.00", 4, 4, "insertText", "12");
          assert.strictEqual(el.value, "12.00");
        }
      }

      // 3. Replacing a whole currency field with "1234" gives "1,234.00" (not "12.34")
      {
        const el = mountFocused({ alias: "currency" });
        el.inputmask.setValue("34.56");
        el.select();
        $(el).SendKey(keys.Process);
        $(el).input("1234", 4, 4, "insertCompositionText", "1234");
        assert.strictEqual(el.value, "1,234.00");
        assert.strictEqual(el.selectionStart, 5);
        if (!mobile) {
          $(el).input("1,2341234.00", 9, 9, "insertText", "1234");
          assert.strictEqual(el.value, "1,234.00");
        }

        el.inputmask.setValue("34.56");
        el.select();
        $(el).input("1234", 4, 4, "insertText", "1234");
        assert.strictEqual(el.value, "1,234.00");
        assert.strictEqual(el.selectionStart, 5);

        el.inputmask.setValue("34.56");
        el.select();
        $(el).paste("1234");
        assert.strictEqual(el.value, "1,234.00");
      }

      // 4. Multi-digit composition & partial insertText with decimals in integer fields round cleanly
      {
        const el = mountFocused({ alias: "integer", groupSeparator: "," });
        $(el).SendKey(keys.Process);
        $(el).input("01234.56", 8, 8, "insertCompositionText", "1234.56");
        assert.strictEqual(el.value, "1,235");
        assert.strictEqual(el.inputmask.unmaskedvalue(), "1235");

        const el2 = mountFocused({
          alias: "integer",
          prefix: "$",
          groupSeparator: ","
        });
        el2.inputmask.setValue("1234");
        $(el2).input("$1,56.78", 8, "insertText");
        assert.strictEqual(el2.value, "$157");
        assert.strictEqual(el2.inputmask.unmaskedvalue(), "157");
      }
    }
  );

  qunit.test(
    "selection edits across decimal point, partial pastes, and non-numeric select-all pastes",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture");
      let seq = 0;

      function mount(opts, val) {
        const el = document.createElement("input");
        el.type = "text";
        el.id = "sel-edit-" + ++seq;
        fixture.appendChild(el);
        Inputmask(opts).mask(el);
        el.focus();
        if (val !== undefined) el.inputmask.setValue(val);
        return el;
      }

      function dispatchCut(el, begin, end) {
        $.caret(el, begin, end);
        const ev = new Event("cut", { bubbles: true, cancelable: true });
        Object.defineProperty(ev, "clipboardData", {
          value: { setData() {} }
        });
        el.dispatchEvent(ev);
      }

      // 1. Typing over a selection containing the decimal point keeps the point
      const decOpts = { alias: "decimal", digits: 2, groupSeparator: "," };
      [
        ["1234.56", 4, 6, "9", "1,239.56"],
        ["1234.56", 0, 6, "9", "9.56"],
        ["1234.56", 5, 6, "9", "12,349.56"],
        ["1234.56", 4, 7, "9", "1,239.6"],
        ["1234.56", 5, 7, "9", "1,234.96"],
        ["1234.56", 0, 8, "9", "9"],
        ["-1234.56", 5, 7, "9", "-1,239.56"],
        ["-1234.56", 6, 8, "9", "-1,234.96"]
      ].forEach(function ([val, a, b, ch, expected]) {
        const el = mount(decOpts, val);
        $.caret(el, a, b);
        $(el).SendKey(ch);
        assert.strictEqual(
          el.value,
          expected,
          `decimal ${val} [${a},${b}] type ${ch}`
        );
      });

      const euOpts = {
        alias: "decimal",
        digits: 2,
        groupSeparator: ".",
        radixPoint: ","
      };
      {
        const el = mount(euOpts, "1234,56");
        $.caret(el, 4, 6);
        $(el).SendKey("9");
        assert.strictEqual(el.value, "1.239,56");

        el.inputmask.setValue("1234,56");
        $.caret(el, 5, 7);
        $(el).SendKey("9");
        assert.strictEqual(el.value, "1.234,96");
      }

      // 2. Deleting across decimal point with positive min/max keeps the point when joining would exceed max
      const boundOpts = { alias: "decimal", digits: 2, min: 10, max: 5000 };
      [
        ["Backspace", 3, 5, "123.56", "123.56"],
        ["Delete", 3, 5, "123.56", "123.56"],
        ["cut", 3, 5, "123.56", "123.56"],
        ["Backspace", 4, 5, "1234.56", "1234.56"],
        ["Delete", 4, 5, "1234.56", "1234.56"],
        ["Backspace", 4, 6, "1234.6", "1234.6"],
        ["Delete", 4, 6, "1234.6", "1234.6"],
        ["Delete", 4, 4, "1234.56", "1234.56"],
        ["Backspace", 5, 5, "1234.56", "1234.56"],
        ["cut", 3, 3, "1234.56", "1234.56"]
      ].forEach(function ([how, a, b, expected, afterBlur]) {
        const el = mount(boundOpts, "1234.56");
        if (how === "cut") {
          dispatchCut(el, a, b);
        } else {
          $.caret(el, a, b);
          $(el).SendKey(keys[how]);
        }
        assert.strictEqual(
          el.value,
          expected,
          `min/max [${a},${b}] ${how} focused`
        );
        $(el).trigger("blur");
        assert.strictEqual(
          el.value,
          afterBlur,
          `min/max [${a},${b}] ${how} blur`
        );
      });

      // Joining still works when the result stays within [min, max]
      {
        const el = mount(boundOpts, "12.5");
        $.caret(el, 2, 2);
        $(el).SendKey(keys.Delete);
        assert.strictEqual(el.value, "125");

        // Replacing all integer digits below positive min stays editable until blur
        el.inputmask.setValue("1234.56");
        $.caret(el, 0, 4);
        $(el).SendKey("9");
        assert.strictEqual(el.value, "9.56");
        $(el).trigger("blur");
        assert.strictEqual(el.value, "10");
      }

      // 3. Partial paste parses the spliced text as one amount
      [
        [{ alias: "currency" }, "1234.56", 1, 3, "9.8", "19.83"],
        [
          { alias: "currency", numericInput: true },
          "1234.56",
          2,
          8,
          "98",
          "198.00"
        ],
        [{ alias: "percentage" }, "34", 1, 1, "98", "100 %"],
        [euOpts, "1234,56", 1, 3, "9,8", "19,83"],
        [decOpts, "-1234.56", 0, 0, "98", "-981,234.56"],
        [decOpts, "-1234.56", 1, 4, "9.8", "-9.83"],
        [
          { alias: "decimal", digits: 2, prefix: "$ ", suffix: " m2" },
          "1234.56",
          3,
          5,
          "9.8",
          "$ 19.85 m2"
        ]
      ].forEach(function ([opts, val, a, b, clip, expected]) {
        const el = mount(opts, val);
        $.caret(el, a, b);
        $(el).paste(clip);
        assert.strictEqual(
          el.value,
          expected,
          `DOM paste ${clip} at [${a},${b}] in ${val}`
        );
        const im = Inputmask(opts).setValue(val);
        assert.strictEqual(
          im.setSelection(a, b).paste(clip).value,
          expected,
          `headless paste ${clip} at [${a},${b}] in ${val}`
        );
      });

      // 4. Select-all paste of non-numeric text keeps the value; empty paste clears
      [
        [{ alias: "currency" }, "1234.56", "1,234.56"],
        [{ alias: "currency", numericInput: true }, "1234.56", "1,234.56"],
        [decOpts, "-1234.56", "-1,234.56"],
        [{ alias: "percentage" }, "34", "34 %"],
        [{ alias: "integer", groupSeparator: "," }, "1234", "1,234"],
        [
          { alias: "decimal", digits: 2, prefix: "$ ", suffix: " m2" },
          "1234.56",
          "$ 1234.56 m2"
        ],
        [
          { alias: "currency", negationSymbol: { front: "(", back: ")" } },
          "-1234.56",
          "(1,234.56)"
        ]
      ].forEach(function ([opts, val, expected]) {
        const el = mount(opts, val);
        $.caret(el, 0, el.value.length);
        $(el).paste("abc");
        assert.strictEqual(el.value, expected, `select-all paste abc: ${expected}`);

        const im = Inputmask(opts).setValue(val);
        assert.strictEqual(
          im.setSelection(0, im.value.length).paste("abc").value,
          expected
        );
        assert.strictEqual(
          im.setSelection(0, im.value.length).paste("").unmaskedValue,
          ""
        );
      });

      // Typing "." into an empty currency field keeps it empty until a digit is entered
      {
        const el = mount({ alias: "currency" });
        $(el).SendKey(".");
        assert.strictEqual(el.inputmask._valueGet(true), "0.00");
        assert.strictEqual(el.value, "");
        assert.strictEqual(el.inputmask.unmaskedvalue(), "");
        $(el).trigger("blur");
        assert.strictEqual(el.inputmask._valueGet(true), "");
        assert.strictEqual(el.value, "");

        const el2 = mount({ alias: "currency" });
        $(el2).Type(".45");
        assert.strictEqual(el2.value, "0.45");
        assert.strictEqual(el2.inputmask.unmaskedvalue(), "0.45");
      }
    }
  );

  qunit.test(
    "numericInput: true forward Delete shifts remaining digits when integer part is non-zero",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture");
      let seq = 0;

      function mount(opts, val) {
        const el = document.createElement("input");
        el.type = "text";
        el.id = "fin-del-" + ++seq;
        fixture.appendChild(el);
        Inputmask(opts).mask(el);
        el.focus();
        if (val !== undefined) el.inputmask.setValue(val);
        return el;
      }

      const finOpts = { alias: "currency", numericInput: true };
      [
        [finOpts, "1234.56", 5, "123.46", "before radix"],
        [finOpts, "1234.56", 6, "123.46", "before 5"],
        [finOpts, "1234.56", 7, "123.45", "before 6"],
        [finOpts, "1234.56", 8, "1,234.56", "at end is no-op"],
        [finOpts, "1234.56", 0, "234.56", "before 1"],
        [finOpts, "0.55", 3, "0.50", "zero integer keeps 0.50"],
        [finOpts, "-12.34", 0, "12.34", "before minus removes sign"],
        [finOpts, "-12.34", 4, "-1.24", "negative before 3"],
        [finOpts, "-12.34", 5, "-1.23", "negative before 4"],
        [
          { ...finOpts, prefix: "$ ", suffix: " m2" },
          "1234.56",
          8,
          "$ 123.46 m2",
          "affixes before 5"
        ],
        [
          { ...finOpts, prefix: "$ ", suffix: " m2" },
          "1234.56",
          9,
          "$ 123.45 m2",
          "affixes before 6"
        ],
        [
          { ...finOpts, radixPoint: ",", groupSeparator: "." },
          "1234,56",
          6,
          "123,46",
          "comma radix before 5"
        ],
        [
          { ...finOpts, radixPoint: ",", groupSeparator: "." },
          "1234,56",
          7,
          "123,45",
          "comma radix before 6"
        ],
        [
          { ...finOpts, placeholder: "" },
          "1234.56",
          6,
          "123.46",
          "empty placeholder before 5"
        ]
      ].forEach(function ([opts, val, pos, expected, label]) {
        const el = mount(opts, val);
        $.caret(el, pos, pos);
        $(el).SendKey(keys.Delete);
        assert.strictEqual(el.value, expected, "DOM Delete " + label);

        const im = Inputmask(opts).setValue(val);
        assert.strictEqual(
          im.setSelection(pos, pos).delete("delete").value,
          expected,
          "headless Delete " + label
        );
      });

      // Typed 0.55 with caret before the last 5 also stays 0.50 on Delete
      const elTyped = mount(finOpts);
      $(elTyped).Type("55");
      assert.strictEqual(elTyped.value, "0.55");
      $.caret(elTyped, 3, 3);
      $(elTyped).SendKey(keys.Delete);
      assert.strictEqual(elTyped.value, "0.50");
    }
  );

  qunit.test(
    "typing or pasting in front of a stored or set 0 replaces the zero like an empty field",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture");
      let seq = 0;

      function mount(opts, initialVal, useSetValue) {
        const el = document.createElement("input");
        el.type = "text";
        el.id = "zero-front-" + ++seq;
        if (!useSetValue && initialVal !== undefined) {
          el.setAttribute("value", initialVal);
        }
        fixture.appendChild(el);
        Inputmask(opts).mask(el);
        el.focus();
        if (useSetValue && initialVal !== undefined) {
          el.inputmask.setValue(initialVal);
        }
        return el;
      }

      // Stored and set 0 across currency, integer, decimal, affixes, numericInput
      [
        [{ alias: "currency" }, "0", "1234.56", "1,234.56", "currency |0.00"],
        [
          { alias: "currency" },
          "0",
          "-1234.56",
          "-1,234.56",
          "currency |0.00 negative"
        ],
        [
          { alias: "currency", prefix: "$ ", suffix: " m2" },
          "0",
          "1234.56",
          "$ 1,234.56 m2",
          "currency affixes |0.00"
        ],
        [
          { alias: "currency", negationSymbol: { front: "(", back: ")" } },
          "0",
          "-1234.56",
          "(1,234.56)",
          "currency parens |0.00"
        ],
        [{ alias: "integer" }, "0", "12", "12", "integer |0"],
        [{ alias: "integer" }, "0", "-12", "-12", "integer |0 negative"],
        [{ alias: "decimal", digits: 2 }, "0", "12", "12", "decimal |0"],
        [{ alias: "decimal", digits: 2 }, "0", ".5", "0.5", "decimal |0 dot"],
        [
          { alias: "currency", numericInput: true },
          "0",
          "123456",
          "1,234.56",
          "currency numericInput |0.00"
        ],
        [
          { alias: "currency", numericInput: true },
          "0",
          "-123456",
          "-1,234.56",
          "currency numericInput |0.00 negative"
        ],
        [
          { alias: "integer", stripLeadingZeroes: false },
          "0",
          "12",
          "120",
          "stripLeadingZeroes:false keeps 0"
        ]
      ].forEach(function ([opts, initVal, typed, expected, label]) {
        [false, true].forEach(function (useSetValue) {
          const el = mount(opts, initVal, useSetValue);
          $.caret(el, 0, 0);
          $(el).Type(typed);
          assert.strictEqual(
            el.value,
            expected,
            `${label} (${useSetValue ? "setValue" : "stored"})`
          );
        });

        const im = Inputmask(opts).setValue(initVal);
        assert.strictEqual(
          im.setSelection(0, 0).input(typed).value,
          expected,
          `${label} (headless)`
        );
      });

      // Mobile / inputEventOnly path when cursor lands before stored 0
      {
        const el = mount({ alias: "currency", inputEventOnly: true }, "0", true);
        $.caret(el, 0, 0);
        $(el).Type("1234.56");
        assert.strictEqual(el.value, "1,234.56", "inputEventOnly |0.00");

        const elNeg = mount(
          { alias: "currency", inputEventOnly: true },
          "0",
          true
        );
        $.caret(elNeg, 0, 0);
        $(elNeg).Type("-1234.56");
        assert.strictEqual(
          elNeg.value,
          "-1,234.56",
          "inputEventOnly |0.00 negative"
        );
      }

      // Pasting in front of stored 0 also replaces the zero
      [
        [{ alias: "currency" }, "0", "12", "12.00"],
        [{ alias: "currency" }, "0", "-1234.56", "-1,234.56"],
        [{ alias: "integer" }, "0", "12", "12"],
        [{ alias: "decimal", digits: 2, nullable: false }, "0", "98", "98"],
        [{ alias: "currency" }, "0", "abc", "0.00"]
      ].forEach(function ([opts, initVal, clip, expected]) {
        const el = mount(opts, initVal, true);
        $.caret(el, 0, 0);
        $(el).paste(clip);
        assert.strictEqual(el.value, expected, `paste ${clip} at |${initVal}`);
      });

      // Non-zero fractional values keep existing digit when typing before 0
      const elHalf = mount(
        { alias: "decimal", digits: 2, digitsOptional: false },
        "0.5",
        true
      );
      $.caret(elHalf, 0, 0);
      $(elHalf).SendKey("5");
      assert.strictEqual(elHalf.value, "50.50");
    }
  );

  qunit.test(
    "Samsung Android keyboard stale composition over existing text inserts only the last character",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture");
      let seq = 0;

      function mount(opts, val) {
        const el = document.createElement("input");
        el.type = "text";
        el.id = "samsung-ime-" + ++seq;
        fixture.appendChild(el);
        Inputmask(opts).mask(el);
        el.focus();
        el.inputmask.engine.onFocus();
        if (val !== undefined) el.inputmask.setValue(val);
        el.inputmask._valueSet(el.inputmask.engine.getDisplayValue(), true);
        return el;
      }

      function dispatchComp(el, type, data) {
        const ev = new CompositionEvent(type, {
          bubbles: true,
          cancelable: true,
          data
        });
        el.dispatchEvent(ev);
      }

      function replaySamsungStep(el, cursor, replaced, sent, rawField) {
        el.setSelectionRange(cursor, cursor);
        dispatchComp(el, "compositionstart", "");
        dispatchComp(el, "compositionupdate", replaced);
        const kd = new KeyboardEvent("keydown", {
          key: "Unidentified",
          bubbles: true,
          cancelable: true
        });
        Object.defineProperty(kd, "keyCode", { value: 229 });
        Object.defineProperty(kd, "isComposing", { value: true });
        el.dispatchEvent(kd);
        dispatchComp(el, "compositionupdate", sent);
        const bi = new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "insertCompositionText",
          data: sent
        });
        el.dispatchEvent(bi);
        const afterCaret = rawField.indexOf(sent) + sent.length;
        $(el).input(rawField, afterCaret, afterCaret, "insertCompositionText", sent);
      }

      // Recorded steps 1-5 from Galaxy A57 / Chrome 159 with Samsung keyboard
      [
        [
          { alias: "currency", inputmode: "text" },
          "-1",
          2,
          "-1.",
          "0-12",
          "0-1200",
          "-12.00",
          3,
          "step 1: currency -1.00"
        ],
        [
          { alias: "currency", inputmode: "text" },
          "1234.5",
          7,
          "1,234.5",
          "02341.56",
          "02341.560",
          "1,234.56",
          8,
          "step 2: currency 1,234.50"
        ],
        [
          { alias: "decimal", digits: 2, inputmode: "text" },
          "-1",
          2,
          "-1",
          "0-12",
          "0-12",
          "-12",
          3,
          "step 3: decimal -1"
        ],
        [
          { alias: "currency", numericInput: true, inputmode: "text" },
          "-0.01",
          5,
          "-0.01",
          "0.00-12",
          "0.00-12",
          "-0.12",
          5,
          "step 4: currency numericInput -0.01"
        ],
        [
          { alias: "currency", prefix: "$ ", inputmode: "text" },
          "-1",
          4,
          " 1.",
          "0-12",
          "-$0-1200",
          "-$ 12.00",
          5,
          "step 5: currency prefix '$ ' -$ 1.00"
        ]
      ].forEach(function ([
        opts,
        initVal,
        cursor,
        replaced,
        sent,
        rawField,
        expected,
        expectedCaret,
        label
      ]) {
        const el = mount(opts, initVal);
        replaySamsungStep(el, cursor, replaced, sent, rawField);
        assert.strictEqual(el.value, expected, label + " value");
        assert.strictEqual(el.selectionStart, expectedCaret, label + " caret");
      });

      // Clean Android re-composition whose text begins with the existing span still appends cleanly
      {
        const el = mount({ alias: "currency", inputmode: "text" }, "1");
        replaySamsungStep(el, 1, "1", "12", "12.00");
        assert.strictEqual(el.value, "12.00", "clean prefix re-composition");
        assert.strictEqual(el.selectionStart, 2, "clean re-composition caret");
      }

      // Backspace shortening an existing composing span is not misread as typing a character
      {
        const el = mount({ alias: "decimal", digits: 2, inputmode: "text" }, "-12");
        replaySamsungStep(el, 3, "-12", "-1", "-1");
        assert.strictEqual(el.value, "-1", "prefix-shortening backspace");
      }

      // Whole-field replacement with a selection is not truncated to one character
      {
        const el = mount({ alias: "currency", inputmode: "text" }, "34.56");
        el.setSelectionRange(0, el.value.length);
        dispatchComp(el, "compositionstart", "34.56");
        dispatchComp(el, "compositionupdate", "1234");
        $(el).input("1234", 4, 4, "insertCompositionText", "1234");
        assert.strictEqual(
          el.value,
          "1,234.00",
          "select-all composition replacement still inserts full amount"
        );
      }

      // Pasting still works after a composition ends
      {
        const el = mount({ alias: "currency", inputmode: "text" }, "-1");
        replaySamsungStep(el, 2, "-1.", "0-12", "0-1200");
        assert.strictEqual(el.value, "-12.00");
        el.setSelectionRange(0, el.value.length);
        $(el).paste("987.65");
        assert.strictEqual(el.value, "987.65");
      }
    }
  );

  qunit.test(
    "numeric aliases with an empty mask stay normal number fields",
    function (assert) {
      const fixture = document.getElementById("qunit-fixture");
      ["", null].forEach(function (mask) {
        const label = "mask " + JSON.stringify(mask),
          opts = { alias: "decimal", mask, clearIncomplete: true };
        fixture.innerHTML = '<input type="text" id="testmask" />';
        const testmask = document.getElementById("testmask");
        Inputmask(opts).mask(testmask);
        testmask.focus();
        $(testmask).Type("-12.5");
        assert.equal(testmask.value, "-12.5", label + " typed");
        assert.ok(testmask.inputmask.isComplete(), label + " complete");
        testmask.blur();
        assert.equal(testmask.value, "-12.5", label + " kept on blur");
        assert.ok(Inputmask.isValid("-12.5", opts), label + " isValid");
      });
    }
  );

  qunit.test(
    "numericInput with an empty placeholder: deleting the only typed digit empties the field",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask");
      Inputmask({
        alias: "decimal",
        numericInput: true,
        digits: 2,
        placeholder: ""
      }).mask(testmask);
      testmask.focus();
      $(testmask).Type("2");
      assert.equal(testmask.value, ".02");
      $(testmask).SendKey(keys.Backspace);
      assert.equal(testmask.value, "");
      testmask.blur();
      assert.equal(testmask.value, "", "left");
      assert.equal(testmask.inputmask.unmaskedvalue(), "");
    }
  );

  qunit.test(
    "numericInput with an empty placeholder: deleting the 2 of a typed 20 keeps the 0",
    function (assert) {
      const im = Inputmask({
        alias: "decimal",
        numericInput: true,
        digits: 2,
        placeholder: ""
      }).input("20");
      assert.equal(im.value, ".20");
      assert.equal(im.setSelection(1).delete("delete").value, ".0");
    }
  );

  ["-", "."].forEach(function (key) {
    qunit.test(
      `numericInput in overwrite mode: a rejected ${key} does not move the caret`,
      function (assert) {
        const im = Inputmask({
          alias: "decimal",
          numericInput: true,
          insertMode: false,
          allowMinus: false
        })
          .setValue("12.34")
          .setSelection(3, 4);
        assert.equal(im.input(key).input("5").value, "12.54");
      }
    );
  });

  // JavaScript writes 0.0000005 as "5e-7", and jQuery, React and attributes
  // pass a number on as text.
  [
    ["5e-7", "0.0000005", { alias: "decimal" }],
    ["-1.5e-7", "-0.00000015", { alias: "decimal" }],
    ["1e+21", "1,000,000,000,000,000,000,000", { alias: "integer" }],
    ["1.5e-7", "0,00000015", { alias: "decimal", radixPoint: "," }],
    ["1,5e-7", "0,00000015", { alias: "decimal", radixPoint: "," }],
    ["5e-7", "0.00", { alias: "currency" }],
    ["5e-7", "0.00", { alias: "decimal", digits: 2 }],
    ["1.5e3", "1500", { alias: "decimal", digits: 2 }],
    ["5e-7", "$ 0.0000005", { alias: "decimal", prefix: "$ " }],
    ["1.25e3", "1250", { alias: "decimal", inputType: "number" }],
    ["1e5", "1e5", { alias: "decimal", suffix: "e5" }]
  ].forEach(function ([value, expected, options]) {
    qunit.test(
      `a value with an exponent: ${value} is shown as ${expected}, ${JSON.stringify(options)}`,
      function (assert) {
        const opts = { groupSeparator: "", ...options };
        if (options.alias === "integer") opts.groupSeparator = ",";
        document.getElementById("qunit-fixture").innerHTML =
          `<input type="text" id="testmask" value="${value}" />`;
        const testmask = document.getElementById("testmask");
        Inputmask(opts).mask(testmask);
        assert.equal(testmask.value, expected, "initial value");
        testmask.value = "";
        testmask.value = value;
        assert.equal(testmask.value, expected, "assigned value");
        if (!options.suffix) {
          assert.equal(Inputmask.format(value, opts), expected, "format()");
        }
      }
    );
  });

  [
    [".23", "0.23h", { alias: "decimal", suffix: "h" }],
    ["-.5", "-0.5", { alias: "decimal" }],
    [".5", "0.50", { alias: "currency" }],
    [".23", "0.23", { alias: "decimal", jitMasking: true }]
  ].forEach(function ([keys, expected, options]) {
    testAfterFocus(
      `placeholder: "" - ${keys} becomes ${expected} when the field is left, ${JSON.stringify(options)}`,
      { ...options, placeholder: "" },
      function (input, assert) {
        $(input).Type(keys);
        input.blur();
        assert.equal(input.value, expected);
      }
    );
  });

  [
    ["0.12", "-4.56", "-4.56", "-4.56", {}],
    ["-125", "-4", "-4", "-4", {}],
    ["125", "-4", "-4", "-4", {}],
    ["-1234.5", "-4", "-$ 4.00", "-4.00", { alias: "currency", prefix: "$ " }],
    ["-125", "-4", "(4)", "(4)", { negationSymbol: { front: "(", back: ")" } }],
    ["1.25", "-456", "-4.56", "-4.56", { digits: 2, numericInput: true }],
    ["-125", "-4", "-4", "-4", { jitMasking: true }]
  ].forEach(function ([value, keys, expected, unmasked, options]) {
    qunit.test(
      `type ${keys} over the selected ${value}, ${JSON.stringify(options)}`,
      function (assert) {
        const im = Inputmask({ alias: "decimal", ...options }).setValue(value);
        im.setSelection(0, im.getValue().length).input(keys);
        assert.equal(im.getValue(), expected);
        assert.equal(im.unmaskedvalue(), unmasked);
      }
    );
  });

  qunit.test("type a minus over a part of the number", function (assert) {
    const type = (value, begin, end, options) =>
      Inputmask({ alias: "decimal", groupSeparator: ",", ...options })
        .setValue(value)
        .setSelection(begin, end)
        .input("-")
        .getValue();
    assert.equal(type("-125", 1, 4), "-", "all digits: a new number starts");
    assert.equal(type("1234.5", 2, 5), "-1.5", "the selected digits go");
    assert.equal(type("-125", 0, 1), "-125", "the minus is replaced by itself");
    assert.equal(
      type("-125", 0, 1, { negationSymbol: { front: "(", back: ")" } }),
      "(125)",
      "and so is one of two signs"
    );
    assert.equal(
      type("125", 0, 3, { allowMinus: false }),
      "125",
      "a minus that isn't allowed changes nothing"
    );
  });

  qunit.test("unmask a value with an exponent", function (assert) {
    const unmask = (value, options) =>
      Inputmask.unmask(value, { alias: "decimal", ...options });
    assert.equal(unmask("5e-7"), "0.0000005");
    assert.equal(unmask("-1.5E+3"), "-1500");
    assert.equal(unmask("1.5e-7", { radixPoint: "," }), "0,00000015");
    assert.equal(unmask("1e5", { suffix: "e5" }), "1", "the suffix isn't one");
  });

  qunit.test(
    'numericInput with placeholder "": the first digits are the last decimals',
    function (assert) {
      const options = {
        alias: "decimal",
        numericInput: true,
        digits: 2,
        placeholder: ""
      };
      [
        ["2", ".02", "0.02"],
        ["23", ".23", "0.23"],
        ["05", ".05", "0.05"],
        ["234", "2.34", "2.34"]
      ].forEach(([keys, typed, left]) => {
        const im = Inputmask(options).input(keys);
        assert.equal(im.getValue(), typed, `type ${keys}`);
        assert.equal(im.engine.onBlur().value, left, "leave the field");
        assert.true(Inputmask.isValid(left, options));
      });
    }
  );

  qunit.test(
    'digits "2,4": the unmasked value has its decimal point while typing',
    function (assert) {
      const im = Inputmask({ alias: "decimal", digits: "2,4" }).input("496");
      assert.equal(im.getValue(), "496.00");
      assert.equal(im.unmaskedvalue(), "496.00");
    }
  );
}
