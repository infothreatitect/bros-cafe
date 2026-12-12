CREATE TABLE menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses (id),
  outlet_id uuid,
  name text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (business_id, outlet_id, name),
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id)
);

CREATE TABLE menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses (id),
  outlet_id uuid,
  category_id uuid NOT NULL REFERENCES menu_categories (id),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'AVAILABLE'
    CHECK (status IN ('AVAILABLE', 'PAUSED', 'SOLD_OUT')),
  base_price_minor integer NOT NULL CHECK (base_price_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'INR',
  unit_cost_minor integer CHECK (unit_cost_minor >= 0),
  price_floor_minor integer CHECK (price_floor_minor >= 0),
  tax_rate_basis_points integer NOT NULL DEFAULT 0 CHECK (tax_rate_basis_points >= 0),
  auto_pricing_enabled boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id)
);

CREATE TABLE menu_modifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses (id),
  outlet_id uuid,
  name text NOT NULL,
  price_minor integer NOT NULL DEFAULT 0 CHECK (price_minor >= 0),
  is_active boolean NOT NULL DEFAULT true,
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id)
);

CREATE TABLE tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outlet_id uuid NOT NULL,
  business_id uuid NOT NULL,
  label text NOT NULL,
  capacity integer CHECK (capacity > 0),
  status text NOT NULL DEFAULT 'AVAILABLE'
    CHECK (status IN ('AVAILABLE', 'OCCUPIED', 'NEEDS_CLEANING', 'OUT_OF_SERVICE')),
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id),
  UNIQUE (outlet_id, label)
);

CREATE TABLE qr_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outlet_id uuid NOT NULL,
  table_id uuid NOT NULL REFERENCES tables (id),
  token_hash text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'REVOKED')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_by uuid REFERENCES users (id),
  UNIQUE (token_hash)
);

CREATE TABLE price_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses (id),
  outlet_id uuid,
  table_id uuid REFERENCES tables (id),
  expires_at timestamptz NOT NULL,
  subtotal_minor integer NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor integer NOT NULL CHECK (tax_minor >= 0),
  total_minor integer NOT NULL CHECK (total_minor >= 0),
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'EXPIRED', 'CONFIRMED', 'INVALIDATED')),
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses (id),
  outlet_id uuid,
  table_id uuid REFERENCES tables (id),
  created_by_user_id uuid REFERENCES users (id),
  order_number text NOT NULL,
  channel text NOT NULL
    CHECK (channel IN ('COUNTER', 'TAKEAWAY', 'DINE_IN_QR')),
  order_status text NOT NULL DEFAULT 'PLACED'
    CHECK (order_status IN ('DRAFT', 'PENDING_PAYMENT', 'PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED', 'REFUND_PENDING', 'REFUNDED')),
  payment_status text NOT NULL DEFAULT 'UNPAID'
    CHECK (payment_status IN ('UNPAID', 'PENDING', 'SETTLED', 'FAILED', 'REFUNDED')),
  kitchen_status text NOT NULL DEFAULT 'NEW'
    CHECK (kitchen_status IN ('NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED')),
  currency char(3) NOT NULL DEFAULT 'INR',
  subtotal_minor integer NOT NULL CHECK (subtotal_minor >= 0),
  discount_minor integer NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_minor integer NOT NULL CHECK (tax_minor >= 0),
  total_minor integer NOT NULL CHECK (total_minor >= 0),
  price_quote_id uuid REFERENCES price_quotes (id),
  idempotency_key text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id)
);

CREATE TABLE order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES menu_items (id),
  name_snapshot text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_minor integer NOT NULL CHECK (unit_price_minor >= 0),
  tax_minor integer NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  line_total_minor integer NOT NULL CHECK (line_total_minor >= 0),
  modifier_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  tender_type text NOT NULL
    CHECK (tender_type IN ('CASH', 'CARD', 'UPI', 'EXTERNAL')),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'INR',
  allocation_state text NOT NULL DEFAULT 'SETTLED'
    CHECK (allocation_state IN ('PENDING', 'SETTLED', 'FAILED', 'REFUNDED')),
  external_reference text,
  actor_user_id uuid REFERENCES users (id),
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, idempotency_key)
);

CREATE TABLE kitchen_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE,
  outlet_id uuid,
  station_name text NOT NULL DEFAULT 'Main station',
  status text NOT NULL DEFAULT 'NEW'
    CHECK (status IN ('NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE kitchen_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES kitchen_tickets (id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  actor_user_id uuid REFERENCES users (id),
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX menu_items_outlet_status_idx ON menu_items (outlet_id, status);
CREATE INDEX orders_outlet_created_idx ON orders (outlet_id, created_at DESC);
CREATE INDEX orders_status_idx ON orders (order_status, payment_status);
CREATE INDEX kitchen_tickets_status_idx ON kitchen_tickets (status, created_at);
CREATE INDEX payment_allocations_order_idx ON payment_allocations (order_id);

DO $$
DECLARE
  demo_business uuid;
  demo_outlet uuid;
  food_category uuid;
  drink_category uuid;
BEGIN
  SELECT id INTO demo_business FROM businesses ORDER BY created_at LIMIT 1;

  IF demo_business IS NULL THEN
    INSERT INTO businesses (name) VALUES ('Bro''s Cafe Demo') RETURNING id INTO demo_business;
  END IF;

  SELECT id INTO demo_outlet FROM outlets WHERE business_id = demo_business ORDER BY created_at LIMIT 1;
  IF demo_outlet IS NULL THEN
    INSERT INTO outlets (business_id, name, timezone)
    VALUES (demo_business, 'Main Cafe', 'Asia/Kolkata')
    RETURNING id INTO demo_outlet;
  END IF;

  INSERT INTO menu_categories (business_id, outlet_id, name, display_order)
  VALUES
    (demo_business, demo_outlet, 'Coffee', 1),
    (demo_business, demo_outlet, 'Food', 2),
    (demo_business, demo_outlet, 'Desserts', 3)
  ON CONFLICT (business_id, outlet_id, name) DO NOTHING;

  SELECT id INTO food_category
  FROM menu_categories
  WHERE business_id = demo_business AND outlet_id = demo_outlet AND name = 'Food';
  SELECT id INTO drink_category
  FROM menu_categories
  WHERE business_id = demo_business AND outlet_id = demo_outlet AND name = 'Coffee';

  INSERT INTO menu_items (
    business_id, outlet_id, category_id, name, description, status,
    base_price_minor, currency, price_floor_minor, tax_rate_basis_points, is_featured
  )
  SELECT demo_business, demo_outlet, category_id, item_name, item_description, 'AVAILABLE',
         price_minor, 'INR', floor_minor, 500, featured
  FROM (
    VALUES
      ('Cappuccino', 'Espresso, steamed milk and a soft foam finish.', drink_category, 22000, 18000, true),
      ('Cold Brew', 'Slow-steeped coffee served over ice.', drink_category, 18000, 14000, true),
      ('Masala Chai', 'House chai brewed with warming spices.', drink_category, 8000, 6000, false),
      ('Paneer Tikka Wrap', 'Paneer, peppers and house chutney.', food_category, 26000, 20000, true),
      ('Bros Club Sandwich', 'Toasted sandwich with fresh cafe fillings.', food_category, 24000, 18000, false)
  ) AS seed(item_name, item_description, category_id, price_minor, floor_minor, featured)
  WHERE NOT EXISTS (
    SELECT 1 FROM menu_items
    WHERE business_id = demo_business AND outlet_id = demo_outlet AND name = seed.item_name
  );

  INSERT INTO tables (outlet_id, business_id, label, capacity)
  VALUES
    (demo_outlet, demo_business, 'T1', 2),
    (demo_outlet, demo_business, 'T2', 4),
    (demo_outlet, demo_business, 'T3', 4),
    (demo_outlet, demo_business, 'T4', 6)
  ON CONFLICT (outlet_id, label) DO NOTHING;
END;
$$;
