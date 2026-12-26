-- =============================================================================
-- Roost — shared household expenses + chores
-- Initial schema
--
-- Access model (MVP):
--   * A household is a capability: whoever knows its unguessable UUID link can
--     read and write it (optionally gated by a household password).
--   * The browser NEVER talks to these tables directly. All reads/writes go
--     through Next.js server code using the service-role key, which checks the
--     link + optional password cookie first.
--   * RLS is therefore ENABLED on every table with NO policies for `anon` /
--     `authenticated`. That means the public anon key cannot list, read or
--     modify anything — nobody can enumerate households by guessing table
--     queries. The service role bypasses RLS by design.
--
-- Money is stored as integer cents (bigint) — never floats.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Short, human-friendly invite code (no ambiguous chars like 0/O, 1/I/L).
create or replace function public.generate_invite_code(len int default 6)
returns text
language plpgsql
volatile
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..len loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

create table public.households (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null check (char_length(btrim(name)) between 1 and 60),
  currency               text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  invite_code            text not null unique,
  optional_password_hash text,
  created_at             timestamptz not null default now()
);

create table public.members (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  archived_at  timestamptz,           -- "removed" members keep their history
  created_at   timestamptz not null default now()
);

-- One active member per name per household (case-insensitive).
create unique index members_household_name_uniq
  on public.members (household_id, lower(btrim(display_name)))
  where archived_at is null;
create index members_household_idx on public.members (household_id, created_at);

-- Recurring expense templates (rent, internet, …). When due, the dashboard
-- shows a one-tap "Log it" reminder which creates a real expense.
create table public.recurring_expenses (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  description   text not null check (char_length(btrim(description)) between 1 and 120),
  amount_cents  bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  paid_by       uuid not null references public.members (id) on delete cascade,
  split_mode    text not null default 'equal' check (split_mode in ('equal', 'custom')),
  splits        jsonb not null,       -- [{ "member_id": uuid, "share_cents": int }]
  interval      text not null check (interval in ('weekly', 'monthly')),
  start_date    date not null,
  cycles        int  not null default 0,  -- how many occurrences have been logged/skipped
  next_due_date date not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);
create index recurring_household_idx
  on public.recurring_expenses (household_id, next_due_date) where active;

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  description  text not null check (char_length(btrim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  paid_by      uuid not null references public.members (id) on delete cascade,
  split_mode   text not null default 'equal' check (split_mode in ('equal', 'custom')),
  receipt_path text,                  -- object path inside the private `receipts` bucket
  spent_on     date not null default current_date,
  recurring_id uuid references public.recurring_expenses (id) on delete set null,
  created_by   uuid references public.members (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index expenses_household_created_idx on public.expenses (household_id, created_at desc);
create index expenses_paid_by_idx on public.expenses (paid_by);

-- Who owes what for each expense. Sum(share_cents) always equals the expense
-- amount (enforced inside the create/update RPCs below).
-- This is the normalized version of "split_between": it supports equal AND
-- custom splits with exact cent accuracy.
create table public.expense_splits (
  expense_id  uuid not null references public.expenses (id) on delete cascade,
  member_id   uuid not null references public.members (id) on delete cascade,
  share_cents bigint not null check (share_cents >= 0),
  primary key (expense_id, member_id)
);
create index expense_splits_member_idx on public.expense_splits (member_id);

create table public.chores (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 80),
  description  text check (description is null or char_length(description) <= 500),
  assigned_to  uuid references public.members (id) on delete set null,
  due_date     date,
  recurrence   text not null default 'none' check (recurrence in ('none', 'weekly', 'monthly')),
  rotate       boolean not null default false,   -- pass to the next person when done
  completed_at timestamptz,
  completed_by uuid references public.members (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index chores_open_idx on public.chores (household_id, due_date nulls last) where completed_at is null;
create index chores_done_idx on public.chores (household_id, completed_at desc) where completed_at is not null;

-- "Settle up" history. from_member paid to_member.
create table public.settlements (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  from_member  uuid not null references public.members (id) on delete cascade,
  to_member    uuid not null references public.members (id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  created_by   uuid references public.members (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (from_member <> to_member)
);
create index settlements_household_idx on public.settlements (household_id, created_at desc);

-- Lightweight activity feed ("Alex added €45 for groceries").
-- Structured payload so the UI can format currency/locale itself.
create table public.activity (
  id           bigint generated always as identity primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  actor_id     uuid references public.members (id) on delete set null,
  kind         text not null,
  payload      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index activity_household_idx on public.activity (household_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Row Level Security: enabled everywhere, no anon/authenticated policies.
-- -----------------------------------------------------------------------------

alter table public.households         enable row level security;
alter table public.members            enable row level security;
alter table public.recurring_expenses enable row level security;
alter table public.expenses           enable row level security;
alter table public.expense_splits     enable row level security;
alter table public.chores             enable row level security;
alter table public.settlements        enable row level security;
alter table public.activity           enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Internal validation helpers
-- -----------------------------------------------------------------------------

create or replace function public._assert_active_member(p_household_id uuid, p_member_id uuid)
returns void
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.members
    where id = p_member_id and household_id = p_household_id and archived_at is null
  ) then
    raise exception 'Member % is not part of this household', p_member_id
      using errcode = 'P0001';
  end if;
end;
$$;

-- Validates a splits array and returns it normalized (zero shares dropped).
create or replace function public._validate_splits(p_household_id uuid, p_amount_cents bigint, p_splits jsonb)
returns jsonb
language plpgsql
as $$
declare
  total bigint;
  cnt   int;
  bad   int;
  dupes int;
begin
  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'Pick at least one person to split with' using errcode = 'P0001';
  end if;

  select coalesce(sum((s->>'share_cents')::bigint), 0),
         count(*),
         count(*) filter (where (s->>'share_cents')::bigint < 0),
         count(*) - count(distinct (s->>'member_id'))
    into total, cnt, bad, dupes
    from jsonb_array_elements(p_splits) s;

  if bad > 0 then
    raise exception 'Shares cannot be negative' using errcode = 'P0001';
  end if;
  if dupes > 0 then
    raise exception 'A person appears twice in the split' using errcode = 'P0001';
  end if;
  if total <> p_amount_cents then
    raise exception 'Shares (%) must add up to the total (%)', total, p_amount_cents using errcode = 'P0001';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_splits) s
    where not exists (
      select 1 from public.members m
      where m.id = (s->>'member_id')::uuid
        and m.household_id = p_household_id
        and m.archived_at is null
    )
  ) then
    raise exception 'Split contains someone who is not in this household' using errcode = 'P0001';
  end if;

  return (
    select jsonb_agg(s) from jsonb_array_elements(p_splits) s
    where (s->>'share_cents')::bigint > 0
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- RPCs (all multi-row writes are atomic)
-- -----------------------------------------------------------------------------

create or replace function public.create_household(
  p_name text,
  p_currency text,
  p_password_hash text,
  p_member_names text[]
)
returns table (household_id uuid, invite_code text)
language plpgsql
as $$
declare
  v_id   uuid;
  v_code text;
  v_name text;
  attempt int := 0;
begin
  loop
    attempt := attempt + 1;
    begin
      insert into public.households (name, currency, invite_code, optional_password_hash)
      values (btrim(p_name), upper(coalesce(p_currency, 'EUR')), public.generate_invite_code(6), p_password_hash)
      returning id, households.invite_code into v_id, v_code;
      exit;
    exception when unique_violation then
      if attempt >= 8 then raise; end if;
    end;
  end loop;

  if p_member_names is not null then
    foreach v_name in array p_member_names loop
      if v_name is not null and btrim(v_name) <> '' then
        insert into public.members (household_id, display_name)
        values (v_id, btrim(v_name))
        on conflict do nothing;
      end if;
    end loop;
  end if;

  insert into public.activity (household_id, kind, payload)
  values (v_id, 'household_created', jsonb_build_object('name', btrim(p_name)));

  return query select v_id, v_code;
end;
$$;

create or replace function public.create_expense(
  p_household_id uuid,
  p_description  text,
  p_amount_cents bigint,
  p_paid_by      uuid,
  p_split_mode   text,
  p_splits       jsonb,
  p_spent_on     date default null,
  p_receipt_path text default null,
  p_created_by   uuid default null,
  p_recurring_id uuid default null
)
returns uuid
language plpgsql
as $$
declare
  v_id     uuid;
  v_splits jsonb;
begin
  perform public._assert_active_member(p_household_id, p_paid_by);
  v_splits := public._validate_splits(p_household_id, p_amount_cents, p_splits);

  insert into public.expenses
    (household_id, description, amount_cents, paid_by, split_mode, receipt_path, spent_on, created_by, recurring_id)
  values
    (p_household_id, btrim(p_description), p_amount_cents, p_paid_by, coalesce(p_split_mode, 'equal'),
     p_receipt_path, coalesce(p_spent_on, current_date), p_created_by, p_recurring_id)
  returning id into v_id;

  insert into public.expense_splits (expense_id, member_id, share_cents)
  select v_id, (s->>'member_id')::uuid, (s->>'share_cents')::bigint
  from jsonb_array_elements(v_splits) s;

  insert into public.activity (household_id, actor_id, kind, payload)
  values (p_household_id, coalesce(p_created_by, p_paid_by), 'expense_added',
          jsonb_build_object('expense_id', v_id, 'description', btrim(p_description),
                             'amount_cents', p_amount_cents, 'paid_by', p_paid_by,
                             'recurring', p_recurring_id is not null));
  return v_id;
end;
$$;

create or replace function public.update_expense(
  p_household_id uuid,
  p_expense_id   uuid,
  p_description  text,
  p_amount_cents bigint,
  p_paid_by      uuid,
  p_split_mode   text,
  p_splits       jsonb,
  p_spent_on     date,
  p_receipt_path text,   -- pass the existing path to keep it, null to remove
  p_actor        uuid default null
)
returns void
language plpgsql
as $$
declare
  v_splits jsonb;
begin
  if not exists (select 1 from public.expenses where id = p_expense_id and household_id = p_household_id) then
    raise exception 'Expense not found' using errcode = 'P0001';
  end if;
  perform public._assert_active_member(p_household_id, p_paid_by);
  v_splits := public._validate_splits(p_household_id, p_amount_cents, p_splits);

  update public.expenses
     set description  = btrim(p_description),
         amount_cents = p_amount_cents,
         paid_by      = p_paid_by,
         split_mode   = coalesce(p_split_mode, 'equal'),
         spent_on     = coalesce(p_spent_on, spent_on),
         receipt_path = p_receipt_path
   where id = p_expense_id;

  delete from public.expense_splits where expense_id = p_expense_id;
  insert into public.expense_splits (expense_id, member_id, share_cents)
  select p_expense_id, (s->>'member_id')::uuid, (s->>'share_cents')::bigint
  from jsonb_array_elements(v_splits) s;

  insert into public.activity (household_id, actor_id, kind, payload)
  values (p_household_id, p_actor, 'expense_edited',
          jsonb_build_object('expense_id', p_expense_id, 'description', btrim(p_description),
                             'amount_cents', p_amount_cents));
end;
$$;

create or replace function public.delete_expense(
  p_household_id uuid,
  p_expense_id   uuid,
  p_actor        uuid default null
)
returns text   -- returns the receipt path (if any) so the caller can delete the file
language plpgsql
as $$
declare
  v_desc    text;
  v_amount  bigint;
  v_receipt text;
begin
  delete from public.expenses
   where id = p_expense_id and household_id = p_household_id
  returning description, amount_cents, receipt_path into v_desc, v_amount, v_receipt;

  if v_desc is null then
    raise exception 'Expense not found' using errcode = 'P0001';
  end if;

  insert into public.activity (household_id, actor_id, kind, payload)
  values (p_household_id, p_actor, 'expense_deleted',
          jsonb_build_object('description', v_desc, 'amount_cents', v_amount));
  return v_receipt;
end;
$$;

-- Adds `n` intervals to a date (month math anchored to the start date so the
-- 31st doesn't drift to the 28th forever after February).
create or replace function public._advance_date(p_start date, p_interval text, p_n int)
returns date
language sql
immutable
as $$
  select case p_interval
    when 'weekly'  then p_start + (7 * p_n)
    when 'monthly' then (p_start + make_interval(months => p_n))::date
    else p_start
  end;
$$;

create or replace function public.create_recurring_expense(
  p_household_id uuid,
  p_description  text,
  p_amount_cents bigint,
  p_paid_by      uuid,
  p_split_mode   text,
  p_splits       jsonb,
  p_interval     text,
  p_start_date   date,
  p_log_first    boolean,      -- also log the first occurrence right now
  p_receipt_path text default null,
  p_created_by   uuid default null
)
returns uuid
language plpgsql
as $$
declare
  v_id     uuid;
  v_splits jsonb;
  v_start  date := coalesce(p_start_date, current_date);
begin
  perform public._assert_active_member(p_household_id, p_paid_by);
  v_splits := public._validate_splits(p_household_id, p_amount_cents, p_splits);

  insert into public.recurring_expenses
    (household_id, description, amount_cents, paid_by, split_mode, splits, interval, start_date, cycles, next_due_date)
  values
    (p_household_id, btrim(p_description), p_amount_cents, p_paid_by, coalesce(p_split_mode, 'equal'),
     v_splits, p_interval, v_start,
     case when p_log_first then 1 else 0 end,
     case when p_log_first then public._advance_date(v_start, p_interval, 1) else v_start end)
  returning id into v_id;

  if p_log_first then
    perform public.create_expense(p_household_id, p_description, p_amount_cents, p_paid_by,
                                  p_split_mode, v_splits, v_start, p_receipt_path, p_created_by, v_id);
  end if;

  return v_id;
end;
$$;

-- Log (or skip) the current occurrence of a recurring expense and move on.
create or replace function public.advance_recurring_expense(
  p_household_id uuid,
  p_recurring_id uuid,
  p_log          boolean,
  p_actor        uuid default null
)
returns uuid
language plpgsql
as $$
declare
  r      public.recurring_expenses;
  v_exp  uuid;
  v_live jsonb;
begin
  select * into r from public.recurring_expenses
   where id = p_recurring_id and household_id = p_household_id and active
   for update;
  if not found then
    raise exception 'Recurring expense not found' using errcode = 'P0001';
  end if;

  if p_log then
    -- Drop people who have since left the household and re-balance equally
    -- if needed, so the template never blocks logging.
    select jsonb_agg(s) into v_live
      from jsonb_array_elements(r.splits) s
     where exists (select 1 from public.members m
                    where m.id = (s->>'member_id')::uuid and m.archived_at is null);

    if v_live is null then
      raise exception 'Everyone in this recurring split has left the household' using errcode = 'P0001';
    end if;

    if (select sum((s->>'share_cents')::bigint) from jsonb_array_elements(v_live) s) <> r.amount_cents then
      select jsonb_agg(jsonb_build_object(
               'member_id', member_id,
               'share_cents', (r.amount_cents / n) + case when rn <= (r.amount_cents % n) then 1 else 0 end))
        into v_live
        from (
          select (s->>'member_id') as member_id,
                 row_number() over () as rn,
                 count(*) over () as n
            from jsonb_array_elements(v_live) s
        ) t;
    end if;

    v_exp := public.create_expense(p_household_id, r.description, r.amount_cents, r.paid_by,
                                   r.split_mode, v_live, r.next_due_date, null, p_actor, r.id);
  end if;

  update public.recurring_expenses
     set cycles        = cycles + 1,
         next_due_date = public._advance_date(start_date, interval, cycles + 1)
   where id = r.id;

  return v_exp;
end;
$$;

create or replace function public.complete_chore(
  p_household_id uuid,
  p_chore_id     uuid,
  p_actor        uuid default null
)
returns uuid   -- id of the next occurrence (for recurring chores), else null
language plpgsql
as $$
declare
  c        public.chores;
  v_next   uuid;
  v_assign uuid;
  v_due    date;
begin
  select * into c from public.chores
   where id = p_chore_id and household_id = p_household_id
   for update;
  if not found then
    raise exception 'Chore not found' using errcode = 'P0001';
  end if;
  if c.completed_at is not null then
    return null;  -- idempotent
  end if;

  update public.chores set completed_at = now(), completed_by = p_actor where id = c.id;

  if c.recurrence <> 'none' then
    v_assign := c.assigned_to;
    if c.rotate then
      -- Next active member after the current assignee (by join order), wrapping around.
      with ordered as (
        select id, row_number() over (order by created_at, id) as rn
          from public.members
         where household_id = p_household_id and archived_at is null
      ), cur as (
        select rn from ordered where id = c.assigned_to
      )
      select coalesce(
               (select o.id from ordered o, cur where o.rn > cur.rn order by o.rn limit 1),
               (select o.id from ordered o order by o.rn limit 1)
             )
        into v_assign;
    end if;

    v_due := public._advance_date(coalesce(c.due_date, current_date), c.recurrence, 1);
    -- If it was very overdue, don't schedule the next one in the past.
    while v_due < current_date loop
      v_due := public._advance_date(v_due, c.recurrence, 1);
    end loop;

    insert into public.chores (household_id, title, description, assigned_to, due_date, recurrence, rotate)
    values (p_household_id, c.title, c.description, v_assign, v_due, c.recurrence, c.rotate)
    returning id into v_next;
  end if;

  insert into public.activity (household_id, actor_id, kind, payload)
  values (p_household_id, p_actor, 'chore_completed',
          jsonb_build_object('chore_id', c.id, 'title', c.title, 'next_assignee', v_assign));
  return v_next;
end;
$$;

-- Undo a completion (only for the most recent completion: removes the
-- auto-created next occurrence if it hasn't been touched).
create or replace function public.reopen_chore(
  p_household_id uuid,
  p_chore_id     uuid,
  p_next_id      uuid default null
)
returns void
language plpgsql
as $$
begin
  update public.chores set completed_at = null, completed_by = null
   where id = p_chore_id and household_id = p_household_id;
  if p_next_id is not null then
    delete from public.chores
     where id = p_next_id and household_id = p_household_id and completed_at is null;
  end if;
  delete from public.activity
   where id = (
     select id from public.activity
      where household_id = p_household_id and kind = 'chore_completed'
        and payload->>'chore_id' = p_chore_id::text
      order by created_at desc limit 1
   );
end;
$$;

create or replace function public.record_settlements(
  p_household_id uuid,
  p_payments     jsonb,    -- [{ "from": uuid, "to": uuid, "amount_cents": int }]
  p_actor        uuid default null
)
returns int
language plpgsql
as $$
declare
  p   jsonb;
  n   int := 0;
begin
  for p in select * from jsonb_array_elements(p_payments) loop
    perform public._assert_active_member(p_household_id, (p->>'from')::uuid);
    perform public._assert_active_member(p_household_id, (p->>'to')::uuid);

    insert into public.settlements (household_id, from_member, to_member, amount_cents, created_by)
    values (p_household_id, (p->>'from')::uuid, (p->>'to')::uuid, (p->>'amount_cents')::bigint, p_actor);

    insert into public.activity (household_id, actor_id, kind, payload)
    values (p_household_id, p_actor, 'settlement',
            jsonb_build_object('from', p->>'from', 'to', p->>'to', 'amount_cents', (p->>'amount_cents')::bigint));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Per-member money totals. The app turns these into net balances with:
--   net = paid - share + settled_out - settled_in
-- Aggregating in SQL keeps balances exact no matter how many expenses exist
-- (no client-side row limits involved). Archived members are included so their
-- outstanding balances never silently disappear.
create or replace function public.household_totals(p_household_id uuid)
returns table (
  member_id   uuid,
  paid_cents  bigint,
  share_cents bigint,
  settled_out bigint,
  settled_in  bigint
)
language sql
stable
as $$
  select
    m.id,
    coalesce((select sum(e.amount_cents) from public.expenses e
               where e.household_id = p_household_id and e.paid_by = m.id), 0)::bigint,
    coalesce((select sum(s.share_cents) from public.expense_splits s
               join public.expenses e on e.id = s.expense_id
               where e.household_id = p_household_id and s.member_id = m.id), 0)::bigint,
    coalesce((select sum(t.amount_cents) from public.settlements t
               where t.household_id = p_household_id and t.from_member = m.id), 0)::bigint,
    coalesce((select sum(t.amount_cents) from public.settlements t
               where t.household_id = p_household_id and t.to_member = m.id), 0)::bigint
  from public.members m
  where m.household_id = p_household_id;
$$;

-- Functions are executable by PUBLIC by default; lock them to the server.
revoke execute on all functions in schema public from public, anon, authenticated;
grant  execute on all functions in schema public to service_role;

-- -----------------------------------------------------------------------------
-- Storage: private bucket for receipt photos (served via short-lived signed
-- URLs after the server checks household access).
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;
