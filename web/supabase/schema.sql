-- Ritmo: espelho cifrado do sync opcional (docs/backend-contracts.md §3).
-- Só texto cifrado e metadados. Nenhum dado em claro.
-- Não aplicado em nenhum projeto ainda: depende da decisão 7.1 (identidade) e da revisão LGPD.

create table if not exists public.sync_records (
  owner_key    text        not null,                 -- derivado da frase; não permite decifrar
  record_type  text        not null
               check (record_type in ('checkIn', 'episode', 'note', 'factor', 'pause', 'settings')),
  record_id    text        not null,
  updated_at   timestamptz not null default now(),   -- relógio do servidor; cursor do pull
  deleted      boolean     not null default false,   -- tombstone
  iv           text        not null default '',      -- base64, 12 bytes (vazio se deleted)
  ciphertext   text        not null default '',      -- base64 AES-GCM (vazio se deleted)
  primary key (owner_key, record_type, record_id)
);

create index if not exists sync_records_owner_updated
  on public.sync_records (owner_key, updated_at);

-- Carimbo do servidor em todo insert e update (o cliente não envia updated_at).
create or replace function public.sync_records_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists sync_records_touch on public.sync_records;
create trigger sync_records_touch
  before insert or update on public.sync_records
  for each row execute function public.sync_records_touch();

-- RLS: acesso só às linhas cujo owner_key bate com o cabeçalho X-Ritmo-Owner enviado pelo app.
-- Sem esse cabeçalho, nada é visível. Isso impede listar donos alheios com a chave pública.
alter table public.sync_records enable row level security;

drop policy if exists sync_records_by_owner on public.sync_records;
create policy sync_records_by_owner on public.sync_records
  for all to anon, authenticated
  using (owner_key = (current_setting('request.headers', true)::json ->> 'x-ritmo-owner'))
  with check (owner_key = (current_setting('request.headers', true)::json ->> 'x-ritmo-owner'));

-- Limitação conhecida: quem souber o owner_key pode ler e apagar as linhas desse espaço
-- (são só ciphertexts). A decisão 7.1 pode trocar isto por uma função de servidor.
