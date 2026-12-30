-- Recent owner register. Historical bookings can remain outside the desk snapshot.
CREATE INDEX ledger_register_period ON ledger (agency_id, recorded_at)
  WHERE kind IN ('rental','rentalRefund','collect','refund','approve') AND method <> 'opening';
