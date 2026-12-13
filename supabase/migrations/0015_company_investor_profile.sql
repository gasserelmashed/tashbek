-- Investor data for a company: the numbers and answers an investor asks for, all optional.
--
-- Kept in its own table, one row per company, so that:
--   * creating a company never depends on it (a company with no row is a normal company);
--   * it stays private by default. Only the company's owner, the platform team (operators) and the
--     worker can read it. It is not in public.public_companies and accelerators do not see it in
--     public.org_applicants. The coming investors section will decide who else can see what, in one place.
--
-- Money amounts are in the row's `currency`. Percentages are plain numbers (12.5 means 12.5%).

create table public.company_investor_profiles (
  company_id uuid primary key references public.companies(id) on delete cascade,

  -- Company and legal entity
  legal_name text check (legal_name is null or char_length(legal_name) <= 200),
  entity_type text check (entity_type is null or entity_type in
    ('llc','joint_stock','sole_proprietorship','partnership','foreign_holding','non_profit','other')),
  holding_country text check (holding_country is null or holding_country ~ '^[A-Z]{2}$'),
  incorporation_date date,
  employees_full_time int check (employees_full_time is null or employees_full_time between 0 and 1000000),
  employees_part_time int check (employees_part_time is null or employees_part_time between 0 and 1000000),
  planned_hires_12m int check (planned_hires_12m is null or planned_hires_12m between 0 and 1000000),

  -- Founders and team. founders: [{name, role, linkedin_url, equity_pct, full_time}]
  founders jsonb not null default '[]'::jsonb
    check (jsonb_typeof(founders) = 'array' and jsonb_array_length(founders) <= 8),
  team_highlights text check (team_highlights is null or char_length(team_highlights) <= 1500),
  advisors text check (advisors is null or char_length(advisors) <= 1000),
  key_hires_needed text check (key_hires_needed is null or char_length(key_hires_needed) <= 600),

  -- Product and market
  problem text check (problem is null or char_length(problem) <= 1500),
  solution text check (solution is null or char_length(solution) <= 1500),
  product_status text check (product_status is null or product_status in
    ('concept','prototype','mvp','beta','launched','scaling')),
  product_launch_date date,
  competitive_advantage text check (competitive_advantage is null or char_length(competitive_advantage) <= 1500),
  competitors text check (competitors is null or char_length(competitors) <= 1500),
  tam_usd numeric(20,2) check (tam_usd is null or tam_usd >= 0),
  sam_usd numeric(20,2) check (sam_usd is null or sam_usd >= 0),
  som_usd numeric(20,2) check (som_usd is null or som_usd >= 0),
  market_notes text check (market_notes is null or char_length(market_notes) <= 1000),
  ip_notes text check (ip_notes is null or char_length(ip_notes) <= 800),
  demo_url text check (demo_url is null or demo_url ~* '^https?://[^\s]+\.[^\s]+$'),
  pitch_video_url text check (pitch_video_url is null or pitch_video_url ~* '^https?://[^\s]+\.[^\s]+$'),

  -- Business model and go-to-market
  revenue_models text[] check (revenue_models is null or (cardinality(revenue_models) <= 5 and revenue_models <@ array[
    'subscription','transaction_fee','commission','one_time_sale','usage_based','licensing','advertising','services','other'])),
  pricing text check (pricing is null or char_length(pricing) <= 800),
  arpu numeric(20,2) check (arpu is null or arpu >= 0),
  avg_contract_value numeric(20,2) check (avg_contract_value is null or avg_contract_value >= 0),
  sales_cycle_days int check (sales_cycle_days is null or sales_cycle_days between 0 and 3650),
  go_to_market text check (go_to_market is null or char_length(go_to_market) <= 1500),
  key_partnerships text check (key_partnerships is null or char_length(key_partnerships) <= 1000),

  -- Traction. monthly_metrics: [{month 'YYYY-MM', revenue, customers, active_users, burn}]
  currency text not null default 'EGP' check (currency in
    ('EGP','USD','EUR','GBP','SAR','AED','KWD','QAR','BHD','OMR','JOD','MAD','TND','NGN','KES')),
  metrics_as_of date,
  mrr numeric(20,2) check (mrr is null or mrr >= 0),
  arr numeric(20,2) check (arr is null or arr >= 0),
  revenue_last_12m numeric(20,2) check (revenue_last_12m is null or revenue_last_12m >= 0),
  revenue_last_fiscal_year numeric(20,2) check (revenue_last_fiscal_year is null or revenue_last_fiscal_year >= 0),
  revenue_forecast_next_12m numeric(20,2) check (revenue_forecast_next_12m is null or revenue_forecast_next_12m >= 0),
  gmv_monthly numeric(20,2) check (gmv_monthly is null or gmv_monthly >= 0),
  mom_growth_pct numeric(9,2) check (mom_growth_pct is null or mom_growth_pct between -100 and 100000),
  yoy_growth_pct numeric(9,2) check (yoy_growth_pct is null or yoy_growth_pct between -100 and 100000),
  total_customers bigint check (total_customers is null or total_customers >= 0),
  paying_customers bigint check (paying_customers is null or paying_customers >= 0),
  monthly_active_users bigint check (monthly_active_users is null or monthly_active_users >= 0),
  registered_users bigint check (registered_users is null or registered_users >= 0),
  monthly_churn_pct numeric(6,2) check (monthly_churn_pct is null or monthly_churn_pct between 0 and 100),
  net_revenue_retention_pct numeric(7,2) check (net_revenue_retention_pct is null or net_revenue_retention_pct between 0 and 1000),
  gross_margin_pct numeric(7,2) check (gross_margin_pct is null or gross_margin_pct between -1000 and 100),
  traction_highlights text check (traction_highlights is null or char_length(traction_highlights) <= 1500),
  monthly_metrics jsonb not null default '[]'::jsonb
    check (jsonb_typeof(monthly_metrics) = 'array' and jsonb_array_length(monthly_metrics) <= 36),

  -- Unit economics
  cac numeric(20,2) check (cac is null or cac >= 0),
  ltv numeric(20,2) check (ltv is null or ltv >= 0),
  payback_months numeric(6,1) check (payback_months is null or payback_months between 0 and 600),
  contribution_margin_pct numeric(7,2) check (contribution_margin_pct is null or contribution_margin_pct between -1000 and 100),

  -- Finances
  monthly_burn numeric(20,2) check (monthly_burn is null or monthly_burn >= 0),
  cash_in_bank numeric(20,2) check (cash_in_bank is null or cash_in_bank >= 0),
  runway_months numeric(6,1) check (runway_months is null or runway_months between 0 and 600),
  is_profitable boolean,
  net_income_last_12m numeric(20,2),
  breakeven_target date,

  -- Funding history and cap table.
  -- funding_rounds: [{round, month 'YYYY-MM', amount, instrument, post_money_valuation, lead_investor, investors}]
  total_raised numeric(20,2) check (total_raised is null or total_raised >= 0),
  funding_rounds jsonb not null default '[]'::jsonb
    check (jsonb_typeof(funding_rounds) = 'array' and jsonb_array_length(funding_rounds) <= 15),
  founders_ownership_pct numeric(5,2) check (founders_ownership_pct is null or founders_ownership_pct between 0 and 100),
  investors_ownership_pct numeric(5,2) check (investors_ownership_pct is null or investors_ownership_pct between 0 and 100),
  esop_pct numeric(5,2) check (esop_pct is null or esop_pct between 0 and 100),
  cap_table_notes text check (cap_table_notes is null or char_length(cap_table_notes) <= 800),

  -- Current raise
  raise_round text check (raise_round is null or raise_round in
    ('pre_seed','seed','bridge','series_a','series_b_plus','grant','other')),
  raise_instrument text check (raise_instrument is null or raise_instrument in
    ('equity','safe','convertible_note','revenue_based','debt','grant','undecided')),
  raise_amount numeric(20,2) check (raise_amount is null or raise_amount >= 0),
  pre_money_valuation numeric(20,2) check (pre_money_valuation is null or pre_money_valuation >= 0),
  valuation_cap numeric(20,2) check (valuation_cap is null or valuation_cap >= 0),
  discount_pct numeric(5,2) check (discount_pct is null or discount_pct between 0 and 100),
  min_ticket numeric(20,2) check (min_ticket is null or min_ticket >= 0),
  committed_amount numeric(20,2) check (committed_amount is null or committed_amount >= 0),
  raise_close_date date,
  use_of_funds text check (use_of_funds is null or char_length(use_of_funds) <= 1500),
  uof_product_pct numeric(5,2) check (uof_product_pct is null or uof_product_pct between 0 and 100),
  uof_marketing_pct numeric(5,2) check (uof_marketing_pct is null or uof_marketing_pct between 0 and 100),
  uof_team_pct numeric(5,2) check (uof_team_pct is null or uof_team_pct between 0 and 100),
  uof_operations_pct numeric(5,2) check (uof_operations_pct is null or uof_operations_pct between 0 and 100),
  uof_other_pct numeric(5,2) check (uof_other_pct is null or uof_other_pct between 0 and 100),
  raise_milestones text check (raise_milestones is null or char_length(raise_milestones) <= 1500),
  investor_types_sought text[] check (investor_types_sought is null or investor_types_sought <@ array[
    'angel','vc','corporate','family_office','accelerator','government','strategic','crowdfunding']),

  -- Documents and the story around the numbers
  pitch_deck_url text check (pitch_deck_url is null or pitch_deck_url ~* '^https?://[^\s]+\.[^\s]+$'),
  data_room_url text check (data_room_url is null or data_room_url ~* '^https?://[^\s]+\.[^\s]+$'),
  financial_model_url text check (financial_model_url is null or financial_model_url ~* '^https?://[^\s]+\.[^\s]+$'),
  one_pager_url text check (one_pager_url is null or one_pager_url ~* '^https?://[^\s]+\.[^\s]+$'),
  why_now text check (why_now is null or char_length(why_now) <= 1000),
  exit_strategy text check (exit_strategy is null or char_length(exit_strategy) <= 1000),
  key_risks text check (key_risks is null or char_length(key_risks) <= 1000),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint ownership_total check (
    coalesce(founders_ownership_pct, 0) + coalesce(investors_ownership_pct, 0) + coalesce(esop_pct, 0) <= 100.01),
  constraint use_of_funds_total check (
    coalesce(uof_product_pct, 0) + coalesce(uof_marketing_pct, 0) + coalesce(uof_team_pct, 0)
    + coalesce(uof_operations_pct, 0) + coalesce(uof_other_pct, 0) <= 100.01),
  constraint json_size check (
    pg_column_size(founders) + pg_column_size(monthly_metrics) + pg_column_size(funding_rounds) <= 64000)
);

comment on table public.company_investor_profiles is
  'Optional investor data per company. Private: owner, operators and the worker only (see RLS).';

create or replace function private.company_investor_profiles_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.company_id := old.company_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger company_investor_profiles_before_write before insert or update on public.company_investor_profiles
  for each row execute function private.company_investor_profiles_before_write();

-- Row-level security: the owning founder reads and writes their own row; operators read; the worker does all.
alter table public.company_investor_profiles enable row level security;

create policy company_investor_profiles_select on public.company_investor_profiles for select
  using (company_id = (select private.my_company_id()) or (select private.is_operator()) or (select private.is_worker()));
create policy company_investor_profiles_insert on public.company_investor_profiles for insert
  with check (company_id = (select private.my_company_id()) or (select private.is_worker()));
create policy company_investor_profiles_update on public.company_investor_profiles for update
  using (company_id = (select private.my_company_id()) or (select private.is_worker()))
  with check (company_id = (select private.my_company_id()) or (select private.is_worker()));
create policy company_investor_profiles_delete on public.company_investor_profiles for delete
  using (company_id = (select private.my_company_id()) or (select private.is_worker()));

revoke all on public.company_investor_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.company_investor_profiles to authenticated;
grant all on public.company_investor_profiles to service_role;

-- The founder's data export includes the investor data too.
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'company', (select to_jsonb(c) - 'owner_id' from public.companies c where c.owner_id = auth.uid()),
    'investor_profile', (select to_jsonb(i) from public.company_investor_profiles i where i.company_id = private.my_company_id()),
    'saved_opportunities', (select coalesce(jsonb_agg(jsonb_build_object('opportunity', o.slug, 'saved_at', s.created_at)), '[]')
       from public.saved_opportunities s join public.opportunities o on o.id = s.opportunity_id
      where s.company_id = private.my_company_id()),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'score', m.ai_score, 'reason_ar', m.ai_reason_ar,
        'reason_en', m.ai_reason_en, 'state', m.state, 'feedback', m.feedback, 'created_at', m.created_at)), '[]')
       from public.matches m where (m.company_id = private.my_company_id() or m.other_company_id = private.my_company_id())
        and m.passed_gate and m.state <> 'suppressed'),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title_ar, 'body', n.body_ar, 'created_at', n.created_at)), '[]')
       from public.notifications n where n.user_id = auth.uid())
  );
$$;
