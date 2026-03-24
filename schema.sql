-- ================================================================
-- قاعدة بيانات جامع الرحمة — Supabase PostgreSQL
-- ================================================================
-- الخطوات:
-- 1. روح https://supabase.com وانشئ مشروع مجاني
-- 2. افتح SQL Editor والصق هذا الكود كاملاً واضغط RUN
-- 3. انسخ Project URL و anon key من Settings > API
-- 4. ضعهم في Netlify > Site Settings > Environment Variables
-- ================================================================

-- ╔═══════════════════════╗
-- ║  1. جدول الإعدادات   ║
-- ╚═══════════════════════╝
CREATE TABLE IF NOT EXISTS settings (
  id            SERIAL PRIMARY KEY,
  progress      INT     DEFAULT 18 CHECK (progress BETWEEN 0 AND 100),
  whatsapp      TEXT    DEFAULT '+352 661 400 511',
  beneficiary   TEXT    DEFAULT 'Abdulmajid Alshalal',
  iban          TEXT    DEFAULT 'LT04 3250 0040 8591 2664',
  bic           TEXT    DEFAULT 'REVOLT21',
  reference     TEXT    DEFAULT 'Donation - Ar-Rahma Mosque',
  cover_image   TEXT    DEFAULT 'uploads/cover.jpg',
  paypal_url    TEXT    DEFAULT '',
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO settings (id, progress, whatsapp, beneficiary, iban, bic, reference, cover_image)
VALUES (1, 18, '+352 661 400 511', 'Abdulmajid Alshalal',
        'LT04 3250 0040 8591 2664', 'REVOLT21',
        'Donation - Ar-Rahma Mosque', 'uploads/cover.jpg')
ON CONFLICT (id) DO NOTHING;


-- ╔═══════════════════════╗
-- ║  2. جدول التحديثات   ║
-- ╚═══════════════════════╝
CREATE TABLE IF NOT EXISTS updates (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  update_date DATE NOT NULL,
  body        TEXT DEFAULT '',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO updates (title, update_date, body) VALUES
  ('بدء أعمال الأساسات', '2026-02-26',
   'تم البدء بأعمال الحفر وتجهيز القواعد، وسيتم نشر صور دورية لمراحل التقدم.')
ON CONFLICT DO NOTHING;


-- ╔═══════════════════════╗
-- ║  3. جدول الصور       ║
-- ╚═══════════════════════╝
CREATE TABLE IF NOT EXISTS gallery (
  id          SERIAL PRIMARY KEY,
  image_url   TEXT NOT NULL,
  caption     TEXT DEFAULT '',
  sort_order  INT  DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO gallery (image_url, caption, sort_order) VALUES
  ('uploads/site-1.jpg', 'متابعة العمل في الموقع',  1),
  ('uploads/site-2.jpg', 'لوحة المشروع',             2),
  ('uploads/site-3.jpg', 'تجهيز الحديد',             3),
  ('uploads/site-4.jpg', 'صور إضافية من الموقع',    4),
  ('uploads/site-5.jpg', 'التحضير للمرحلة القادمة', 5)
ON CONFLICT DO NOTHING;


-- ╔═══════════════════════╗
-- ║  4. جدول التبرعات    ║
-- ╚═══════════════════════╝
CREATE TABLE IF NOT EXISTS donations (
  id                 SERIAL PRIMARY KEY,
  amount_eur         NUMERIC(10,2) NOT NULL,
  type               TEXT DEFAULT 'once'    CHECK (type   IN ('once','monthly')),
  method             TEXT DEFAULT 'stripe'  CHECK (method IN ('stripe','paypal','bank')),
  stripe_session_id  TEXT UNIQUE,
  paypal_order_id    TEXT,
  status             TEXT DEFAULT 'pending' CHECK (status IN ('pending','completed','failed','refunded')),
  donor_email        TEXT,
  donor_name         TEXT,
  created_at         TIMESTAMPTZ DEFAULT NOW()
);


-- ╔════════════════════════════════╗
-- ║  5. Row Level Security (RLS)  ║
-- ╚════════════════════════════════╝
ALTER TABLE settings  ENABLE ROW LEVEL SECURITY;
ALTER TABLE updates   ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery   ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;

-- قراءة عامة (الزوار)
CREATE POLICY "public read settings" ON settings FOR SELECT USING (true);
CREATE POLICY "public read updates"  ON updates  FOR SELECT USING (true);
CREATE POLICY "public read gallery"  ON gallery  FOR SELECT USING (true);

-- التبرعات: فقط عبر service_role (Netlify Functions) — لا يُقرأ من المتصفح
CREATE POLICY "no public donations"  ON donations FOR ALL USING (false);


-- ╔═══════════════════════════╗
-- ║  6. View: ملخص التبرعات  ║
-- ╚═══════════════════════════╝
CREATE OR REPLACE VIEW donation_summary AS
SELECT
  COUNT(*)                                                           AS total_count,
  COALESCE(SUM(amount_eur), 0)                                       AS total_eur,
  COALESCE(SUM(CASE WHEN type='monthly' THEN amount_eur END), 0)    AS monthly_eur,
  COALESCE(SUM(CASE WHEN type='once'    THEN amount_eur END), 0)    AS once_eur,
  MAX(created_at)                                                    AS last_donation_at
FROM donations
WHERE status = 'completed';
