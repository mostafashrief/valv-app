-- Schedule levels + sources (Dec 2026, Launch-Plan-v2 part A)
-- data_source: 'official_dealer' | 'manufacturer_manual' | 'estimated'
ALTER TABLE maintenance_schedules ADD COLUMN IF NOT EXISTS source_url text;
COMMENT ON COLUMN maintenance_schedules.data_source IS
  'official_dealer = Egypt/ME official document; manufacturer_manual = owner''s manual, same engine, other market; estimated = sourced estimate';

-- Value-first setup: people can suggest a missing car before signing in.
DROP POLICY IF EXISTS "Anyone can suggest a car anonymously" ON car_suggestions;
CREATE POLICY "Anyone can suggest a car anonymously"
  ON car_suggestions FOR INSERT TO anon
  WITH CHECK (user_id IS NULL);
