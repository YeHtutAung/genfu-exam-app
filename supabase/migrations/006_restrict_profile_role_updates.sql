-- ============================================================
-- 006 — only admins may change profiles.role
-- ============================================================
-- The policy created in 001 declared `using` only. When an UPDATE policy
-- omits `with check`, Postgres applies the `using` expression to the NEW row
-- as well — and `auth.uid() = id` stays true after the row's role changes,
-- so any authenticated user could promote themselves with the public anon key:
--
--     supabase.from('profiles').update({ role: 'admin' }).eq('id', myUserId)
--
-- The explicit `with check` below pins a non-admin's row to role 'user' while
-- still allowing them to update their own email. Admins are unaffected, and
-- the service role bypasses RLS, so the Edge Functions keep working.

drop policy if exists "profiles: user update own" on public.profiles;

create policy "profiles: user update own"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (
    public.is_admin()
    or (auth.uid() = id and role = 'user')
  );
