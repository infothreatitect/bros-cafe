-- One name, one thing: "paneer burger" and "Paneer Burger" would confuse the counter and the file import.
CREATE UNIQUE INDEX menu_items_outlet_name_unique ON menu_items (business_id, outlet_id, lower(name));
CREATE UNIQUE INDEX menu_categories_outlet_lower_name_unique ON menu_categories (business_id, outlet_id, lower(name));
CREATE UNIQUE INDEX menu_modifiers_outlet_lower_name_unique ON menu_modifiers (business_id, outlet_id, lower(name));

-- Lets the app notice that two people changed the same add-on, as menu_items already does.
ALTER TABLE menu_modifiers ADD COLUMN version integer NOT NULL DEFAULT 1;

-- The app may add and change, never delete: old orders point at these rows. Links can go,
-- because an order keeps its own copy of its add-ons.
GRANT INSERT ON TABLE public.menu_categories, public.menu_modifiers TO bros_app;
GRANT UPDATE (name, is_active) ON TABLE public.menu_categories TO bros_app;
GRANT UPDATE (name, price_minor, is_active, version) ON TABLE public.menu_modifiers TO bros_app;
GRANT INSERT, DELETE ON TABLE public.menu_modifier_links TO bros_app;
