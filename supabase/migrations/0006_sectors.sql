-- Sector taxonomy. A table, not a hard-coded array, so it can be extended without a deploy.
insert into public.sectors (slug, name_ar, name_en, sort_order) values
  ('fintech', 'التقنية المالية', 'Fintech', 10),
  ('ecommerce', 'التجارة الإلكترونية', 'E-commerce', 20),
  ('logistics', 'اللوجستيات', 'Logistics', 30),
  ('healthtech', 'التقنية الصحية', 'Healthtech', 40),
  ('edtech', 'تقنيات التعليم', 'Edtech', 50),
  ('agritech', 'التقنية الزراعية', 'Agritech', 60),
  ('proptech', 'التقنية العقارية', 'Proptech', 70),
  ('traveltech', 'تقنيات السفر', 'Traveltech', 80),
  ('foodtech', 'تقنيات الغذاء', 'Foodtech', 90),
  ('energy_cleantech', 'الطاقة والتقنية النظيفة', 'Energy & cleantech', 100),
  ('ai_ml', 'الذكاء الاصطناعي وتعلّم الآلة', 'AI & machine learning', 110),
  ('saas_enterprise', 'برمجيات الشركات', 'SaaS & enterprise', 120),
  ('cybersecurity', 'الأمن السيبراني', 'Cybersecurity', 130),
  ('gaming', 'الألعاب', 'Gaming', 140),
  ('media_content', 'الإعلام والمحتوى', 'Media & content', 150),
  ('hr_tech', 'تقنيات الموارد البشرية', 'HR tech', 160),
  ('legaltech', 'التقنية القانونية', 'Legaltech', 170),
  ('insurtech', 'تقنية التأمين', 'Insurtech', 180),
  ('manufacturing', 'التصنيع', 'Manufacturing', 190),
  ('retail_tech', 'تقنيات التجزئة', 'Retail tech', 200),
  ('mobility', 'التنقل', 'Mobility', 210),
  ('social_impact', 'الأثر الاجتماعي', 'Social impact', 220),
  ('web3', 'ويب 3', 'Web3', 230),
  ('other', 'أخرى', 'Other', 990)
on conflict (slug) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, sort_order = excluded.sort_order;

-- Backfill profiles for accounts created before this schema existed.
insert into public.profiles (id, email) select id, email from auth.users on conflict (id) do nothing;
