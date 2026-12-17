-- Tenant scoping:
-- Child rows inherit business_id and outlet_id from their parent.
-- Composite foreign keys reject a child that names a parent from another tenant.

ALTER TABLE order_lines ADD COLUMN business_id uuid;
ALTER TABLE order_lines ADD COLUMN outlet_id uuid;
ALTER TABLE payment_allocations ADD COLUMN business_id uuid;
ALTER TABLE payment_allocations ADD COLUMN outlet_id uuid;
ALTER TABLE kitchen_tickets ADD COLUMN business_id uuid;
ALTER TABLE kitchen_events ADD COLUMN business_id uuid;
ALTER TABLE kitchen_events ADD COLUMN outlet_id uuid;
ALTER TABLE qr_tokens ADD COLUMN business_id uuid;

UPDATE order_lines AS line
SET business_id = orders.business_id,
    outlet_id = orders.outlet_id
FROM orders
WHERE line.order_id = orders.id;

UPDATE payment_allocations AS allocation
SET business_id = orders.business_id,
    outlet_id = orders.outlet_id
FROM orders
WHERE allocation.order_id = orders.id;

UPDATE kitchen_tickets AS ticket
SET business_id = orders.business_id,
    outlet_id = orders.outlet_id
FROM orders
WHERE ticket.order_id = orders.id;

UPDATE kitchen_events AS event
SET business_id = ticket.business_id,
    outlet_id = ticket.outlet_id
FROM kitchen_tickets AS ticket
WHERE event.ticket_id = ticket.id;

UPDATE qr_tokens AS token
SET business_id = tables.business_id
FROM tables
WHERE token.table_id = tables.id
  AND token.outlet_id = tables.outlet_id;

ALTER TABLE order_lines
  ALTER COLUMN business_id SET NOT NULL,
  ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE payment_allocations
  ALTER COLUMN business_id SET NOT NULL,
  ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE kitchen_tickets
  ALTER COLUMN business_id SET NOT NULL,
  ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE kitchen_events
  ALTER COLUMN business_id SET NOT NULL,
  ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE qr_tokens
  ALTER COLUMN business_id SET NOT NULL;

ALTER TABLE menu_categories ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE menu_items ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE menu_modifiers ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE price_quotes ALTER COLUMN outlet_id SET NOT NULL;
ALTER TABLE orders ALTER COLUMN outlet_id SET NOT NULL;

ALTER TABLE orders
  ADD CONSTRAINT orders_id_business_outlet_unique
  UNIQUE (id, business_id, outlet_id);
ALTER TABLE menu_items
  ADD CONSTRAINT menu_items_id_business_outlet_unique
  UNIQUE (id, business_id, outlet_id);
ALTER TABLE tables
  ADD CONSTRAINT tables_id_outlet_business_unique
  UNIQUE (id, outlet_id, business_id);
ALTER TABLE kitchen_tickets
  ADD CONSTRAINT kitchen_tickets_id_business_outlet_unique
  UNIQUE (id, business_id, outlet_id);

ALTER TABLE order_lines
  ADD CONSTRAINT order_lines_order_tenant_fk
  FOREIGN KEY (order_id, business_id, outlet_id)
  REFERENCES orders (id, business_id, outlet_id)
  ON DELETE CASCADE,
  ADD CONSTRAINT order_lines_menu_item_tenant_fk
  FOREIGN KEY (menu_item_id, business_id, outlet_id)
  REFERENCES menu_items (id, business_id, outlet_id);

ALTER TABLE payment_allocations
  ADD CONSTRAINT payment_allocations_order_tenant_fk
  FOREIGN KEY (order_id, business_id, outlet_id)
  REFERENCES orders (id, business_id, outlet_id)
  ON DELETE CASCADE;

ALTER TABLE kitchen_tickets
  ADD CONSTRAINT kitchen_tickets_order_tenant_fk
  FOREIGN KEY (order_id, business_id, outlet_id)
  REFERENCES orders (id, business_id, outlet_id)
  ON DELETE CASCADE;

ALTER TABLE kitchen_events
  ADD CONSTRAINT kitchen_events_ticket_tenant_fk
  FOREIGN KEY (ticket_id, business_id, outlet_id)
  REFERENCES kitchen_tickets (id, business_id, outlet_id)
  ON DELETE CASCADE;

ALTER TABLE qr_tokens
  ADD CONSTRAINT qr_tokens_table_tenant_fk
  FOREIGN KEY (table_id, outlet_id, business_id)
  REFERENCES tables (id, outlet_id, business_id);

ALTER TABLE order_lines
  ADD CONSTRAINT order_lines_outlet_tenant_fk
  FOREIGN KEY (outlet_id, business_id)
  REFERENCES outlets (id, business_id);
ALTER TABLE payment_allocations
  ADD CONSTRAINT payment_allocations_outlet_tenant_fk
  FOREIGN KEY (outlet_id, business_id)
  REFERENCES outlets (id, business_id);
ALTER TABLE kitchen_tickets
  ADD CONSTRAINT kitchen_tickets_outlet_tenant_fk
  FOREIGN KEY (outlet_id, business_id)
  REFERENCES outlets (id, business_id);
ALTER TABLE kitchen_events
  ADD CONSTRAINT kitchen_events_outlet_tenant_fk
  FOREIGN KEY (outlet_id, business_id)
  REFERENCES outlets (id, business_id);
ALTER TABLE qr_tokens
  ADD CONSTRAINT qr_tokens_outlet_tenant_fk
  FOREIGN KEY (outlet_id, business_id)
  REFERENCES outlets (id, business_id);

-- Tax is an outlet setting. It starts disabled at zero for the non-GST pilot.
CREATE TABLE outlet_tax_settings (
  business_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  tax_rate_basis_points integer NOT NULL DEFAULT 0
    CHECK (tax_rate_basis_points >= 0),
  is_enabled boolean NOT NULL DEFAULT false,
  PRIMARY KEY (outlet_id, business_id),
  FOREIGN KEY (outlet_id, business_id)
    REFERENCES outlets (id, business_id)
);

INSERT INTO outlet_tax_settings (
  business_id,
  outlet_id,
  tax_rate_basis_points,
  is_enabled
)
SELECT business_id, id, 0, false
FROM outlets
ON CONFLICT (outlet_id, business_id) DO NOTHING;

-- Existing demo menu rows used a 5% tax. Remove it for the non-GST demo.
UPDATE menu_items SET tax_rate_basis_points = 0;

-- Explicit grants are intentional: they do not depend on future default privileges.
GRANT SELECT ON TABLE
  public.businesses,
  public.outlets,
  public.users,
  public.memberships,
  public.menu_categories,
  public.menu_modifiers
TO bros_app;

GRANT SELECT, INSERT, UPDATE ON TABLE public.menu_items TO bros_app;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.tables,
  public.qr_tokens,
  public.price_quotes,
  public.orders,
  public.kitchen_tickets,
  public.outlet_tax_settings
TO bros_app;

GRANT SELECT, INSERT ON TABLE
  public.order_lines,
  public.payment_allocations,
  public.kitchen_events
TO bros_app;

GRANT SELECT, INSERT ON TABLE public.audit_events TO bros_app;
