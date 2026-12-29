export default function (qunit, Inputmask) {
  const $ = Inputmask.dependencyLib;
  qunit.module("Attribute options");

  qunit.test(
    "data-inputmask=\"'alias':'integer', 'allowMinus': false, 'allowPlus': false\" - StennikovDmitriy",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append(
        "<input type=\"text\" id=\"testmask\" data-inputmask=\"'alias':'integer', 'allowMinus': false, 'allowPlus': false\" />"
      );
      const testmask = document.getElementById("testmask");
      Inputmask().mask(testmask);

      $("#testmask").Type("1234,56");
      assert.equal(testmask.value, "123456", "Result " + testmask.value);
    }
  );

  qunit.test(
    "data-inputmask=\"'mask':'[9-]AAA-999'\" - airomero",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append(
        '<input type="text" id="testmask" data-inputmask="\'mask\':\'[9-]AAA-999\'" />'
      );
      const testmask = document.getElementById("testmask");
      Inputmask().mask(testmask);

      $("#testmask").Type("abc123");
      assert.equal(testmask.value, "ABC-123", "Result " + testmask.value);
    }
  );

  qunit.test(
    'data-inputmask="[0-9A-Z]{0,11}" does not crash init - #2635',
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append(
        '<input type="text" id="testmask" data-inputmask="[0-9A-Z]{0,11}" />'
      );
      const testmask = document.getElementById("testmask");
      Inputmask().mask(testmask);

      assert.equal(
        testmask.inputmask,
        undefined,
        "invalid data-inputmask content is ignored without crashing"
      );
    }
  );

  qunit.test(
    "individual data-inputmask-<option> attributes and JSON precedence",
    function (assert) {
      const $fixture = $("#qunit-fixture");
      $fixture.append(
        '<input type="text" id="attr-ind" data-inputmask-alias="decimal" data-inputmask-radixpoint="," data-inputmask-digits="3" data-inputmask-digitsoptional="false" />'
      );
      const el = document.getElementById("attr-ind");
      Inputmask().mask(el);
      el.inputmask.setValue("12,5");
      assert.equal(el.value, "12,500", "individual attributes applied");

      $fixture.append(
        '<input type="text" id="attr-prec" data-inputmask="\'alias\':\'decimal\', \'suffix\':\' EUR\'" data-inputmask-suffix=" USD" />'
      );
      const el2 = document.getElementById("attr-prec");
      Inputmask().mask(el2);
      el2.inputmask.setValue("12");
      assert.equal(
        el2.value,
        "12 EUR",
        "data-inputmask JSON takes precedence over data-inputmask-<option>"
      );

      $fixture.append(
        '<input type="text" id="attr-override" data-inputmask-alias="datetime" data-inputmask-inputformat="yyyy-mm-dd" />'
      );
      const el3 = document.getElementById("attr-override");
      Inputmask({ alias: "currency" }).mask(el3);
      assert.strictEqual(
        el3.inputmask.engine,
        undefined,
        "data-inputmask-alias overriding currency clears numeric engine"
      );
      el3.value = "2026-12-25";
      assert.equal(el3.value, "2026-12-25", "overridden datetime alias works");
    }
  );
}
