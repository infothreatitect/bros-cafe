-- Create the limited application login with plain SQL.
-- Neon grants neon_superuser only to roles created through Console/CLI/API.
-- Run this only after the database migrations have created the tables.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bros_app'
  ) THEN
    EXECUTE 'CREATE ROLE bros_app LOGIN PASSWORD ''REPLACE_WITH_STRONG_PASSWORD''';
  END IF;
END;
$$;

ALTER ROLE bros_app
  LOGIN
  NOSUPERUSER
  NOCREATEDB
  NOCREATEROLE
  NOINHERIT
  NOREPLICATION
  NOBYPASSRLS;

DO $$
BEGIN
  EXECUTE format(
    'GRANT CONNECT ON DATABASE %I TO bros_app',
    current_database()
  );
END;
$$;

GRANT USAGE ON SCHEMA public TO bros_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM bros_app;

-- Read-only tenant and identity tables.
GRANT SELECT ON TABLE
  public.businesses,
  public.outlets,
  public.users,
  public.memberships,
  public.menu_categories,
  public.menu_modifiers
TO bros_app;

-- Menu writes are used by owner/manager Functions.
GRANT SELECT, INSERT, UPDATE ON TABLE public.menu_items TO bros_app;

-- Operational tables used by the Functions API.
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

-- Audit events are append-only for the application role.
GRANT SELECT, INSERT ON TABLE public.audit_events TO bros_app;

