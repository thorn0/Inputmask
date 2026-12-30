export default function (qunit, Inputmask) {
  var $ = Inputmask.dependencyLib;
  qunit.module("Extra options after masking");

  qunit.test("decimal alias add suffix later - gkostov", function (assert) {
    var $fixture = $("#qunit-fixture");
    $fixture.append('<input type="text" id="testmask" />');
    var testmask = document.getElementById("testmask");
    Inputmask({ alias: "decimal", suffix: "" }).mask("testmask");
    testmask.inputmask.option({ suffix: "%" });

    $("#testmask").val("123.45");
    assert.equal(testmask.value, "123.45%", "Result " + testmask.value);
  });

  qunit.test(
    "option() with importDataAttributes: false updates numeric groupSeparator and digits",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append('<input type="text" id="opt-num-1" value="1234.56" />');
      var el1 = document.getElementById("opt-num-1");
      Inputmask({
        alias: "decimal",
        groupSeparator: ",",
        digits: 2,
        importDataAttributes: false
      }).mask(el1);
      el1.inputmask.option({ groupSeparator: "" });
      assert.equal(el1.value, "1234.56", "groupSeparator cleared in display");
      assert.equal(
        el1.inputmask.unmaskedvalue(),
        "1234.56",
        "groupSeparator cleared in unmasked value"
      );

      $fixture.append('<input type="text" id="opt-num-2" value="12.3456" />');
      var el2 = document.getElementById("opt-num-2");
      Inputmask({
        alias: "decimal",
        digits: 4,
        digitsOptional: false,
        importDataAttributes: false
      }).mask(el2);
      el2.inputmask.option({ digits: 2 });
      assert.equal(el2.value, "12.35", "digits narrowed from 4 to 2");
      assert.equal(el2.inputmask.unmaskedvalue(), "12.35", "unmasked matches");
    }
  );

  qunit.test(
    "option() with importDataAttributes: false updates datetime inputFormat and min",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      $fixture.append(
        '<input type="text" id="opt-date-1" value="25/12/2026" />'
      );
      var el1 = document.getElementById("opt-date-1");
      Inputmask({
        alias: "datetime",
        inputFormat: "dd/mm/yyyy",
        importDataAttributes: false
      }).mask(el1);
      el1.inputmask.option({ inputFormat: "yyyy-mm-dd" });
      el1.value = "2026-12-25";
      assert.equal(el1.value, "2026-12-25", "new inputFormat applied");
      assert.strictEqual(el1.inputmask.isValid(), true, "new date is valid");
      assert.equal(
        el1.inputmask.unmaskedvalue(),
        "2026-12-25",
        "unmasked date matches new inputFormat"
      );

      $fixture.append('<input type="text" id="opt-date-2" />');
      var el2 = document.getElementById("opt-date-2");
      var im = Inputmask("datetime", {
        inputFormat: "dd/MM/yyyy",
        importDataAttributes: false
      }).mask(el2);
      im.option({ min: "01/01/2010" });
      el2.focus();
      $("#opt-date-2").Type("01011999");
      assert.notEqual(
        el2.value,
        "01/01/1999",
        "below new min is rejected without throwing: " + el2.value
      );
      $.caret(el2, 0, el2.value.length);
      $("#opt-date-2").Type("01012015");
      assert.equal(el2.value, "01/01/2015", "valid date within new min");
    }
  );

  qunit.test(
    "option() resolves alias switches without leaking stale alias options",
    function (assert) {
      var $fixture = $("#qunit-fixture");
      for (const imp of [false, true]) {
        var id1 = "opt-switch-pct-" + imp;
        $fixture.append('<input type="text" id="' + id1 + '" value="50" />');
        var el1 = document.getElementById(id1);
        Inputmask({ alias: "currency", importDataAttributes: imp }).mask(el1);
        el1.inputmask.option({ alias: "percentage" });
        el1.inputmask.setValue("50");
        assert.equal(
          el1.value,
          "50 %",
          "currency -> percentage (importDataAttributes=" + imp + ")"
        );

        var id2 = "opt-switch-date-" + imp;
        $fixture.append('<input type="text" id="' + id2 + '" value="50" />');
        var el2 = document.getElementById(id2);
        Inputmask({ alias: "currency", importDataAttributes: imp }).mask(el2);
        el2.inputmask.option({ alias: "datetime", inputFormat: "yyyy-mm-dd" });
        assert.strictEqual(
          el2.inputmask.engine,
          undefined,
          "numeric engine cleared when switching to datetime (imp=" + imp + ")"
        );
        el2.value = "2026-12-25";
        assert.equal(
          el2.value,
          "2026-12-25",
          "datetime works after switching from currency (imp=" + imp + ")"
        );
      }

      $fixture.append('<input type="text" id="opt-unattached" />');
      var el3 = document.getElementById("opt-unattached");
      var im3 = Inputmask({ alias: "currency", importDataAttributes: false });
      im3.option({ alias: "percentage" });
      im3.mask(el3);
      el3.inputmask.setValue("42");
      assert.equal(el3.value, "42 %", "unattached option() resolves new alias");
    }
  );

  qunit.test(
    "mask() and option() keep the dependencyLib of the instance",
    function (assert) {
      $("#qunit-fixture").append('<input type="text" id="testmask" />');
      const testmask = document.getElementById("testmask"),
        im = Inputmask({ mask: "999" }),
        lib = Object.assign((elem) => $(elem), $);
      im.dependencyLib = lib;

      im.mask(testmask);
      assert.strictEqual(testmask.inputmask.dependencyLib, lib, "mask()");
      testmask.inputmask.option({ mask: "9999" });
      assert.strictEqual(testmask.inputmask.dependencyLib, lib, "option()");
      assert.strictEqual(Inputmask.dependencyLib, $, "the static one stays");
    }
  );
}
