CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  zone text NOT NULL,
  demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies,
  name text NOT NULL,
  email text UNIQUE,
  password_hash text,
  role text NOT NULL CHECK (role IN ('owner','employee')),
  disabled boolean NOT NULL DEFAULT false,
  UNIQUE (agency_id,id)
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE TABLE login_attempts (
  email text PRIMARY KEY,
  attempts integer NOT NULL,
  since timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE invites (
  token_hash text PRIMARY KEY,
  agency_id uuid NOT NULL REFERENCES agencies,
  email text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '48 hours',
  UNIQUE (agency_id,email)
);

CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies,
  model text NOT NULL,
  plate text NOT NULL,
  category text NOT NULL,
  picture smallint CHECK (picture BETWEEN 0 AND 8),
  needs_clearance boolean NOT NULL DEFAULT false,
  position bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE (agency_id,plate),
  UNIQUE (agency_id,id)
);

CREATE TYPE booking_status AS ENUM ('hold','confirmed','out','returned','maintenance','cancelled','expired');

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies,
  vehicle_id uuid NOT NULL,
  reference bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001),
  title text NOT NULL,
  phone text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  expires_at timestamptz,
  returned_at timestamptz,
  status booking_status NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  FOREIGN KEY (agency_id,vehicle_id) REFERENCES vehicles (agency_id,id),
  CHECK (starts_at < ends_at),
  CHECK (status <> 'hold' OR expires_at IS NOT NULL),
  EXCLUDE USING gist (
    agency_id WITH =, vehicle_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&
  ) WHERE (status IN ('hold','confirmed','out','maintenance'))
);

CREATE UNIQUE INDEX one_active_rental ON bookings (vehicle_id) WHERE status='out';
CREATE INDEX agency_bookings ON bookings (agency_id,starts_at);

CREATE TABLE activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  agency_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  action text NOT NULL,
  target uuid NOT NULL,
  details jsonb NOT NULL DEFAULT '{}',
  FOREIGN KEY (agency_id,actor_id) REFERENCES staff (agency_id,id)
);

CREATE TABLE commands (
  actor_id uuid NOT NULL REFERENCES staff,
  key uuid NOT NULL,
  fingerprint text NOT NULL,
  response jsonb NOT NULL,
  PRIMARY KEY (actor_id,key)
);
