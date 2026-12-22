import { runOutletChange } from "./lib/outlet-change.mjs";

const businessName = "THE FOOD EXCHANGE - BY BROS";
const outletName = "Virar";
const tableLabels = Array.from({ length: 7 }, (_, index) => `Table ${index + 1}`);
// Made by migration 002. Kept, because old test orders may point at them.
const demoTableLabels = ["T1", "T2", "T3", "T4"];

await runOutletChange("outlet.setup", async (client, outlet) => {
  const changes = [];
  const scope = [outlet.business_id, outlet.outlet_id];

  if (outlet.business_name !== businessName) {
    await client.query(
      "UPDATE businesses SET name = $2, updated_at = now() WHERE id = $1",
      [outlet.business_id, businessName],
    );
    changes.push(`Rename business ${outlet.business_name} to ${businessName}`);
  }
  if (outlet.outlet_name !== outletName) {
    await client.query("UPDATE outlets SET name = $2 WHERE id = $1", [
      outlet.outlet_id,
      outletName,
    ]);
    changes.push(`Rename outlet ${outlet.outlet_name} to ${outletName}`);
  }

  const added = await client.query(
    `INSERT INTO tables (business_id, outlet_id, label)
     SELECT $1, $2, label FROM unnest($3::text[]) AS label
     ON CONFLICT (outlet_id, label) DO NOTHING
     RETURNING label`,
    [...scope, tableLabels],
  );
  for (const row of added.rows) changes.push(`Add ${row.label}`);

  const retired = await client.query(
    `UPDATE tables SET status = 'OUT_OF_SERVICE'
     WHERE business_id = $1 AND outlet_id = $2
       AND label = ANY($3::text[]) AND status <> 'OUT_OF_SERVICE'
     RETURNING label`,
    [...scope, demoTableLabels],
  );
  for (const row of retired.rows) {
    changes.push(`Take demo table ${row.label} out of service`);
  }
  return changes;
});
