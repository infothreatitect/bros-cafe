-- Printed on the bill. Filled in by npm run setup:outlet; a missing one is left off.
ALTER TABLE outlets
  ADD COLUMN address text,
  ADD COLUMN phone text,
  ADD COLUMN fssai_number text CHECK (fssai_number ~ '^[0-9]{14}$');

ALTER TABLE orders ADD COLUMN cancel_reason text;

-- A payment is never deleted or changed, only undone with a reason.
ALTER TABLE payment_allocations
  ADD COLUMN undo_reason text,
  ADD CONSTRAINT payment_allocations_undo_reason_check
  CHECK (allocation_state <> 'REFUNDED' OR undo_reason IS NOT NULL);

GRANT UPDATE (allocation_state, undo_reason) ON TABLE public.payment_allocations TO bros_app;
