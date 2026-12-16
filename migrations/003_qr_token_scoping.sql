ALTER TABLE tables
  ADD CONSTRAINT tables_id_outlet_unique UNIQUE (id, outlet_id);

ALTER TABLE qr_tokens
  ADD CONSTRAINT qr_tokens_table_outlet_fk
  FOREIGN KEY (table_id, outlet_id) REFERENCES tables (id, outlet_id);
