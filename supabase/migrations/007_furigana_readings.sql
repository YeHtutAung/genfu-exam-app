-- ============================================================
-- 007_furigana_readings.sql
-- Furigana (hiragana readings over kanji) for existing questions.
--
-- The original *_jp text is never changed. Readings are stored beside it
-- as marked-up copies of the same text, e.g. "安全な{間隔|かんかく}をあける".
--   questions.furigana      -> { "question": "...", "hint": "...", "scenario_context": "..." }
--   sub_questions.furigana  -> { "text": "..." }
-- A missing key (or a null column) means "show the plain text".
-- ============================================================

alter table public.questions
  add column if not exists furigana jsonb,
  add column if not exists furigana_updated_at timestamptz;

alter table public.sub_questions
  add column if not exists furigana jsonb;

-- Existing select policies already cover the new columns for learners;
-- writes go through the admin-only /api/readings endpoint (service role).

-- ------------------------------------------------------------
-- furigana_glossary: fixed readings for traffic terms the automatic
-- reader gets wrong (or that admins want read a particular way).
-- Longest matching term wins when readings are generated.
-- ------------------------------------------------------------
create table if not exists public.furigana_glossary (
  id          uuid primary key default gen_random_uuid(),
  term        text not null unique,
  reading     text not null,
  created_at  timestamptz not null default now(),
  constraint furigana_glossary_term_has_kanji check (term ~ '[一-龯々〆ヵヶ]'),
  constraint furigana_glossary_reading_is_kana check (reading ~ '^[ぁ-ゖァ-ヺー]+$')
);

alter table public.furigana_glossary enable row level security;

create policy "furigana_glossary: admin read"
  on public.furigana_glossary for select
  using (public.is_admin());

create policy "furigana_glossary: admin insert"
  on public.furigana_glossary for insert
  with check (public.is_admin());

create policy "furigana_glossary: admin update"
  on public.furigana_glossary for update
  using (public.is_admin());

create policy "furigana_glossary: admin delete"
  on public.furigana_glossary for delete
  using (public.is_admin());

-- Starter terms: words the automatic reader split or misread in Test 3,
-- plus common driving-test compounds.
insert into public.furigana_glossary (term, reading) values
  ('空走距離', 'くうそうきょり'),
  ('制動距離', 'せいどうきょり'),
  ('停止距離', 'ていしきょり'),
  ('前照灯', 'ぜんしょうとう'),
  ('尾灯', 'びとう'),
  ('灯火', 'とうか'),
  ('前輪', 'ぜんりん'),
  ('後輪', 'こうりん'),
  ('内輪差', 'ないりんさ'),
  ('原動機付自転車', 'げんどうきつきじてんしゃ'),
  ('砂利道', 'じゃりみち'),
  ('路側帯', 'ろそくたい'),
  ('車両通行帯', 'しゃりょうつうこうたい'),
  ('方向指示器', 'ほうこうしじき'),
  ('警音器', 'けいおんき'),
  ('一方通行', 'いっぽうつうこう'),
  ('一時停止', 'いちじていし'),
  ('二段階右折', 'にだんかいうせつ'),
  ('安全地帯', 'あんぜんちたい'),
  ('優先道路', 'ゆうせんどうろ'),
  ('横断歩道', 'おうだんほどう'),
  ('徐行', 'じょこう'),
  ('原付', 'げんつき')
on conflict (term) do nothing;
