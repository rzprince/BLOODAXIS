-- ============================================================================
-- BLOODAXIS Demonstration Seed Data (Bangladesh Administrative Hierarchy)
-- Note: Additional academic demo accounts, facilities, and inventory are seeded
-- idempotently by the Go backend on startup (internal/db/bootstrap.go).
-- ============================================================================

INSERT INTO locations (parent_location_id, location_name, location_level, latitude, longitude) VALUES
(NULL, 'Dhaka Division', 'division', 23.8103, 90.4125),
(NULL, 'Chattogram Division', 'division', 22.3569, 91.7832),
(NULL, 'Sylhet Division', 'division', 24.8949, 91.8687),
(NULL, 'Rajshahi Division', 'division', 24.3745, 88.6042)
ON CONFLICT DO NOTHING;

INSERT INTO locations (parent_location_id, location_name, location_level, latitude, longitude)
SELECT location_id, 'Dhaka', 'district', 23.8103, 90.4125 FROM locations WHERE location_name = 'Dhaka Division'
ON CONFLICT DO NOTHING;

INSERT INTO locations (parent_location_id, location_name, location_level, latitude, longitude)
SELECT location_id, 'Chattogram', 'district', 22.3569, 91.7832 FROM locations WHERE location_name = 'Chattogram Division'
ON CONFLICT DO NOTHING;

INSERT INTO locations (parent_location_id, location_name, location_level, latitude, longitude)
SELECT location_id, 'Sylhet', 'district', 24.8949, 91.8687 FROM locations WHERE location_name = 'Sylhet Division'
ON CONFLICT DO NOTHING;

INSERT INTO locations (parent_location_id, location_name, location_level, latitude, longitude)
SELECT location_id, v.name, 'upazila', v.lat, v.lng
FROM locations, (VALUES
  ('Dhanmondi', 23.7461, 90.3742),
  ('Shahbagh', 23.7389, 90.3958),
  ('Ramna', 23.7330, 90.4024),
  ('Mohammadpur', 23.7662, 90.3589),
  ('Banani', 23.7937, 90.4066),
  ('Uttara', 23.8759, 90.3795),
  ('Mirpur', 23.8069, 90.3687),
  ('Gulshan', 23.7925, 90.4078)
) AS v(name, lat, lng)
WHERE locations.location_name = 'Dhaka' AND locations.location_level = 'district'
ON CONFLICT DO NOTHING;

INSERT INTO locations (parent_location_id, location_name, location_level, latitude, longitude)
SELECT location_id, 'Panchlaish', 'upazila', 22.3614, 91.8325
FROM locations WHERE location_name = 'Chattogram' AND location_level = 'district'
ON CONFLICT DO NOTHING;
