-- Existing reservations retain their exact occupied windows.
ALTER TABLE agencies
  ADD COLUMN settings_version integer NOT NULL DEFAULT 1,
  ADD COLUMN turnaround integer NOT NULL DEFAULT 0 CHECK(turnaround BETWEEN 0 AND 1440),
  ADD COLUMN instructions text NOT NULL DEFAULT '',
  ADD COLUMN currency text NOT NULL DEFAULT 'MAD' CHECK(currency IN ('MAD','EUR','USD','GBP'));

ALTER TABLE bookings
  ADD COLUMN service boolean NOT NULL DEFAULT false,
  ADD COLUMN turnaround integer NOT NULL DEFAULT 0 CHECK(turnaround BETWEEN 0 AND 1440),
  ADD COLUMN blocked_until timestamptz,
  ADD COLUMN instructions text NOT NULL DEFAULT '';
UPDATE bookings b SET blocked_until=ends_at, service=EXISTS(
  SELECT 1 FROM agreements a WHERE a.booking_id=b.id AND a.status='maintenance'
);
ALTER TABLE bookings ALTER COLUMN blocked_until SET NOT NULL;
ALTER TABLE agreements ADD COLUMN instructions text NOT NULL DEFAULT '';

CREATE FUNCTION occupancy_window() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    NEW.service := NEW.status='maintenance';
    IF NEW.service THEN
      NEW.turnaround := 0;
      NEW.instructions := '';
    ELSE
      SELECT turnaround INTO NEW.turnaround FROM agencies WHERE id=NEW.agency_id;
    END IF;
  END IF;
  NEW.blocked_until := NEW.ends_at + make_interval(mins=>NEW.turnaround);
  IF NEW.status::text IN ('hold','quote') THEN
    NEW.expires_at := LEAST(NEW.expires_at,NEW.ends_at);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER occupancy BEFORE INSERT OR UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION occupancy_window();

DO $$
DECLARE old_constraint text;
BEGIN
  SELECT conname INTO STRICT old_constraint FROM pg_constraint
    WHERE conrelid='bookings'::regclass AND contype='x';
  EXECUTE format('ALTER TABLE bookings DROP CONSTRAINT %I',old_constraint);
END;
$$;
ALTER TABLE bookings ADD CONSTRAINT vehicle_occupancy EXCLUDE USING gist (
  agency_id WITH =, vehicle_id WITH =, tstzrange(starts_at,blocked_until,'[)') WITH &&
) WHERE (status IN ('hold','confirmed','out','maintenance'));

CREATE OR REPLACE FUNCTION record_agreement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO agreements(agency_id,booking_id,revision,vehicle_id,starts_at,ends_at,status,terms,instructions)
    VALUES(NEW.agency_id,NEW.id,NEW.revision,NEW.vehicle_id,NEW.starts_at,NEW.ends_at,NEW.status,NEW.terms,NEW.instructions);
  RETURN NEW;
END;
$$;
