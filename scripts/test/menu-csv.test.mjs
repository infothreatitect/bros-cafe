import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMenuCsv } from "../lib/menu-csv.mjs";

const heading = "category,item,price_inr,notes\n";

test("the real menu file is valid", () => {
  const { items, errors } = parseMenuCsv(
    readFileSync(new URL("../../data/menu.csv", import.meta.url), "utf8"),
  );
  assert.deepEqual(errors, []);
  assert.ok(items.length > 0);
});

test("reads a file saved by Excel and turns rupees into exact paise", () => {
  const { items, errors } = parseMenuCsv(
    '\uFEFFcategory,item,price_inr,notes\r\nSides,"Fries, ""large""",149.29,Non-Veg\r\nDrinks,Tea,20,\r\n,,,\r\n',
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(items, [
    { category: "Sides", name: 'Fries, "large"', priceMinor: 14929, diet: "NON_VEG" },
    { category: "Drinks", name: "Tea", priceMinor: 2000, diet: null },
  ]);
});

for (const [problem, row, message] of [
  ["a missing category", ",Tea,20,veg", /category is empty/],
  ["a missing name", "Drinks,,20,veg", /item name is empty/],
  ["a price of zero", "Drinks,Tea,0,veg", /price "0"/],
  ["a negative price", "Drinks,Tea,-20,veg", /price "-20"/],
  ["a price with a currency sign", "Drinks,Tea,₹20,veg", /price "₹20"/],
  ["a price with three decimals", "Drinks,Tea,20.555,veg", /price "20.555"/],
  ["an unknown marking", "Drinks,Tea,20,maybe", /notes "maybe"/],
  ["an extra column", "Drinks,Tea, hot,20,veg", /expected 4 columns/],
  ["an unclosed quote", 'Drinks,"Tea,20,veg', /expected 4 columns/],
]) {
  test(`rejects ${problem} and names the line`, () => {
    const { errors } = parseMenuCsv(`${heading}${row}`);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^Line 2:/);
    assert.match(errors[0], message);
  });
}

test("rejects duplicate items, a wrong heading and an empty menu", () => {
  assert.match(
    parseMenuCsv(`${heading}Drinks,Tea,20,veg\nHot,TEA,30,veg`).errors[0],
    /^Line 3: "TEA" is already on line 2/,
  );
  assert.match(parseMenuCsv("name,price\nTea,20").errors[0], /^Line 1:/);
  assert.match(parseMenuCsv(heading).errors[0], /no menu items/);
});
