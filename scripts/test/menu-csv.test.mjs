import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAddonsCsv, parseMenuCsv } from "../lib/menu-csv.mjs";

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

const menuItems = [
  { category: "Burgers", name: "Paneer Burger" },
  { category: "Sides", name: "Classic Fries" },
  { category: "Tea", name: "tea" },
];
const addonHeading = "addon,price_inr,applies_to\n";

test("the real add-ons file matches the real menu file", () => {
  const read = (name) => readFileSync(new URL(`../../data/${name}`, import.meta.url), "utf8");
  const { addons, errors } = parseAddonsCsv(read("addons.csv"), parseMenuCsv(read("menu.csv")).items);
  assert.deepEqual(errors, []);
  assert.ok(addons.length > 0);
});

test("an add-on can cover whole categories and single items", () => {
  const { addons, errors } = parseAddonsCsv(
    `${addonHeading}Extra cheese,20.50,burgers; Classic Fries;Burgers;\n`,
    menuItems,
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(addons, [
    { name: "Extra cheese", priceMinor: 2050, categories: ["Burgers"], items: ["Classic Fries"] },
  ]);
});

for (const [problem, row, message] of [
  ["an unknown target", "Dip,15,Wings", /"wings" is not a category or item/],
  ["a target with two meanings", "Dip,15,Tea", /both a category and an item/],
  ["no target", "Dip,15,", /applies_to is empty/],
  ["a missing name", ",15,Sides", /add-on name is empty/],
  ["a price of zero", "Dip,0,Sides", /price "0"/],
  ["targets separated by commas", "Dip,15,Sides,Burgers", /expected 3 columns/],
]) {
  test(`rejects an add-on with ${problem}`, () => {
    const { errors } = parseAddonsCsv(`${addonHeading}${row}`, menuItems);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^Line 2:/);
    assert.match(errors[0], message);
  });
}

test("rejects a repeated add-on and a wrong heading", () => {
  assert.match(
    parseAddonsCsv(`${addonHeading}Dip,15,Sides\nDIP,20,Sides`, menuItems).errors[0],
    /^Line 3: "DIP" is already on line 2/,
  );
  assert.match(parseAddonsCsv("name,price\nDip,15", menuItems).errors[0], /^Line 1:/);
});
