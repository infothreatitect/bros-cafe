CREATE TABLE businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  default_currency char(3) NOT NULL DEFAULT 'INR',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE outlets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses (id),
  name text NOT NULL,
  timezone text NOT NULL,
  currency char(3) NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, business_id)
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_provider text NOT NULL DEFAULT 'firebase',
  auth_subject text NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (auth_provider, auth_subject)
);

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  business_id uuid REFERENCES businesses (id),
  outlet_id uuid,
  role text NOT NULL CHECK (
    role IN (
      'Platform operator',
      'Business owner',
      'Outlet manager',
      'Cashier',
      'Kitchen staff'
    )
  ),
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (role = 'Platform operator' AND business_id IS NULL AND outlet_id IS NULL)
    OR (role = 'Business owner' AND business_id IS NOT NULL AND outlet_id IS NULL)
    OR (
      role IN ('Outlet manager', 'Cashier', 'Kitchen staff')
      AND business_id IS NOT NULL
      AND outlet_id IS NOT NULL
    )
  ),
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id)
);

CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users (id),
  business_id uuid REFERENCES businesses (id),
  outlet_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  reason text,
  request_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (outlet_id IS NULL OR business_id IS NOT NULL),
  FOREIGN KEY (outlet_id, business_id) REFERENCES outlets (id, business_id)
);

CREATE INDEX memberships_user_status_idx ON memberships (user_id, status);
CREATE INDEX memberships_outlet_status_idx ON memberships (outlet_id, status);
CREATE INDEX audit_events_business_created_idx ON audit_events (business_id, created_at DESC);
CREATE INDEX audit_events_outlet_created_idx ON audit_events (outlet_id, created_at DESC);

CREATE FUNCTION prevent_audit_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only';
END;
$$;

CREATE TRIGGER audit_events_append_only
BEFORE UPDATE OR DELETE ON audit_events
FOR EACH ROW EXECUTE FUNCTION prevent_audit_event_mutation();
