-- UK Viral Radar - 14 Dec 2026
-- 1) Put the existing 15 products in the right categories (all were "Home").
-- 2) Add 24 products so every category on the site has a watchlist.
--    The old hand-typed score inputs are set to 0: they are no longer used.
-- 3) Stop the public (anon) key reading "products": the site now reads the
--    table on the server only. Run step 3 AFTER the new code is live.

-- 1
update public.products set category = 'Kitchen' where name in ('Electric Wine Opener','Portable Ice Maker','Portable Blender','Egg Cooker','Smart Water Bottle','Reusable Water Bottle');
update public.products set category = 'Fitness' where name in ('Resistance Bands','Posture Corrector','Neck Massager');
update public.products set category = 'Electronics' where name in ('Mini Thermal Printer','Magnetic Phone Stand','Car Phone Holder','LED Strip Lights');

-- 2
insert into public.products (name, search_keyword, wiki_title, image_query, category, competition, social_growth, sales_signal, ad_growth, creator_growth, competition_penalty)
select v.name, v.kw, v.wiki, v.kw, v.cat, 'MEDIUM', 0, 0, 0, 0, 0
from (values
  ('Smart Plug','smart plug','Smart plug','Electronics'),
  ('Ring Light','ring light','Ring flash','Electronics'),
  ('Wireless Charger','wireless charger','Inductive charging','Electronics'),
  ('Mini Projector','mini projector','Handheld projector','Electronics'),
  ('Power Bank','power bank','','Electronics'),
  ('Bluetooth Tracker','bluetooth tracker','Key finder','Electronics'),
  ('Walking Pad','walking pad','','Fitness'),
  ('Exercise Ball','exercise ball','Exercise ball','Fitness'),
  ('Kettlebell','kettlebell','Kettlebell','Fitness'),
  ('Yoga Mat','yoga mat','Yoga mat','Fitness'),
  ('Skipping Rope','skipping rope','Skipping rope','Fitness'),
  ('Foam Roller','foam roller','Foam roller','Fitness'),
  ('Hair Claw Clips','hair claw clips','','Beauty'),
  ('Gua Sha','gua sha','Gua sha','Beauty'),
  ('Heatless Curlers','heatless curlers','Hair roller','Beauty'),
  ('Makeup Brush Set','makeup brush set','Makeup brush','Beauty'),
  ('Lip Oil','lip oil','Lip gloss','Beauty'),
  ('Scrunchies','scrunchies','Scrunchie','Beauty'),
  ('Air Fryer','air fryer','Air fryer','Kitchen'),
  ('Milk Frother','milk frother','Milk frother','Kitchen'),
  ('Slow Cooker','slow cooker','Slow cooker','Kitchen'),
  ('Vegetable Chopper','vegetable chopper','Mandoline','Kitchen'),
  ('Heated Clothes Airer','heated clothes airer','Clothes horse','Home'),
  ('Electric Blanket','electric blanket','Electric blanket','Home')
) as v(name, kw, wiki, cat)
where not exists (select 1 from public.products p where p.name = v.name);

-- 2b: scores from the old formula are not comparable with the new one, so the
-- first run must not flag every product as "declining".
update public.products set previous_viral_score = null, trend_status = 'stable';

-- 3 (after deploy): remove every policy that lets the public roles read products.
-- do $$ declare r record; begin
--   for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'products' and cmd = 'SELECT' loop
--     execute format('drop policy %I on public.products', r.policyname);
--   end loop; end $$;
-- alter table public.products enable row level security;
-- revoke all on public.products from anon, authenticated;
