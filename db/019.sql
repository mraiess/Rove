-- A fleet photo belongs to one vehicle. Public copies and inspection evidence
-- have separate identifiers and separate lifetimes.
CREATE TABLE vehicle_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  jpeg bytea NOT NULL,
  thumbnail bytea NOT NULL,
  UNIQUE (agency_id,vehicle_id),
  FOREIGN KEY (agency_id,vehicle_id) REFERENCES vehicles (agency_id,id) ON DELETE CASCADE
);
CREATE CONSTRAINT TRIGGER workspace_change AFTER INSERT OR UPDATE OR DELETE ON vehicle_photos
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION touch_workspace();
