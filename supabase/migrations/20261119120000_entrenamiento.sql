begin;
create table public.workouts (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id uuid not null,
  data jsonb not null check (jsonb_typeof(data)='object' and data->>'id'=id::text),
  created_at timestamptz not null default now(),
  primary key(user_id,id)
);
alter table public.workouts enable row level security;
revoke all on public.workouts from anon, authenticated;
grant select,insert,update,delete on public.workouts to authenticated;
create policy own_workouts on public.workouts for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
alter table public.calendar_events add column workout_id uuid,
  add constraint event_workout foreign key (user_id,workout_id)
  references public.workouts(user_id,id) on delete restrict;
create index event_workout_idx on public.calendar_events(user_id,workout_id) where workout_id is not null;
commit;
