-- The booking reference is immutable and gives staff a stable cursor for older records.
CREATE UNIQUE INDEX agency_booking_reference ON bookings (agency_id, reference DESC);
CREATE INDEX agency_closed_bookings ON bookings (agency_id, reference DESC)
  WHERE status IN ('returned', 'cancelled', 'expired');
CREATE INDEX agency_unanswered_requests ON trip_requests (agency_id, booking_id)
  WHERE answer IS NULL AND decision IS NULL;
