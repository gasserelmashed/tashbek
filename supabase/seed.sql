-- Hand-written seed data: 20 companies and 8 opportunities.
-- Seed users use the reserved .invalid domain (no email is ever sent to them) and is_seed = true.
-- Deadlines are relative to current_date so the data stays useful. Safe to re-run: it skips existing seed users.
--
-- Coverage: 8 sectors, all 5 stages, 5 countries; one competing pair (two Egyptian SME invoice-finance
-- companies) and one complementary pair (a cold-chain sensor maker and a refrigerated-trucking company).
-- Opportunities: 2 open to everyone, 3 narrow, 1 requiring legal registration, 1 closing in 4 days, 1 expired.

create or replace function pg_temp.seed_user(p_email text, p_locale text default 'ar') returns uuid
language plpgsql as $$
declare uid uuid;
begin
  select id into uid from auth.users where email = p_email;
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p_email, '', now(),
            '{"provider":"email","providers":["email"]}', jsonb_build_object('locale', p_locale), now(), now());
  end if;
  update public.profiles set is_seed = true where id = uid;
  return uid;
end $$;

create or replace function pg_temp.seed_company(
  p_email text, p_name text, p_website text, p_country text, p_city text, p_year int, p_legal public.legal_status, p_reg text,
  p_team public.team_size, p_one_liner text, p_sectors text[], p_model text[], p_stage public.company_stage, p_customer text,
  p_markets text[], p_revenue public.revenue_band, p_funding public.funding_band, p_raising boolean, p_needs text[],
  p_needs_detail text, p_offer text, p_langs text[], p_founder text, p_role text, p_public boolean, p_contact boolean, p_company_matches boolean
) returns void language plpgsql as $$
declare uid uuid := pg_temp.seed_user(p_email);
begin
  if exists (select 1 from public.companies where owner_id = uid) then return; end if;
  insert into public.companies (owner_id, company_name, website, country, city, founded_year, legal_status, registration_country, team_size,
    one_liner, sectors, business_model, stage, customer_description, target_markets, revenue_status, funding_raised, currently_raising,
    needs, needs_detail, what_we_offer, languages, founder_name, founder_role, contact_email, is_public, allow_contact,
    consent_opportunity_emails, consent_company_matches, consent_privacy_at)
  values (uid, p_name, p_website, p_country, p_city, p_year, p_legal, p_reg, p_team, p_one_liner, p_sectors, p_model, p_stage, p_customer,
    p_markets, p_revenue, p_funding, p_raising, p_needs, p_needs_detail, p_offer, p_langs, p_founder, p_role, p_email, p_public, p_contact,
    true, p_company_matches, now());
end $$;

-- ---------------------------------------------------------------- companies
-- Competing pair (same sector, same model, same customer):
select pg_temp.seed_company('fawtara@seed.invalid', 'فاتورة', 'https://fawtara.example.com', 'EG', 'القاهرة', 2022, 'registered', 'EG', '6_10',
  'تمويل فواتير للشركات الصغيرة والمتوسطة في مصر: بنشتري الفاتورة ونصرف 80% من قيمتها خلال 48 ساعة.',
  array['fintech'], array['b2b'], 'early_revenue', 'موردين صغار ومتوسطين في مصر بيبيعوا لسلاسل التجزئة وبيستنوا 90 يوم عشان يتحصّلوا.',
  array['EG'], '100k_1m', '250k_1m', true, array['funding','customers'], 'محتاجين خط تمويل من بنك أو صندوق دين بحوالي مليون دولار.', null,
  array['ar','en'], 'كريم عبد الحميد', 'المؤسس والرئيس التنفيذي', true, true, true);
select pg_temp.seed_company('sayola@seed.invalid', 'سيولة', 'https://sayola.example.com', 'EG', 'الجيزة', 2023, 'registered', 'EG', '2_5',
  'منصة بتموّل فواتير الشركات الصغيرة في مصر وبتصرف لها جزء من قيمة الفاتورة قبل ميعاد السداد.',
  array['fintech'], array['b2b'], 'pre_revenue', 'شركات توريد صغيرة في القاهرة والجيزة عندها فواتير مستحقة على شركات كبيرة.',
  array['EG'], 'none', 'under_50k', true, array['funding','mentorship'], null, null,
  array['ar'], 'منى السيد', 'المؤسسة', true, true, true);

-- Complementary pair (sensors need trucks; trucks want sensors):
select pg_temp.seed_company('bardo@seed.invalid', 'بردو', 'https://bardo.example.com', 'EG', 'الإسكندرية', 2023, 'registered', 'EG', '6_10',
  'حساسات حرارة ورطوبة بتتركب في عربيات وثلاجات نقل الخضار والفاكهة وبتبعت تنبيه لما الحرارة تعدّي الحد.',
  array['agritech','logistics'], array['hardware','saas'], 'early_revenue', 'مصدّرين الخضار والفاكهة في الدلتا اللي بيشحنوا مبرّد للخليج وأوروبا.',
  array['EG','SA','AE'], '10k_100k', '50k_250k', false, array['distribution_partner','customers'], 'محتاجين شركة نقل مبرّد نركّب عندها الحساسات كتجربة.', 'بيانات حرارة لحظية لكل شحنة، وتقرير جودة يتسلّم للمستورد.',
  array['ar','en'], 'يوسف منصور', 'المؤسس', true, true, true);
select pg_temp.seed_company('tabrid@seed.invalid', 'تبريد إكسبريس', 'https://tabrid.example.com', 'EG', 'العاشر من رمضان', 2021, 'registered', 'EG', '26_50',
  'أسطول 40 عربية نقل مبرّد بين المزارع والموانئ في مصر، بنحجز الشحنة أونلاين ونتابعها لحد التسليم.',
  array['logistics'], array['b2b','services'], 'growth', 'مصدّرين ومصانع أغذية محتاجين نقل مبرّد من المزرعة أو المصنع لميناء الإسكندرية أو دمياط.',
  array['EG'], '100k_1m', '250k_1m', false, array['technical_partner','market_entry'], 'عايزين نثبت للعملاء إن الحرارة فضلت سليمة طول الرحلة.', 'أسطول نقل مبرّد وشبكة عملاء مصدّرين في الدلتا.',
  array['ar'], 'هشام فوزي', 'المدير التنفيذي', true, true, true);

select pg_temp.seed_company('dawaey@seed.invalid', 'دوائي', 'https://dawaey.example.com', 'EG', 'القاهرة', 2022, 'registered', 'EG', '11_25',
  'تطبيق بيخلي الصيدليات المستقلة تطلب الأدوية من أكتر من موزع وتقارن الأسعار وتستلم في نفس اليوم.',
  array['healthtech','ecommerce'], array['marketplace','b2b'], 'early_revenue', 'صيدليات مستقلة في القاهرة والجيزة فيها من 1 لـ3 صيادلة بتطلب بضاعة كل أسبوع.',
  array['EG'], '100k_1m', '250k_1m', true, array['funding','commercial_talent'], null, 'شبكة 600 صيدلية بتطلب أسبوعيًا.',
  array['ar'], 'نور حسن', 'المؤسسة والرئيسة التنفيذية', true, true, true);
select pg_temp.seed_company('tabib@seed.invalid', 'طبيب البيت', null, 'SA', 'الرياض', 2024, 'in_progress', null, '2_5',
  'حجز زيارة دكتور للبيت في الرياض لكبار السن خلال 3 ساعات، مع متابعة الروشتة بعد الزيارة.',
  array['healthtech'], array['b2c','services'], 'prototype', 'أسر في الرياض عندها أب أو أم فوق 65 سنة وصعب ينزلوا العيادة.',
  array['SA'], 'none', 'none', true, array['funding','co_founder','legal_support'], 'محتاجين شريك مؤسس طبيب وترخيص مزاولة.', null,
  array['ar','en'], 'سارة العتيبي', 'المؤسسة', true, false, false);
select pg_temp.seed_company('harfi@seed.invalid', 'حرفي', 'https://harfi.example.com', 'EG', 'أسيوط', 2023, 'not_registered', null, '2_5',
  'دروس فيديو قصيرة على الموبايل بتعلّم الكهرباء والسباكة لشباب الصعيد وبتوصّلهم بشغل بعد الشهادة.',
  array['edtech','hr_tech'], array['b2c'], 'pre_revenue', 'شباب من 18 لـ30 سنة في الصعيد خلّصوا دبلوم وبيدوّروا على حرفة.',
  array['EG'], 'none', 'none', false, array['funding','mentorship','visibility'], null, null,
  array['ar'], 'أحمد رجب', 'المؤسس', true, true, false);
select pg_temp.seed_company('qalam@seed.invalid', 'قلم', 'https://qalam.example.com', 'JO', 'عمّان', 2021, 'registered', 'JO', '11_25',
  'نظام تصحيح امتحانات الرياضيات المكتوبة بخط اليد بالذكاء الاصطناعي للمدارس الخاصة، بيوفّر 6 ساعات أسبوعيًا للمدرّس.',
  array['edtech','ai_ml'], array['saas','b2b'], 'early_revenue', 'مدارس خاصة في الأردن والخليج فيها من 300 لـ2000 طالب.',
  array['JO','SA','AE'], '100k_1m', '250k_1m', true, array['market_entry','customers'], 'عايزين ندخل السوق السعودي مع شريك توزيع للمدارس.', 'نموذج قراءة خط اليد العربي للأرقام والمعادلات.',
  array['ar','en'], 'ليلى حداد', 'الرئيسة التنفيذية', true, true, true);
select pg_temp.seed_company('wasla@seed.invalid', 'وصلة', 'https://wasla.example.com', 'EG', 'القاهرة', 2020, 'registered', 'EG', '26_50',
  'توصيل طلبات المتاجر الإلكترونية في نفس اليوم داخل القاهرة مع تحصيل الدفع عند الاستلام وتحويله خلال يومين.',
  array['logistics','ecommerce'], array['b2b','services'], 'growth', 'متاجر إلكترونية صغيرة على إنستجرام وشوبيفاي بتبعت من 50 لـ500 طلب في اليوم.',
  array['EG'], 'over_1m', '1m_5m', false, array['technical_talent','commercial_talent'], null, 'شبكة توصيل في نفس اليوم في القاهرة الكبرى.',
  array['ar','en'], 'عمر خليل', 'المؤسس', true, true, true);
select pg_temp.seed_company('souq3amal@seed.invalid', 'سوق العمّال', null, 'MA', 'الدار البيضاء', 2024, 'not_registered', null, '1',
  'تطبيق بيوصّل أصحاب ورش النجارة في الدار البيضاء بعمّال يومية مدرّبين ومتقيّمين من ورش تانية.',
  array['hr_tech'], array['marketplace'], 'idea', 'أصحاب ورش نجارة وحدادة صغيرة في الدار البيضاء محتاجين عمالة مؤقتة.',
  array['MA'], 'none', 'none', false, array['co_founder','technical_talent'], 'محتاج شريك مؤسس تقني يبني التطبيق.', null,
  array['ar','fr'], 'ياسين بنعلي', 'المؤسس', true, true, false);
select pg_temp.seed_company('shamsi@seed.invalid', 'شمسي', 'https://shamsi.example.com', 'EG', 'المنيا', 2022, 'registered', 'EG', '6_10',
  'تركيب طلمبات ري بالطاقة الشمسية للمزارعين الصغار بالتقسيط الشهري بدل السولار.',
  array['energy_cleantech','agritech'], array['b2c','hardware'], 'early_revenue', 'مزارعين في المنيا وبني سويف عندهم من 3 لـ10 فدان وبيصرفوا على السولار كل شهر.',
  array['EG'], '10k_100k', '50k_250k', true, array['funding','distribution_partner'], 'محتاجين تمويل لتقسيط الطلمبات للمزارعين.', 'بيانات استهلاك مياه وطاقة من 300 مزرعة.',
  array['ar'], 'محمود عبد الله', 'المؤسس', true, true, true);
select pg_temp.seed_company('matbakh@seed.invalid', 'مطبخ الحي', 'https://matbakh.example.com', 'AE', 'دبي', 2023, 'registered', 'AE', '11_25',
  'مطابخ سحابية في دبي بتطبخ أكل بيتي مصري وشامي وتوصّله للمكاتب في وقت الغدا باشتراك شهري.',
  array['foodtech'], array['b2c','b2b'], 'early_revenue', 'موظفين عرب في مكاتب دبي بيطلبوا غدا كل يوم وعايزين أكل بيتي بسعر ثابت.',
  array['AE'], '100k_1m', '50k_250k', true, array['funding','workspace'], null, null,
  array['ar','en'], 'رنا شاهين', 'المؤسسة', true, true, false);
select pg_temp.seed_company('aqari@seed.invalid', 'عقاري', 'https://aqari.example.com', 'SA', 'جدة', 2021, 'registered', 'SA', '11_25',
  'نظام لإدارة العقارات المؤجرة بيحصّل الإيجار إلكترونيًا ويتابع طلبات الصيانة للملاك في جدة.',
  array['proptech'], array['saas','b2b'], 'growth', 'ملاك عمارات سكنية في جدة عندهم من 20 لـ200 وحدة مؤجرة.',
  array['SA'], 'over_1m', '1m_5m', false, array['market_entry'], 'عايزين ندخل السوق المصري.', 'خبرة في تحصيل الإيجارات وتكامل مع بوابات الدفع السعودية.',
  array['ar','en'], 'فيصل الحربي', 'الرئيس التنفيذي', true, true, true);
select pg_temp.seed_company('amin@seed.invalid', 'أمين', null, 'EG', 'القاهرة', 2024, 'in_progress', null, '2_5',
  'فحص تلقائي لثغرات مواقع المتاجر الإلكترونية الصغيرة بتقرير شهري بالعربي وخطوات إصلاح بسيطة.',
  array['cybersecurity','saas_enterprise'], array['saas'], 'prototype', 'متاجر إلكترونية مصرية صغيرة على ووكومرس مفيهاش حد متخصص في الأمن.',
  array['EG','SA'], 'none', 'under_50k', true, array['customers','mentorship'], null, 'فحص أمني مجاني لمنصات الشركات الناشئة.',
  array['ar','en'], 'دينا فاروق', 'المؤسسة', true, true, true);
select pg_temp.seed_company('qissa@seed.invalid', 'قصة', 'https://qissa.example.com', 'JO', 'إربد', 2022, 'registered', 'JO', '6_10',
  'تطبيق قصص صوتية تفاعلية بالعربي للأطفال من 4 لـ9 سنين باشتراك شهري للأسرة.',
  array['media_content','edtech'], array['b2c'], 'early_revenue', 'أهالي عرب في الخليج والأردن عايزين محتوى عربي لأطفالهم بدل الإنجليزي.',
  array['JO','SA','AE','KW'], '10k_100k', '50k_250k', true, array['funding','distribution_partner'], 'عايزين شراكة مع شركة اتصالات للدفع من الرصيد.', 'مكتبة 400 قصة عربية مسجّلة بأصوات محترفة.',
  array['ar'], 'هبة النجار', 'المؤسسة', true, true, true);
select pg_temp.seed_company('mezan@seed.invalid', 'ميزان', 'https://mezan.example.com', 'EG', 'القاهرة', 2023, 'registered', 'EG', '2_5',
  'عقود جاهزة بالعربي للشركات الناشئة المصرية مع مراجعة محامي خلال 48 ساعة بسعر ثابت.',
  array['legaltech'], array['b2b','services'], 'pre_revenue', 'شركات ناشئة مصرية في أول سنتين محتاجة عقود شركاء وموظفين واتفاقيات سرية.',
  array['EG'], 'under_10k', 'none', false, array['customers','visibility'], null, 'مراجعة قانونية لعقود الشراكة بين الشركات.',
  array['ar'], 'طارق سليم', 'المؤسس', true, true, true);
select pg_temp.seed_company('rasid@seed.invalid', 'راصد', null, 'MA', 'الرباط', 2024, 'not_registered', null, '1',
  'تطبيق بيقرا عدّاد الكهرباء بالكاميرا ويتوقع الفاتورة الشهرية للأسر في المغرب قبل ما تيجي.',
  array['energy_cleantech','ai_ml'], array['b2c'], 'idea', 'أسر في المدن المغربية بتتفاجئ بفاتورة الكهرباء في الصيف.',
  array['MA'], 'none', 'none', false, array['mentorship','technical_talent'], null, null,
  array['ar','fr'], 'سلمى الإدريسي', 'المؤسسة', false, false, false);
select pg_temp.seed_company('mazra3a@seed.invalid', 'مزرعتي', 'https://mazraati.example.com', 'EG', 'الفيوم', 2021, 'registered', 'EG', '11_25',
  'تطبيق بيبيع الخضار من المزارع في الفيوم مباشرة لمطاعم القاهرة بسعر أقل من سوق العبور.',
  array['agritech','ecommerce'], array['marketplace','b2b'], 'growth', 'مطاعم وكافيهات في القاهرة بتشتري خضار يوميًا بأكتر من 2000 جنيه.',
  array['EG'], '100k_1m', '250k_1m', true, array['funding','customers'], null, 'شبكة 80 مزارع في الفيوم وبني سويف.',
  array['ar'], 'إسلام حمدي', 'المؤسس', true, true, true);
select pg_temp.seed_company('masna3@seed.invalid', 'مصنعي', 'https://masnaai.example.com', 'EG', 'السادس من أكتوبر', 2020, 'registered', 'EG', '6_10',
  'نظام متابعة إنتاج للمصانع الصغيرة بيحسب توقف الماكينات وتكلفة كل قطعة من تابلت على خط الإنتاج.',
  array['manufacturing','saas_enterprise'], array['saas','b2b'], 'early_revenue', 'مصانع بلاستيك وتغليف في أكتوبر والعاشر فيها من 20 لـ100 عامل.',
  array['EG','SA'], '10k_100k', '50k_250k', true, array['customers','market_entry'], null, 'تحليل بيانات تشغيل الماكينات للمصانع.',
  array['ar','en'], 'شريف عادل', 'المؤسس', true, true, true);
select pg_temp.seed_company('khayr@seed.invalid', 'خير', null, 'EG', 'القاهرة', 2023, 'in_progress', null, '2_5',
  'منصة بتربط فائض الأكل من الفنادق والمخابز في القاهرة بجمعيات بتوزّعه في نفس اليوم.',
  array['social_impact','foodtech'], array['marketplace'], 'prototype', 'فنادق ومخابز في القاهرة بترمي أكل كل يوم وجمعيات خيرية محتاجاه.',
  array['EG'], 'none', 'none', false, array['funding','visibility','legal_support'], null, null,
  array['ar','en'], 'ملك عزت', 'المؤسسة', true, true, false);

-- ---------------------------------------------------------------- opportunities (created by a seed operator)
do $$
declare op uuid := pg_temp.seed_user('operator@seed.invalid');
begin
  update public.profiles set role = 'operator' where id = op;
  if exists (select 1 from public.opportunities where created_by = op) then return; end if;

  -- Open to everyone (x2)
  insert into public.opportunities (created_by, status, title_ar, title_en, type, organizer_name, organizer_url, description_ar, description_en,
    application_url, deadline, location_type, cost_to_apply, benefit_types, benefit_amount_band)
  values
  (op, 'published', 'مسابقة رواد الأعمال العرب 2027', 'Arab Founders Competition 2027', 'competition', 'شبكة رواد الأعمال العرب', 'https://example.org',
   E'مسابقة مفتوحة لكل الشركات الناشئة العربية في أي مرحلة.\n\n## الجوائز\n- جائزة أولى 50 ألف دولار\n- 3 شهور إرشاد\n\n## التقديم\nفيديو دقيقتين وعرض تقديمي.',
   E'Open to Arab startups at any stage.\n\n## Prizes\n- First prize $50k\n- Three months of mentoring',
   'https://example.org/apply/afc', current_date + 40, 'online', 'free', array['cash_grant','mentorship','visibility'], '10k_50k'),
  (op, 'published', 'رصيد سحابي للشركات الناشئة', 'Startup cloud credits', 'other', 'برنامج الرصيد السحابي', 'https://example.org',
   E'رصيد سحابي لحد 25 ألف دولار ودعم تقني لأي شركة ناشئة عندها منتج أو نموذج أولي.', E'Up to $25k in cloud credits and technical support.',
   'https://example.org/apply/credits', current_date + 75, 'online', 'free', array['credits','training'], '10k_50k');

  -- Narrow (x3)
  insert into public.opportunities (created_by, status, title_ar, title_en, type, organizer_name, description_ar, application_url, deadline,
    location_type, location_country, location_city, cost_to_apply, benefit_types, benefit_amount_band, takes_equity, equity_percentage,
    eligible_sectors, eligible_stages, eligible_countries, max_funding_raised)
  values
  (op, 'published', 'مسرّعة التكنولوجيا المالية - القاهرة', 'Cairo Fintech Accelerator', 'accelerator', 'مسرّعة القاهرة المالية',
   E'برنامج 12 أسبوع لشركات التكنولوجيا المالية في مصر.\n\n- استثمار 100 ألف دولار مقابل 7%\n- وصول لبنوك شريكة',
   'https://example.org/apply/cfa', current_date + 30, 'in_person', 'EG', 'القاهرة', 'free', array['equity_investment','mentorship','market_access'], '50k_250k', true, '7%',
   array['fintech'], array['pre_revenue','early_revenue'], array['EG'], '250k_1m'),
  (op, 'published', 'منحة الزراعة الذكية', 'Smart Agriculture Grant', 'grant', 'صندوق الأمن الغذائي',
   E'منحة لا تُرد للشركات اللي بتحل مشاكل المزارعين الصغار في مصر والأردن والمغرب: المياه، الطاقة، والفاقد بعد الحصاد.',
   'https://example.org/apply/agri', current_date + 50, 'online', null, null, 'free', array['cash_grant','mentorship'], '10k_50k', false, null,
   array['agritech','energy_cleantech'], null, array['EG','JO','MA'], null),
  (op, 'published', 'معسكر التعليم الرقمي في الخليج', 'Gulf EdTech Bootcamp', 'bootcamp', 'تحالف التعليم الرقمي',
   E'أسبوعين في الرياض لشركات التعليم الرقمي اللي عايزة تبيع للمدارس في السعودية، مع لقاءات مع مدارس ووزارة.',
   'https://example.org/apply/edtech', current_date + 25, 'in_person', 'SA', 'الرياض', 'free', array['market_access','training','visibility'], 'none', false, null,
   array['edtech'], array['early_revenue','growth'], null, null);

  -- Requires legal registration
  insert into public.opportunities (created_by, status, title_ar, title_en, type, organizer_name, description_ar, application_url, deadline,
    location_type, location_country, location_city, cost_to_apply, benefit_types, benefit_amount_band, requires_legal_registration, min_team_size, eligible_countries)
  values (op, 'published', 'برنامج تصدير الخدمات الرقمية', 'Digital Services Export Programme', 'incubator', 'مجلس تصدير الخدمات',
   E'برنامج 6 شهور للشركات المسجّلة في مصر عشان تبدأ تصدّر خدماتها لأسواق الخليج وأوروبا. لازم سجل تجاري ساري.',
   'https://example.org/apply/export', current_date + 35, 'hybrid', 'EG', 'القاهرة', 'free', array['market_access','training','in_kind'], '10k_50k', true, '2_5', array['EG']);

  -- Closing in 4 days
  insert into public.opportunities (created_by, status, title_ar, title_en, type, organizer_name, description_ar, application_url, deadline,
    location_type, location_country, location_city, cost_to_apply, benefit_types, eligible_stages)
  values (op, 'published', 'معرض الشركات الناشئة - دبي', 'Dubai Startup Expo', 'expo', 'معرض دبي للابتكار',
   E'أجنحة بسعر مخفّض لـ30 شركة ناشئة في معرض دبي، مع جلسات تعارف مع مستثمرين.', 'https://example.org/apply/expo', current_date + 4,
   'in_person', 'AE', 'دبي', 'paid', array['visibility','market_access'], array['early_revenue','growth']);

  -- Expired (closed)
  insert into public.opportunities (created_by, status, title_ar, title_en, type, organizer_name, description_ar, application_url, deadline,
    location_type, cost_to_apply, benefit_types)
  values (op, 'closed', 'هاكاثون الصحة الرقمية', 'Digital Health Hackathon', 'competition', 'تحالف الصحة الرقمية',
   E'هاكاثون 48 ساعة لحلول الصحة الرقمية.', 'https://example.org/apply/health', current_date - 10, 'online', 'free', array['cash_grant']);
end $$;
