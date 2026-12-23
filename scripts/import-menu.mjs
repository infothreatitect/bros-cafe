import { readFileSync } from "node:fs";
import { parseAddonsCsv, parseMenuCsv } from "./lib/menu-csv.mjs";
import { runOutletChange } from "./lib/outlet-change.mjs";

const rupees = (minor) => `₹${(minor / 100).toFixed(minor % 100 === 0 ? 0 : 2)}`;
const dietNames = { VEG: "veg", NON_VEG: "non-veg" };
const dietName = (diet) => dietNames[diet] ?? "not marked";

// Makes the outlet's menu match data/menu.csv and data/addons.csv. Nothing is deleted, because old
// orders point at old items: anything missing from the file is hidden instead.
async function importMenu(client, { business_id: businessId, outlet_id: outletId }, items, addons) {
  const changes = [];
  const scope = [businessId, outletId];

  const categoryRows = await client.query(
    `SELECT id, name, display_order, is_active FROM menu_categories
     WHERE business_id = $1 AND outlet_id = $2`,
    scope,
  );
  const existingCategories = new Map(categoryRows.rows.map((row) => [row.name.toLowerCase(), row]));
  const categoryNames = [...new Set(items.map((item) => item.category))];
  const categoryIds = new Map();
  for (const [index, name] of categoryNames.entries()) {
    const order = index + 1;
    const existing = existingCategories.get(name.toLowerCase());
    existingCategories.delete(name.toLowerCase());
    if (existing?.is_active && existing.name === name && existing.display_order === order) {
      categoryIds.set(name, existing.id);
      continue;
    }
    const saved = existing
      ? await client.query(
        `UPDATE menu_categories SET name = $2, display_order = $3, is_active = true
         WHERE id = $1 RETURNING id`,
        [existing.id, name, order],
      )
      : await client.query(
        `INSERT INTO menu_categories (business_id, outlet_id, name, display_order)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [...scope, name, order],
      );
    categoryIds.set(name, saved.rows[0].id);
    changes.push(`${existing ? "Update" : "Add"} category ${name}`);
  }
  for (const row of existingCategories.values()) {
    if (row.is_active) {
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
  await importAddons(client, scope, addons, changes);
  if (changes.length > 0) await checkAppChanges(client, scope);
  return changes;
}

// The file knows nothing about changes made on the Menu page, so saving it would undo them.
async function checkAppChanges(client, scope) {
  // Sold out does not count, the import keeps it. Older entries without details came from that button.
  const edits = await client.query(
    `SELECT metadata->>'name' AS name FROM audit_events
     WHERE business_id = $1 AND outlet_id = $2 AND action LIKE 'menu.%'
       AND action NOT IN ('menu.imported', 'menu.item.availability') AND metadata <> '{}'::jsonb
       AND created_at > COALESCE((SELECT max(created_at) FROM audit_events
         WHERE business_id = $1 AND outlet_id = $2 AND action = 'menu.imported'), '-infinity')`,
    scope,
  );
  if (edits.rowCount === 0) return;
  const names = [...new Set(edits.rows.map((row) => row.name))].join(", ");
  const warning = `The menu was changed in the app after the last import: ${names}. Saving the file undoes those changes. To do that anyway, use -- --apply --force.`;
  if (process.argv.includes("--apply") && !process.argv.includes("--force")) throw new Error(warning);
  console.log(warning);
}

async function importAddons(client, scope, addons, changes) {
  const existing = await client.query(
    `SELECT m.id, m.name, m.price_minor, m.is_active,
            ARRAY(SELECT COALESCE(c.name, i.name)
                  FROM menu_modifier_links l
                  LEFT JOIN menu_categories c ON c.id = l.category_id
                  LEFT JOIN menu_items i ON i.id = l.item_id
                  WHERE l.modifier_id = m.id) AS targets
     FROM menu_modifiers m WHERE m.business_id = $1 AND m.outlet_id = $2`,
    scope,
  );
  const remaining = new Map(existing.rows.map((row) => [row.name.toLowerCase(), row]));
  for (const addon of addons) {
    const targets = [...addon.categories, ...addon.items];
    const before = remaining.get(addon.name.toLowerCase());
    remaining.delete(addon.name.toLowerCase());
    if (before?.is_active && before.name === addon.name && before.price_minor === addon.priceMinor
        && before.targets.sort().join(";") === [...targets].sort().join(";")) continue;

    const saved = before
      ? await client.query(
        `UPDATE menu_modifiers SET name = $2, price_minor = $3, is_active = true, version = version + 1
         WHERE id = $1 RETURNING id`,
        [before.id, addon.name, addon.priceMinor],
      )
      : await client.query(
        `INSERT INTO menu_modifiers (business_id, outlet_id, name, price_minor)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [...scope, addon.name, addon.priceMinor],
      );
    const id = saved.rows[0].id;
    // Links can be replaced freely: an order keeps its own copy of its add-ons.
    await client.query("DELETE FROM menu_modifier_links WHERE modifier_id = $1", [id]);
    await client.query(
      `INSERT INTO menu_modifier_links (business_id, outlet_id, modifier_id, category_id, item_id)
       SELECT business_id, outlet_id, $3::uuid, id, NULL FROM menu_categories
       WHERE business_id = $1 AND outlet_id = $2 AND name = ANY($4::text[])
       UNION ALL
       SELECT business_id, outlet_id, $3::uuid, NULL, id FROM menu_items
       WHERE business_id = $1 AND outlet_id = $2 AND name = ANY($5::text[])`,
      [...scope, id, addon.categories, addon.items],
    );
    changes.push(`${before ? "Update" : "Add"} add-on ${addon.name}, ${rupees(addon.priceMinor)}, for ${targets.join(", ")}`);
  }
  for (const row of remaining.values()) {
    if (!row.is_active) continue;
    await client.query("UPDATE menu_modifiers SET is_active = false WHERE id = $1", [row.id]);
    changes.push(`Hide add-on ${row.name} (not in the file)`);
  }
}

function readData(name, parse) {
  let text;
  try {
    text = readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8");
  } catch {
    return { errors: [`Could not read data/${name}.`] };
  }
  const result = parse(text);
  return { ...result, errors: result.errors.map((error) => `data/${name}: ${error}`) };
}

const menu = readData("menu.csv", parseMenuCsv);
const extras = menu.errors.length > 0
  ? menu
  : readData("addons.csv", (text) => parseAddonsCsv(text, menu.items));
if (extras.errors.length > 0) {
  for (const error of extras.errors) console.error(error);
  console.error("Nothing was saved. Fix the file and try again.");
  process.exitCode = 1;
} else {
  await runOutletChange("menu.imported", (client, outlet) =>
    importMenu(client, outlet, menu.items, extras.addons),
  ["--apply", "--force"]);
}
