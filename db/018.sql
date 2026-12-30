-- A site is opt-in. Retain its address on withdrawal so another agency
-- cannot take over previously shared links.
CREATE TABLE agency_sites (
  agency_id uuid PRIMARY KEY REFERENCES agencies ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  revision integer NOT NULL DEFAULT 1 CHECK(revision > 0),
  published boolean NOT NULL DEFAULT false,
  profile jsonb NOT NULL
);
CREATE TABLE catalogue_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  jpeg bytea NOT NULL,
  FOREIGN KEY(agency_id,vehicle_id) REFERENCES vehicles(agency_id,id) ON DELETE CASCADE
);
CREATE INDEX catalogue_vehicle ON catalogue_images(agency_id,vehicle_id);
CREATE CONSTRAINT TRIGGER workspace_change AFTER INSERT OR UPDATE OR DELETE ON agency_sites
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION touch_workspace();
