-- Staff allocation has its own revision. It cannot invalidate prices or uploaded photos.
ALTER TABLE bookings
  ADD COLUMN assigned_to uuid,
  ADD COLUMN handover_version integer NOT NULL DEFAULT 1,
  ADD FOREIGN KEY (agency_id,assigned_to) REFERENCES staff(agency_id,id),
  ADD CHECK(assigned_to IS NULL OR status IN ('confirmed','out'));

CREATE FUNCTION reset_handover() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status OR OLD.vehicle_id IS DISTINCT FROM NEW.vehicle_id THEN
    NEW.assigned_to := NULL;
    NEW.handover_version := OLD.handover_version+1;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reset_handover_assignment BEFORE UPDATE OF status,vehicle_id ON bookings
  FOR EACH ROW EXECUTE FUNCTION reset_handover();
CREATE INDEX assigned_handovers ON bookings(agency_id,assigned_to) WHERE assigned_to IS NOT NULL;
