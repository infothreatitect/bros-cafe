import { readFileSync } from "node:fs";
import { parseMenuCsv } from "./lib/menu-csv.mjs";
import { runOutletChange } from "./lib/outlet-change.mjs";

const rupees = (minor) => `₹${(minor / 100).toFixed(minor % 100 === 0 ? 0 : 2)}`;
const dietNames = { VEG: "veg", NON_VEG: "non-veg" };
const dietName = (diet) => dietNames[diet] ?? "not marked";

// Makes the outlet's menu match data/menu.csv. Nothing is deleted, because old
// orders point at old items: anything missing from the file is hidden instead.
async function importMenu(client, { business_id: businessId, outlet_id: outletId }, items) {
  const changes = [];
  const scope = [businessId, outletId];

  const categoryRows = await client.query(
    `SELECT id, name, display_order, is_active FROM menu_categories
     WHERE business_id = $1 AND outlet_id = $2`,
    scope,
  );
  const existingCategories = new Map(categoryRows.rows.map((row) => [row.name, row]));
  const categoryNames = [...new Set(items.map((item) => item.category))];
  const categoryIds = new Map();
  for (const [index, name] of categoryNames.entries()) {
    const order = index + 1;
    const existing = existingCategories.get(name);
    if (existing?.is_active && existing.display_order === order) {
      categoryIds.set(name, existing.id);
      continue;
    }
    const saved = await client.query(
      `INSERT INTO menu_categories (business_id, outlet_id, name, display_order)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (business_id, outlet_id, name)
       DO UPDATE SET display_order = EXCLUDED.display_order, is_active = true
       RETURNING id`,
      [...scope, name, order],
    );
    categoryIds.set(name, saved.rows[0].id);
    changes.push(`${existing ? "Update" : "Add"} category ${name}`);
  }
  for (const row of categoryRows.rows) {
    if (row.is_active && !categoryIds.has(row.name)) {
      await client.query("UPDATE menu_categories SET is_active = false WHERE id = $1", [row.id]);
      changes.push(`Hide category ${row.name}`);
    }
  }

  const itemRows = await client.query(
    `SELECT id, name, category_id, base_price_minor, diet, status FROM menu_items
     WHERE business_id = $1 AND outlet_id = $2`,
    scope,
  );
  const existingItems = new Map(itemRows.rows.map((row) => [row.name.toLowerCase(), row]));
  if (existingItems.size !== itemRows.rowCount) {
    throw new Error("Two items in the database have the same name. Rename one first.");
  }
  for (const item of items) {
    const categoryId = categoryIds.get(item.category);
    const existing = existingItems.get(item.name.toLowerCase());
    existingItems.delete(item.name.toLowerCase());
    if (!existing) {
      await client.query(
        `INSERT INTO menu_items
           (business_id, outlet_id, category_id, name, base_price_minor, diet)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [...scope, categoryId, item.name, item.priceMinor, item.diet],
      );
      changes.push(`Add ${item.name}, ${rupees(item.priceMinor)}, ${dietName(item.diet)}`);
      continue;
    }

    const details = [];
    if (existing.name !== item.name) details.push(`name to ${item.name}`);
    if (existing.category_id !== categoryId) details.push(`category to ${item.category}`);
    if (existing.base_price_minor !== item.priceMinor) {
      details.push(`price ${rupees(existing.base_price_minor)} to ${rupees(item.priceMinor)}`);
    }
    if (existing.diet !== item.diet) details.push(`marking to ${dietName(item.diet)}`);
    // A hidden item comes back when it returns to the file. Sold out stays sold out.
    const status = existing.status === "PAUSED" ? "AVAILABLE" : existing.status;
    if (existing.status !== status) details.push("show it again");
    if (details.length === 0) continue;
    await client.query(
      `UPDATE menu_items
       SET name = $2, category_id = $3, base_price_minor = $4, diet = $5, status = $6,
           version = version + 1, updated_at = now()
       WHERE id = $1`,
      [existing.id, item.name, categoryId, item.priceMinor, item.diet, status],
    );
    changes.push(`Update ${item.name}: ${details.join(", ")}`);
  }

  for (const row of existingItems.values()) {
    if (row.status === "PAUSED") continue;
    await client.query(
      `UPDATE menu_items
       SET status = 'PAUSED', version = version + 1, updated_at = now()
       WHERE id = $1`,
      [row.id],
    );
    changes.push(`Hide ${row.name} (not in the file)`);
  }
  return changes;
}

let menu;
try {
  menu = parseMenuCsv(readFileSync(new URL("../data/menu.csv", import.meta.url), "utf8"));
} catch {
  menu = { errors: ["Could not read data/menu.csv."] };
}
if (menu.errors.length > 0) {
  for (const error of menu.errors) console.error(error);
  console.error("Nothing was saved. Fix data/menu.csv and try again.");
  process.exitCode = 1;
} else {
  await runOutletChange("menu.imported", (client, outlet) =>
    importMenu(client, outlet, menu.items),
  );
}
