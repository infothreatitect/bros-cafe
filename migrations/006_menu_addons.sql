-- Add-ons use the existing menu_modifiers table as one shared list per outlet.
-- Each link offers an add-on on one item, or on every item in a category.
ALTER TABLE menu_modifiers
  ADD CONSTRAINT menu_modifiers_outlet_name_unique
  UNIQUE (business_id, outlet_id, name),
  ADD CONSTRAINT menu_modifiers_id_business_outlet_unique
  UNIQUE (id, business_id, outlet_id);
ALTER TABLE menu_categories
  ADD CONSTRAINT menu_categories_id_business_outlet_unique
  UNIQUE (id, business_id, outlet_id);

CREATE TABLE menu_modifier_links (
  business_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  modifier_id uuid NOT NULL,
  category_id uuid,
  item_id uuid,
  CHECK (num_nonnulls(category_id, item_id) = 1),
  UNIQUE (modifier_id, category_id),
  UNIQUE (modifier_id, item_id),
  FOREIGN KEY (modifier_id, business_id, outlet_id)
    REFERENCES menu_modifiers (id, business_id, outlet_id),
  FOREIGN KEY (category_id, business_id, outlet_id)
    REFERENCES menu_categories (id, business_id, outlet_id),
  FOREIGN KEY (item_id, business_id, outlet_id)
    REFERENCES menu_items (id, business_id, outlet_id)
);

GRANT SELECT ON TABLE public.menu_modifier_links TO bros_app;
