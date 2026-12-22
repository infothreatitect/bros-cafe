-- Veg / non-veg marking. NULL means "not marked yet", which the app shows
-- as a warning instead of guessing.
-- bros_app already has SELECT, INSERT and UPDATE on menu_items (migration 004).
ALTER TABLE menu_items
  ADD COLUMN diet text CHECK (diet IN ('VEG', 'NON_VEG'));
