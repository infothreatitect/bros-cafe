# Phase 7: Menu editor - Context

**Gathered:** 2026-12-23
**Status:** Approved by the owner on 2026-12-23, built

<domain>
## Phase Boundary

The owner and the outlet manager can add, change and hide menu items and add-ons in the app, without a file or a command.

</domain>

<decisions>
## Implementation Decisions

### Already agreed by the owner
- **D-01:** Editing extends the existing Menu page.
- **D-02:** Only the business owner and the outlet manager can change the menu, including Sold out. Cashiers see it without buttons. Kitchen staff have no Menu page.
- **D-03:** Items are never deleted, because old orders point at them. They are hidden instead.
- **D-04:** Veg or non-veg is never guessed.

### Items
- **D-05:** "Add item" and an Edit button on each item open the same form: name, category, price in rupees, veg or non-veg, and an optional description. A new item cannot be saved without the marking.
- **D-06:** The category is chosen from the list, or a new one is typed. A new category goes at the end. A category's name can be changed.
- **D-07:** The price must be more than ₹0. While editing, the form shows the old price next to the new one.
- **D-08:** Two items cannot have the same name, even if one is hidden. The message says that the hidden one can be shown again.
- **D-09:** Sold out stays one tap on the list, for busy hours. Hide and Show again are inside the form.
- **D-10:** Hidden items leave the POS and the normal list. The owner and manager find them under "Hidden items" at the bottom of the Menu page.

### Add-ons
- **D-11:** An add-on has a name and a price (₹0 is allowed), and is offered on whole categories, single items, or both. It can be hidden and shown again.

### Safety
- **D-12:** A change never touches an order that was already placed. Orders keep their own copy of the name and price.
- **D-13:** If the POS is open with an old price, it shows the new total and asks the cashier to press again. This already works.
- **D-14:** If two people edit the same item, the second save is refused with a message, and their typing stays in the form.
- **D-15:** The audit log stores the old and the new value of every change, and who made it.
- **D-16:** Once the menu was changed in the app, the file import refuses to save, because it would undo those changes. It can still be forced on purpose with an extra word in the command.

### Claude's Discretion
- Migration 010: a unique item name per outlet (ignoring capitals), a `version` on add-ons, and the database rights the app needs for categories, add-ons and their links. The app may delete links only, never items, categories or add-ons.
- The server checks everything again: today it saves a changed price or name without checking it.
- Typed text is kept when a save fails, and leaving the form with unsaved typing asks first.

</decisions>

<approaches>
## Approaches

1. **Items and add-ons in the app (chosen).** The file is only for the first load.
2. Items in the app, add-ons by file. Less to build, but the same command loads both files, so every add-on change would risk undoing the item changes.
3. Keep the file and add an upload button. Good for the client's first full menu, slow and easy to get wrong for one price.

</approaches>

<checks>
## Must be proven before it is done

- A price change reaches the next POS order and leaves old orders, bills and reports unchanged.
- A hidden item cannot be ordered, also not from a POS that was already open.
- Wrong prices, empty or repeated names, and another outlet's category are refused by the server.
- Two edits at once: one is saved, the other is told.
- Cashiers and kitchen staff cannot change anything through the server.
- The file import does not undo a change made in the app.

</checks>

<canonical_refs>
## Canonical References

- `docs/DECISIONS_LOG.md`: menu foundation, add-ons
- `docs/02_PRODUCT_REQUIREMENTS.md` PRC-006: every price change is audited with the old and new amount
- `docs/08_DATA_MODEL.md`: menu edits never rewrite old orders

</canonical_refs>

<code_context>
## Existing Code Insights

- `functions/src/index.ts`: `handleMenuCreate` and `handleMenuUpdate` exist but have no screen. The update does not check the price or name, and its audit line has no values. `loadMenu` serves both the POS and the Menu page and includes hidden items.
- `frontend/src/App.tsx`: `MenuPage` can only switch Available and Sold out, and one tap on a hidden item shows it again.
- `frontend/src/lib/money.ts`: `parseRupees` already reads typed prices.
- `scripts/import-menu.mjs`: hides everything that is not in the file and brings back hidden items that are.
- `menu_items.version` already goes up with every change.

</code_context>

<deferred>
## Deferred Ideas

- Photos, sizes such as small and large, combos, and moving categories up or down.
- Prices by time of day. Stock counts.
- Letting cashiers mark items sold out. The owner can decide later.

</deferred>

---

*Phase: 07-menu-editor*
