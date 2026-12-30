import { keys } from "../lib/core/keycode";

export default function (qunit, Inputmask) {
  var $ = Inputmask.dependencyLib;
  qunit.module("Alternations");

  qunit.test(
    "branch-specific static mismatch selects matching alternative",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append(
        '<input type="text" id="fixedline" /><input type="text" id="mobile" />'
      );
      var fixedline = document.getElementById("fixedline"),
        mobile = document.getElementById("mobile"),
        options = {
          mask: ["+32 45Z ZZ ZZ ZZ", "+32 4 2ZZ ZZ ZZ"],
          keepStatic: false,
          usePrototypeDefinitions: false,
          definitions: { Z: { validator: "[0-9]" } }
        };

      Inputmask(options).mask(fixedline);
      $("#fixedline").Type("42123456");
      assert.equal(
        fixedline.inputmask._valueGet(),
        "+32 4 212 34 56",
        "The fixed-line branch should match the typed second digit"
      );

      Inputmask(options).mask(mobile);
      $("#mobile").Type("450001234");
      assert.equal(
        mobile.inputmask._valueGet(),
        "+32 450 00 12 34",
        "The mobile branch should remain selectable"
      );
    }
  );

  qunit.test(
    "typed digits aren't lost in the fixed text when the mask switches to another alternative",
    function (assert) {
      const Z = { Z: { validator: "[0-9]" } },
        nl = ["+31 6 99999999", "+31 99 9999999"],
        ch = ["+41 99 999 99 99", "+44 9999 999999"],
        ua = ["+380 99 999 99 99", "+375 99 999 99 99"],
        short = ["+380 99 999", "+48 999 999"],
        dash = { mask: "9-9(aa|99)", keepStatic: true };

      [
        [{ mask: nl }, "131998553", "+31 13 1998553"],
        [{ mask: nl }, "319987654", "+31 31 9987654"],
        [{ mask: nl }, "31123456789", "+31 12 3456789"],
        [{ mask: ["12-99", "12-999"] }, "123", "12-123"],
        [{ mask: ["12-99", "12-999"] }, "134", "12-134"],
        [{ mask: ["99-12-9", "99-12-99"] }, "3014", "30-12-14"],
        [{ mask: ["19-199", "29-199", "39-1999"], keepStatic: 0 }, "26112", "26-112"],
        [{ mask: ["+32 45Z ZZ ZZ ZZ", "+32 4 2ZZ ZZ ZZ"], keepStatic: false, definitions: Z }, "2123456", "+32 4 212 34 56"],
        [{ mask: ["+32 2 999 99 99", "+32 47Z ZZ ZZ ZZ"], definitions: Z }, "+32 2 789 42 73", "+32 2 789 42 73"],
        [{ mask: ["+1 (999) 999-9999", "+44 9999 999999"] }, "449457150578", "+44 9457 150578"],
        [{ mask: ch }, "449457150578", "+44 9457 150578"],
        [{ mask: ch }, "41791234567", "+41 79 123 45 67"],
        [{ mask: ua }, "375291234567", "+375 29 123 45 67"],
        [{ mask: ua }, (im) => im.setSelection(2, 2).input("75291234567"), "+375 29 123 45 67"],
        [{ mask: ua }, "391234567", "+380 39 123 45 67"],
        [{ mask: ["+420 999 999 999", "+421 999 999 999"] }, "421905123456", "+421 905 123 456"],
        [{ mask: ["+380 (99) 999-99-99", "+48 999 999 999"] }, "380307204167", "+380 (30) 720-41-67"],
        [{ mask: ["12-99", "13.99"], jitMasking: true }, "13.45", "13.45"],
        [{ mask: ["99-1-9", "99.2.9"], jitMasking: true }, "3812", "38-1-2"],
        [{ mask: ["1.99", "1-999"], jitMasking: true }, (im) => im.input("12").backspace().input("2"), "1.12"],
        [{ alias: "ip", mask: ["10.0.2.9", "10.0.2.99", "10.0.i.99"] }, "24", "10.0.2.24"],
        [{ alias: "ip", mask: ["10.1.1.9", "10.1.1.99", "10.1.1.199"], keepStatic: 2 }, "10.1.1.13", "10.1.1.13"],
        [{ mask: ["-a", "-299", "-(99){1|0}"] }, (im) => im.input("2").setSelection(1, 1).input("7"), "-272"],
        [{ regex: "\\d-\\d\\d|\\d[-+]\\d", keepStatic: true }, "1-2", "1-2", "1-2"],
        [{ mask: ["/99", "//9"] }, "//2", "//2"],
        [dash, (im) => im.input("1-").backspace(), "_-___", ""],
        [dash, "1-2ab", "1-2ab", "12ab"],
        [{ mask: short }, (im) => im.input("84 ").backspace(), "+380 84 ___", "84"],
        [{ mask: short, keepStatic: true }, "84 816", "+380 84 816", "84816"],
        [{ mask: short, keepStatic: true }, " 84 816", "+380 84 816", "84816"],
        [{ mask: short, keepStatic: false }, " 84 816", "+380 84 816", "384816"],
        [{ mask: short }, "84  816", "+380 84 816", "84816"],
        [{ mask: ["+1 999-9999", "+1 (999) 999-9999"] }, "12125550123", "+1 (212) 555-0123"],
        [{ mask: ["+31 6 99999999", "+31 30 9999999"] }, "301234567", "+31 30 1234567"],
        [{ mask: ["+44 9999 999999", "+45 99-99-99-99"] }, "4512-34-56-78", "+45 12-34-56-78"],
        [{ mask: ["8 999 99", "+7 999 99"] }, "+740540", "+7 405 40"],
        [{ mask: ["+33 9 99 99 99 99", "+32 999 99 99 99"] }, "+32 475 12 34 56", "+32 475 12 34 56"],
        [{ mask: ["+351 999 999 999", "+34 999 999 999"] }, "+34 612 345 678", "+34 612 345 678"],
        [
          { mask: ["+380 99 999 99 99", "+48 999 999 999", "+375 99 999 99 99"] },
          (im) => im.setSelection(2, 2).input("75291234567"),
          "+375 29 123 45 67"
        ],
        [
          { mask: ["+44 9999 999999", "+41 99 999 99 99"] },
          (im) => im.setSelection(2, 2).input("47911123456").backspace().input("6"),
          "+44 7911 123456"
        ],
        [{ mask: ["US-9999", "UK-9999"] }, (im) => im.setSelection(1, 1).input("K1234"), "UK-1234"],
        [{ mask: ["INV-US-9999", "INV-UK-9999"] }, "UK1234", "INV-UK-1234"]
      ].forEach(([options, input, expected, unmasked]) => {
        const im = new Inputmask(options);
        if (typeof input === "string") im.input(input);
        else input(im);
        assert.equal(im.getValue(), expected, String(input));
        if (unmasked !== undefined)
          assert.equal(im.unmaskedvalue(), unmasked, String(input));
      });
    }
  );

  qunit.test('"9{1,2}C|S A{1,3} 9{4}" - ankitajain32', function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("9{1,2}C|S A{1,3} 9{4}").mask(testmask);
    $("#testmask").Type("12Cabc1234");
    assert.equal(
      testmask.inputmask._valueGet(),
      "12C ABC 1234",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test(
    '"9{1,2}C|S A{1,3} 9{4}" replace C with S - ankitajain32',
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("9{1,2}C|S A{1,3} 9{4}").mask(testmask);
      $("#testmask").Type("12Cabc1234");
      $.caret(testmask, 2, 3);
      $("#testmask").Type("S");
      assert.equal(
        testmask.inputmask._valueGet(),
        "12S ABC 1234",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );

  qunit.test("nested alternations 1", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("0<2)##-##-##>|<3<4)#-##-##>|<5)#-##-##>|<6)#-##-##>>", {
      groupmarker: ["<", ">"]
    }).mask(testmask);

    $("#testmask").Type("02121212");

    assert.equal(
      testmask.inputmask._valueGet(),
      "02)12-12-12",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("nested alternations 2", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("0<2)##-##-##>|<3<4)#-##-##>|<5)#-##-##>|<6)#-##-##>>", {
      groupmarker: ["<", ">"]
    }).mask(testmask);

    $("#testmask").input("03411212");

    assert.equal(
      testmask.inputmask._valueGet(),
      "034)1-12-12",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("nested alternations 3", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("0<2)##-##-##>|<3<4)#-##-##>|<5)#-##-##>|<6)#-##-##>>", {
      groupmarker: ["<", ">"]
    }).mask(testmask);

    $("#testmask").input("03511212");

    assert.equal(
      testmask.inputmask._valueGet(),
      "035)1-12-12",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("nested alternations 4", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("0<2)##-##-##>|<3<4)#-##-##>|<5)#-##-##>|<6)#-##-##>>", {
      groupmarker: ["<", ">"]
    }).mask(testmask);

    $("#testmask").input("03611212");

    assert.equal(
      testmask.inputmask._valueGet(),
      "036)1-12-12",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("alternations W|XY|Z", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("W|XY|Z").mask(testmask);

    $("#testmask").Type("WZ");

    assert.equal(
      testmask.inputmask._valueGet(),
      "WZ",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("alternations (W)|(X)(Y)|(Z)", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(W)|(X)(Y)|(Z)").mask(testmask);

    $("#testmask").Type("WZ");

    assert.equal(
      testmask.inputmask._valueGet(),
      "WZ",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test(
    "alternations (9{1,3}|SE|NE|SW|NW)-9{1,3} - yesman85",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("(9{1,3}|SE|NE|SW|NW)-9{1,3}").mask(testmask);

      $("#testmask").Type("(NE123");

      assert.equal(
        testmask.inputmask._valueGet(),
        "NE-123",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );

  qunit.test("((S))", function (assert) {
    var done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("((S))").mask(testmask);
    testmask.focus();
    setTimeout(function () {
      assert.equal(
        testmask.inputmask._valueGet(),
        "((S))",
        "Result " + testmask.inputmask._valueGet()
      );
      done();
    }, 0);
  });
  qunit.test("((S)", function (assert) {
    var done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("((S)").mask(testmask);
    testmask.focus();
    setTimeout(function () {
      assert.equal(
        testmask.inputmask._valueGet(),
        "((S)",
        "Result " + testmask.inputmask._valueGet()
      );
      done();
    }, 0);
  });

  qunit.test("+371-99-999-999 - artemkaint", function (assert) {
    var done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask(
      [
        "+371-99-999-999",
        "+370(999)99-999",
        "+375(99)999-99-99",
        "+374-99-999-999",
        "+380(99)999-99-99",
        "+358(999)999-99-99",
        "+373-9999-9999",
        "+381-99-999-9999"
      ],
      {
        keepStatic: false
      }
    ).mask(testmask);
    testmask.focus();
    setTimeout(function () {
      $("#testmask").Type("7112123123");
      assert.equal(
        testmask.inputmask._valueGet(),
        "+371-12-123-123",
        "Result " + testmask.inputmask._valueGet()
      );
      done();
    }, 0);
  });
  qunit.test("+374-99-999-999 - artemkaint", function (assert) {
    var done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask(
      [
        "+371-99-999-999",
        "+370(999)99-999",
        "+375(99)999-99-99",
        "+374-99-999-999",
        "+380(99)999-99-99",
        "+358(999)999-99-99",
        "+373-9999-9999",
        "+381-99-999-9999"
      ],
      {
        keepStatic: false
      }
    ).mask(testmask);
    testmask.focus();
    setTimeout(function () {
      $("#testmask").Type("7412123123");
      assert.equal(
        testmask.inputmask._valueGet(),
        "+374-12-123-123",
        "Result " + testmask.inputmask._valueGet()
      );
      done();
    }, 0);
  });

  qunit.test("+358(999)999-99-99, - artemkaint", function (assert) {
    var done = assert.async(),
      $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask(
      [
        "+371-99-999-999",
        "+370(999)99-999",
        "+375(99)999-99-99",
        "+374-99-999-999",
        "+380(99)999-99-99",
        "+358(999)999-99-99",
        "+373-9999-9999",
        "+381-99-999-9999"
      ],
      {
        keepStatic: false
      }
    ).mask(testmask);
    testmask.focus();
    setTimeout(function () {
      $("#testmask").Type("51231231212");
      assert.equal(
        testmask.inputmask._valueGet(),
        "+358(123)123-12-12",
        "Result " + testmask.inputmask._valueGet()
      );
      done();
    }, 0);
  });

  qunit.test("(9)|(a9) - type 1 - ivaninDarpatov", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(9)|(a9)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("12");
    assert.equal(
      testmask.inputmask._valueGet(),
      "1",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("(9)|(a9) - type a1 - ivaninDarpatov", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(9)|(a9)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("a1");
    assert.equal(
      testmask.inputmask._valueGet(),
      "a1",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("(999)|(0aa) - type 0ab - ivaninDarpatov", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(999)|(0aa)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("0ab");
    assert.equal(
      testmask.inputmask._valueGet(),
      "0ab",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("(999)|(0aa) - type 1ab - ivaninDarpatov", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(999)|(0aa)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("1ab");
    assert.equal(
      testmask.inputmask._valueGet(),
      "1__",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test(
    "(9)|(09)|(19)|(2f) - type 41 - ivaninDarpatov",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("(9)|(09)|(19)|(2f)", {
        definitions: {
          f: { validator: "[0-3]" }
        }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("41");
      assert.equal(
        testmask.inputmask._valueGet(),
        "4",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );

  qunit.test(
    "(9)|(09)|(19)|(2f) - type 01 - ivaninDarpatov",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("(9)|(09)|(19)|(2f)", {
        definitions: {
          f: { validator: "[0-3]" }
        }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("01");
      assert.equal(
        testmask.inputmask._valueGet(),
        "01",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );
  qunit.test(
    "(9)|(09)|(19)|(2f) - type 11 - ivaninDarpatov",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("(9)|(09)|(19)|(2f)", {
        definitions: {
          f: { validator: "[0-3]" }
        }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("11");
      assert.equal(
        testmask.inputmask._valueGet(),
        "11",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );

  qunit.test(
    "(9)|(09)|(19)|(2f) - type 23 - ivaninDarpatov",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("(9)|(09)|(19)|(2f)", {
        definitions: {
          f: { validator: "[0-3]" }
        }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("23");
      assert.equal(
        testmask.inputmask._valueGet(),
        "23",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );

  qunit.test("(9|09|19|2f) - type 24 - ivaninDarpatov", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(9|09|19|2f)", {
      definitions: {
        f: { validator: "[0-3]" }
      }
    }).mask(testmask);
    testmask.focus();
    $("#testmask").Type("24");
    assert.equal(
      testmask.inputmask._valueGet(),
      "2",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("(1|2|3)/(4|5)", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(1|2|3)/(4|5)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("34");
    assert.equal(
      testmask.inputmask._valueGet(),
      "3/4",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("(99)|(*a)", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(99)|(*a)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("12");
    assert.equal(
      testmask.inputmask._valueGet(),
      "12",
      "Result " + testmask.inputmask._valueGet()
    );
  });
  qunit.test("(99)|(*a)", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(99)|(*a)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("1a");
    assert.equal(
      testmask.inputmask._valueGet(),
      "1a",
      "Result " + testmask.inputmask._valueGet()
    );
  });
  qunit.test("(99)|(*a)", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(99)|(*a)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("ab");
    assert.equal(
      testmask.inputmask._valueGet(),
      "ab",
      "Result " + testmask.inputmask._valueGet()
    );
  });
  qunit.test("(99)|(*a)", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("(99)|(*a)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("a2");
    assert.equal(
      testmask.inputmask._valueGet(),
      "a_",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test('regex: "([0-9]{2})|([a-z0-9][a-z])"', function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask({ regex: "([0-9]{2})|([a-z0-9][a-z])" }).mask(testmask);
    testmask.focus();
    $("#testmask").Type("a2");
    assert.equal(
      testmask.inputmask._valueGet(),
      "a_",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("9|(9a)", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("9|(9a)").mask(testmask);
    testmask.focus();
    $("#testmask").Type("1");
    assert.equal(
      testmask.inputmask._valueGet(),
      "1",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test("([0]9)|(19)|(2f) - type 26 - ivaninDarpatov", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("([0]9)|(19)|(2f)", {
      definitions: {
        f: { validator: "[0-3]" }
      }
    }).mask(testmask);
    testmask.focus();
    $("#testmask").Type("26");
    assert.equal(
      testmask.inputmask._valueGet(),
      "2",
      "Result " + testmask.inputmask._valueGet()
    );
  });

  qunit.test(
    "(0{0,1}9)|(19)|(2f) - type 26 - ivaninDarpatov",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("(0{0,1}9)|(19)|(2f)", {
        definitions: {
          f: { validator: "[0-3]" }
        }
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("26");
      assert.equal(
        testmask.inputmask._valueGet(),
        "2",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );

  qunit.test(
    "+(1|\\90|221) (999) 999 99-99 - type 1 - tcagkansokmen",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("+(1|\\90|221) (999) 999 99-99").mask(testmask);
      testmask.focus();
      $("#testmask").Type("1");
      assert.equal(
        testmask.inputmask._valueGet(),
        "+1 (___) ___ __-__",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );
  qunit.test(
    "+(1|\\90|221) (999) 999 99-99 - type 9 - tcagkansokmen",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("+(1|\\90|221) (999) 999 99-99").mask(testmask);
      testmask.focus();
      $("#testmask").Type("9");
      assert.equal(
        testmask.inputmask._valueGet(),
        "+90 (___) ___ __-__",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );
  qunit.test(
    "+(1|\\90|221) (999) 999 99-99 - type 2 - tcagkansokmen",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask("+(1|\\90|221) (999) 999 99-99").mask(testmask);
      testmask.focus();
      $("#testmask").Type("2");
      assert.equal(
        testmask.inputmask._valueGet(),
        "+221 (___) ___ __-__",
        "Result " + testmask.inputmask._valueGet()
      );
    }
  );

  qunit.test("+(9| ){0,15} - #2125", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");

    Inputmask("+(9| ){0,15}").mask(testmask);
    testmask.focus();
    $("#testmask").Type("123 456");
    assert.equal(testmask.value, "+123 456", "Result " + testmask.value);
  });

  qunit.test(
    "Problems with deleting static chars in alternator mask type b - #2648",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask({
        mask: ["BE9{2} 9{3} 9", "\\AT9{2} 9{2} 9{2}"],
        casing: "upper",
        keepStatic: false
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("at121212");
      $.caret(testmask, 2);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").Type("b");
      assert.equal(testmask.value, "BE12 121 2", "Result " + testmask.value);
    }
  );

  qunit.test(
    "Problems with deleting static chars in alternator mask type b - #2648",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask({
        mask: [
          "DK9{2} 9{4} 9{4} 9{4} 9{2}",
          "DE9{2} 9{4} 9{2}",
          "\\AT9{2} 9{4} 9{4}"
        ],
        casing: "upper",
        keepStatic: false
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("at1212341234");
      $.caret(testmask, 2);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").Type("dk");
      assert.equal(
        testmask.value,
        "DK12 1234 1234 ____ __",
        "Result " + testmask.value
      );
    }
  );

  qunit.test(
    "Problems with deleting static chars in alternator mask type a - #2648",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask({
        mask: ["BE9{2} 9{3} 9", "\\AT9{2} 9{2} 9{2}"],
        casing: "upper",
        keepStatic: false
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("at121212");
      $.caret(testmask, 2);
      $("#testmask").SendKey(keys.Backspace);
      $("#testmask").Type("a");
      assert.equal(testmask.value, "AT12 12 12", "Result " + testmask.value);
    }
  );

  qunit.test(
    "Problems with deleting static chars in alternator mask delete a - #2648",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask({
        mask: ["B9", "\\A9 9{1}"],
        casing: "upper",
        keepStatic: false
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("a12");
      $.caret(testmask, 1);
      $("#testmask").SendKey(keys.Backspace);
      assert.equal(testmask.value, "_1 2", "Result " + testmask.value);
    }
  );

  qunit.test(
    "Optional parts not working as expected - type 123456789 - #2710",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask({
        mask: "*-******[-**]",
        clearIncomplete: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("123456789");
      testmask.blur();
      assert.equal(testmask.value, "1-234567-89", "Result " + testmask.value);
    }
  );

  qunit.test(
    "Optional parts not working as expected - type 1234567 - #2710",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask({
        mask: "*-******[-**]",
        clearIncomplete: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("1234567");
      testmask.blur();
      assert.equal(testmask.value, "1-234567", "Result " + testmask.value);
    }
  );

  qunit.test(
    "Optional parts not working as expected - type 12345678 - #2710",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="testmask" />');
      var testmask = document.getElementById("testmask");

      Inputmask({
        mask: "*-******[-**]",
        clearIncomplete: true
      }).mask(testmask);
      testmask.focus();
      $("#testmask").Type("12345678");
      testmask.blur();
      assert.equal(testmask.value, "", "Result " + testmask.value);
    }
  );

  qunit.test(
    "Regex Input Mask - ^([0][1-6]5)|(([0][7-9]6)|(107))$ - #2845",
    function (assert) {
      const $fixture = $("#qunit-fixture");

      function testInput(input, message, inputValue) {
        const done = assert.async(),
          testmask = document.createElement("input");
        testmask.id = "testmask-" + Date.now(); // Unique ID
        $fixture[0].appendChild(testmask); // Append to fixture

        // Apply the regex input mask
        Inputmask({
          regex: "^([0][1-6]5)|(([0][7-9]6)|(107))$",
          clearIncomplete: true
        }).mask(testmask);

        testmask.focus();
        $(testmask).Type(input);
        testmask.blur();

        // **Create a new scope to preserve expectedValue**
        (function (expected, inputmask) {
          setTimeout(() => {
            assert.equal(inputmask.value, expected, message);
            $fixture[0].removeChild(inputmask); // Clean up fixture
            done();
          }, 0); // Increased timeout
        })(inputValue !== undefined ? inputValue : input, testmask); // Pass in the current expectedValue
      }

      // // Test pattern [0][1-6]5
      testInput("015", "Should accept 015");
      testInput("025", "Should accept 025");
      testInput("035", "Should accept 035");
      testInput("045", "Should accept 045");
      testInput("055", "Should accept 055");
      testInput("065", "Should accept 065");

      // // Test pattern [0][7-9]6
      testInput("076", "Should accept 076");
      testInput("086", "Should accept 086");
      testInput("096", "Should accept 096");

      // Test pattern 107
      testInput("107", "Should accept 107");

      // Invalid first digit
      testInput("115", "Should enforce 107 - first digit 1", 107);

      // // Invalid second digit for pattern [0][1-6]5
      testInput(
        "075",
        "Should enforce 076 - second digit 7 doesn't match with last digit 5",
        "076"
      );
      testInput(
        "085",
        "Should enforce 086 - second digit 8 doesn't match with last digit 5",
        "086"
      );

      // // Invalid last digit for pattern [0][7-9]6
      testInput("077", "Should reject 077 - last digit must be 6", "076");
      testInput("087", "Should reject 087 - last digit must be 6", "086");

      // // Invalid for 107 pattern
      testInput("106", "Should reject 106 - not matching 107 pattern", "107");
      testInput("108", "Should reject 108 - not matching 107 pattern", "107");

      // // Too many/few digits
      testInput("0155", "Should reject 0155 - too many digits", "015");
      testInput("0", "Incomplete - too few digits", "");
    }
  );

  qunit.test(
    "the ip alias in a list with keepStatic: false does not throw",
    function (assert) {
      const im = Inputmask({
        alias: "ip",
        mask: ["i{1,3}.i{1,3}.i{1,3}.i{1,3}", "999-999"],
        keepStatic: false
      });
      for (const key of "192.168.1.1") im.input(key);
      assert.equal(im.value, "192.168.1.1");
    }
  );
}
