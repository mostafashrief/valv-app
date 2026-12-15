-- Applied to production 2026-11-28. These migrations existed in the repo but had
-- never been run, so push tokens, quiz service notes, booklet uploads and car
-- suggestions all failed to save.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS language text CHECK (language IN ('ar','en'));
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS push_token text;
CREATE INDEX IF NOT EXISTS profiles_push_token_idx ON profiles (push_token) WHERE push_token IS NOT NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS service_notes text;

CREATE TABLE IF NOT EXISTS booklet_uploads (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  car_id      uuid NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  photo_urls  text[] NOT NULL DEFAULT '{}',
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE booklet_uploads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own booklet uploads" ON booklet_uploads;
CREATE POLICY "Users manage own booklet uploads" ON booklet_uploads FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS car_suggestions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  car_name    text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE car_suggestions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users insert own suggestions" ON car_suggestions;
CREATE POLICY "Users insert own suggestions" ON car_suggestions FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users read own suggestions" ON car_suggestions;
CREATE POLICY "Users read own suggestions" ON car_suggestions FOR SELECT USING (auth.uid() = user_id);
