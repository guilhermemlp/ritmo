-- Ritmo: registros salvos na conta (docs/backend-contracts.md).
-- Cada linha é um registro do app (check-in, episódio, nota, fator, pausa ou ajustes) em JSON.
-- Só a própria conta lê e grava as suas linhas (RLS por auth.uid()).
-- Idempotente: pode ser rodado de novo sem perder dados.

-- Modelo anterior (frase + código), nunca usado em produção.
drop table if exists public.sync_records;
drop function if exists public.sync_records_touch();

create table if not exists public.records (
  user_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  record_type  text        not null
               check (record_type in ('checkIn', 'episode', 'note', 'factor', 'pause', 'settings')),
  record_id    text        not null,
  updated_at   timestamptz not null default now(),   -- relógio do servidor; cursor da leitura
  deleted      boolean     not null default false,   -- apagado no app (mantido 90 dias para os outros aparelhos)
  data         jsonb,                                -- o registro; nulo quando apagado
  primary key (user_id, record_type, record_id)
);

create index if not exists records_user_updated on public.records (user_id, updated_at);

-- Carimbo do servidor em todo insert e update (o app não envia updated_at).
create or replace function public.records_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch
  before insert or update on public.records
  for each row execute function public.records_touch();

alter table public.records enable row level security;

drop policy if exists records_own on public.records;
create policy records_own on public.records
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;

-- Apagar a própria conta: remove o usuário e, em cascata, todos os registros dele.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Registros apagados há mais de 90 dias somem de vez. Aparelho que ficar mais de 90 dias
-- sem abrir o app não recebe essas exclusões.
create extension if not exists pg_cron;
select cron.unschedule('ritmo-tombstones') where exists (select 1 from cron.job where jobname = 'ritmo-tombstones');
select cron.schedule(
  'ritmo-tombstones', '17 4 * * *',
  $$delete from public.records where deleted and updated_at < now() - interval '90 days'$$
);
