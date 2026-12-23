-- Money counts on the café day it moved, so an undone or returned payment needs its own time.
ALTER TABLE payment_allocations ADD COLUMN undone_at timestamptz;

-- Payments that were already undone get their time from the audit log.
UPDATE payment_allocations p
SET undone_at = COALESCE(
  (SELECT min(a.created_at) FROM audit_events a
   WHERE a.action = 'payment.tender.undone' AND a.entity_id = p.order_id::text AND a.metadata->>'paymentId' = p.id::text),
  (SELECT min(a.created_at) FROM audit_events a
   WHERE a.action = 'order.cancelled' AND a.entity_id = p.order_id::text),
  p.created_at)
WHERE p.allocation_state = 'REFUNDED';

ALTER TABLE payment_allocations
  ADD CONSTRAINT payment_allocations_undone_at_check
  CHECK ((allocation_state = 'REFUNDED') = (undone_at IS NOT NULL));

GRANT UPDATE (undone_at) ON TABLE public.payment_allocations TO bros_app;
