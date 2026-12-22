const header = ["category", "item", "price_inr", "notes"];
const addonHeader = ["addon", "price_inr", "applies_to"];
const diets = { "": null, veg: "VEG", "non-veg": "NON_VEG" };

const isPrice = (price) => /^\d{1,6}(\.\d{1,2})?$/.test(price) && Number(price) > 0;
const priceError = (price) =>
  `the price "${price}" must be rupees above 0, such as 149 or 149.50.`;
const toMinor = (price) => Math.round(Number(price) * 100);

// shortcut: a quoted cell cannot contain a line break; upgrade if one ever needs to.
function splitLine(line) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    if (quoted && line[i] === '"' && line[i + 1] === '"') {
      cell += '"';
      i += 1;
    } else if (line[i] === '"') {
      quoted = !quoted;
    } else if (line[i] === "," && !quoted) {
      cells.push(cell);
      cell = "";
    } else {
      cell += line[i];
    }
  }
  if (quoted) return null;
  return [...cells, cell].map((value) => value.trim());
}

// Returns every problem at once, with its line number in the file.
export function parseMenuCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const items = [];
  const errors = [];
  const seen = new Map();

  if (splitLine(lines[0])?.join() !== header.join()) {
    return { items, errors: [`Line 1: the heading must be ${header.join(",")}`] };
  }

  lines.slice(1).forEach((line, index) => {
    if (!line.replaceAll(",", "").trim()) return;
    const at = `Line ${index + 2}:`;
    const cells = splitLine(line);
    if (cells?.length !== header.length) {
      errors.push(`${at} expected ${header.length} columns. Put quotes around text that contains a comma.`);
      return;
    }

    const [category, name, price, notes] = cells;
    const diet = diets[notes.toLowerCase()];
    if (!category) errors.push(`${at} the category is empty.`);
    if (!name) errors.push(`${at} the item name is empty.`);
    if (!isPrice(price)) errors.push(`${at} ${priceError(price)}`);
    if (diet === undefined) {
      errors.push(`${at} the notes "${notes}" must be veg, non-veg or empty.`);
    }
    const key = name.toLowerCase();
    if (name && seen.has(key)) {
      errors.push(`${at} "${name}" is already on line ${seen.get(key)}.`);
    }
    seen.set(key, index + 2);
    items.push({
      category,
      name,
      priceMinor: toMinor(price),
      diet: diet ?? null,
    });
  });

  if (items.length === 0 && errors.length === 0) {
    errors.push("The file has no menu items.");
  }
  return { items, errors };
}

// `applies_to` lists categories or items from the menu file, separated by ";".
export function parseAddonsCsv(text, menuItems) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const addons = [];
  const errors = [];
  const seen = new Map();
  const categories = new Map(menuItems.map((item) => [item.category.toLowerCase(), item.category]));
  const items = new Map(menuItems.map((item) => [item.name.toLowerCase(), item.name]));

  if (splitLine(lines[0])?.join() !== addonHeader.join()) {
    return { addons, errors: [`Line 1: the heading must be ${addonHeader.join(",")}`] };
  }

  lines.slice(1).forEach((line, index) => {
    if (!line.replaceAll(",", "").trim()) return;
    const at = `Line ${index + 2}:`;
    const cells = splitLine(line);
    if (cells?.length !== addonHeader.length) {
      errors.push(`${at} expected ${addonHeader.length} columns. Separate categories and items with ";".`);
      return;
    }

    const [name, price, appliesTo] = cells;
    const targets = [...new Set(appliesTo.split(";").map((target) => target.trim().toLowerCase()))]
      .filter(Boolean);
    const key = name.toLowerCase();
    if (!name) errors.push(`${at} the add-on name is empty.`);
    if (name && seen.has(key)) errors.push(`${at} "${name}" is already on line ${seen.get(key)}.`);
    if (!isPrice(price)) errors.push(`${at} ${priceError(price)}`);
    if (targets.length === 0) errors.push(`${at} applies_to is empty.`);
    for (const target of targets) {
      if (categories.has(target) === items.has(target)) {
        errors.push(categories.has(target)
          ? `${at} "${target}" is both a category and an item. Rename one in the menu file.`
          : `${at} "${target}" is not a category or item in the menu file.`);
      }
    }
    seen.set(key, index + 2);
    addons.push({
      name,
      priceMinor: toMinor(price),
      categories: targets.filter((target) => categories.has(target)).map((target) => categories.get(target)),
      items: targets.filter((target) => items.has(target)).map((target) => items.get(target)),
    });
  });
  return { addons, errors };
}
