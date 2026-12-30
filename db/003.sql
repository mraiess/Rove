ALTER TYPE booking_status ADD VALUE 'quote';
ALTER TABLE bookings ADD COLUMN terms jsonb;
ALTER TABLE bookings ADD CONSTRAINT bookings_tenant_id UNIQUE(agency_id,id);

CREATE TABLE agreements (
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  revision integer NOT NULL,
  vehicle_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status booking_status NOT NULL,
  terms jsonb,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (booking_id,revision),
  FOREIGN KEY (agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY (agency_id,vehicle_id) REFERENCES vehicles(agency_id,id)
);
INSERT INTO agreements(agency_id,booking_id,revision,vehicle_id,starts_at,ends_at,status,terms)
  SELECT agency_id,id,revision,vehicle_id,starts_at,ends_at,status,terms FROM bookings;
CREATE FUNCTION record_agreement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO agreements(agency_id,booking_id,revision,vehicle_id,starts_at,ends_at,status,terms)
    VALUES(NEW.agency_id,NEW.id,NEW.revision,NEW.vehicle_id,NEW.starts_at,NEW.ends_at,NEW.status,NEW.terms);
  RETURN NEW;
END;
$$;
CREATE TRIGGER agreement_snapshot AFTER INSERT OR UPDATE OF starts_at, ends_at, vehicle_id, terms, status
  ON bookings FOR EACH ROW EXECUTE FUNCTION record_agreement();

CREATE TABLE ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  revision integer NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK(kind IN ('rental','rentalRefund','collect','refund','review','approve','decline','reverse')),
  amount integer NOT NULL CHECK(amount > 0),
  method text NOT NULL,
  note text NOT NULL,
  target uuid,
  UNIQUE(agency_id,booking_id,id),
  UNIQUE(booking_id,revision),
  UNIQUE(target),
  FOREIGN KEY(agency_id,booking_id,target) REFERENCES ledger(agency_id,booking_id,id),
  FOREIGN KEY(agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY(agency_id,actor_id) REFERENCES staff(agency_id,id)
);
