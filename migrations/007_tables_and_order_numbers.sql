-- Every order belongs to a cafe day, and its number (#001) restarts with that day.
ALTER TABLE outlets
  ADD COLUMN day_starts_at time NOT NULL DEFAULT '04:00';

CREATE FUNCTION outlet_business_day(p_outlet_id uuid, p_moment timestamptz DEFAULT now())
RETURNS date
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT ((p_moment AT TIME ZONE o.timezone) - o.day_starts_at)::date
  FROM outlets o
  WHERE o.id = p_outlet_id;
END;

CREATE TABLE order_counters (
  business_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  business_day date NOT NULL,
  last_number integer NOT NULL CHECK (last_number > 0),
  PRIMARY KEY (outlet_id, business_day),
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id)
);

-- The counter row stays locked until the order is saved or undone, so numbers
-- cannot repeat and a failed order leaves no gap.
CREATE FUNCTION next_order_number(p_business_id uuid, p_outlet_id uuid)
RETURNS TABLE (business_day date, order_number text)
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO order_counters AS c (business_id, outlet_id, business_day, last_number)
  VALUES (p_business_id, p_outlet_id, outlet_business_day(p_outlet_id), 1)
  ON CONFLICT (outlet_id, business_day)
  DO UPDATE SET last_number = c.last_number + 1
  RETURNING c.business_day,
            '#' || lpad(c.last_number::text, greatest(3, length(c.last_number::text)), '0');
END;

ALTER TABLE orders ADD COLUMN business_day date;
UPDATE orders SET business_day = outlet_business_day(outlet_id, created_at);
ALTER TABLE orders
  ALTER COLUMN business_day SET NOT NULL,
  ADD CONSTRAINT orders_number_once_a_day UNIQUE (outlet_id, business_day, order_number),
  ADD CONSTRAINT orders_table_tenant_fk
  FOREIGN KEY (table_id, outlet_id, business_id) REFERENCES tables (id, outlet_id, business_id),
  DROP CONSTRAINT orders_channel_check,
  ADD CONSTRAINT orders_channel_check
  CHECK (channel IN ('COUNTER', 'TAKEAWAY', 'DINE_IN', 'DINE_IN_QR')),
  ADD CONSTRAINT orders_place_check
  CHECK (
    (channel <> 'DINE_IN' OR table_id IS NOT NULL)
    AND (channel <> 'TAKEAWAY' OR table_id IS NULL)
  );

GRANT SELECT, INSERT, UPDATE ON TABLE public.order_counters TO bros_app;
