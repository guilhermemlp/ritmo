# Ritmo — Contrato da conta (etapa 4)

> **Status (2026-12-10): implementado.** Login por e-mail e senha (Supabase Auth). Com a conta ligada, tudo o que a pessoa registra é salvo nela sozinho e aparece nos outros aparelhos em que ela entrar. Código em `web/src/lib/sync` e `web/src/components/AccountPanel.tsx`; banco em `web/supabase/schema.sql`.
> Decisões do dono (2026-12-10): conta com e-mail e senha; dados protegidos pela conta (RLS), sem cifragem própria; sincronizar tudo, inclusive as notas do Caderno. Substitui o modelo anterior de frase + código, que nunca foi publicado.

## 1. Princípio

- O app continua **local-first**: o IndexedDB é a fonte primária e o app funciona sem internet. A conta guarda uma cópia de tudo.
- **Opcional.** Sem conta, nada sai do aparelho e nenhuma chamada de rede é feita.
- **Login permanente.** A sessão fica no `localStorage` (chave `ritmo-conta`) e se renova sozinha. Só termina quando a pessoa sai da conta, apaga a conta ou apaga tudo no aparelho.
- **Nada é apagado por padrão.** Entrar junta os registros do aparelho com os da conta. Sair mantém os registros no aparelho e na conta.

## 2. O que vai para a conta

| Tipo (`record_type`) | Conteúdo |
|---|---|
| `checkIn`, `episode`, `note`, `factor`, `pause` | O registro inteiro, em JSON |
| `settings` | Os ajustes, **sem** `privacy.pinHash` (o PIN nunca sai do aparelho) |

## 3. Banco (`web/supabase/schema.sql`)

Tabela `public.records`: `user_id` (dono, `auth.uid()`), `record_type`, `record_id`, `updated_at` (relógio do servidor, cursor de leitura), `deleted` e `data` (jsonb, nulo quando apagado). Chave primária `(user_id, record_type, record_id)`.

- **RLS:** só `authenticated`, e só as linhas com `user_id = auth.uid()`. `anon` não tem acesso.
- **Apagados:** ficam como `deleted = true` por 90 dias, para os outros aparelhos receberem a exclusão. Depois, uma tarefa diária do `pg_cron` remove as linhas. Aparelho que ficar mais de 90 dias sem abrir o app não recebe essas exclusões.
- **Apagar a conta:** `delete_my_account()` (security definer) remove o usuário; os registros saem em cascata.

## 4. Regras de merge (`merge.ts`)

| Registro | Regra |
|---|---|
| Check-in | Campo a campo, o mais recente vence. Mesmo (data, período) em dois aparelhos vira um só, com os blocos de ambos. |
| Notas | O `updatedAt` mais recente vence (empate: o da conta). |
| Episódios, fatores, pausas | O da conta substitui o local, **salvo** se houver alteração local ainda não enviada. |
| Ajustes | Os da conta valem; PIN, onboarding e versão do esquema ficam locais. |
| Exclusão vinda da conta | Apaga no aparelho, salvo se houver alteração local pendente ou se a edição local for posterior. |

## 5. Uso no app

- **Entrar** (Ajustes → Conta, ou "Já tenho conta: entrar" no onboarding): `connectAccount` lê tudo da conta, enfileira todos os registros locais e sincroniza. Se a conta já tem ajustes, os do aparelho não sobem. Aparelho sem registros próprios troca a lista de fatores pela da conta. Fatores padrão usam id fixo (`padrao-<tipo>-<rótulo>`) para não duplicar. Se a conta já tinha registros e o aparelho ainda não fez o onboarding, o app vai direto para Hoje.
- **Criar conta:** se o Supabase pedir confirmação por e-mail, o link volta para `/ajustes/conta`, que liga a conta sozinho. O AppShell não desvia essa rota para o onboarding.
- **Esqueci a senha:** e-mail com link para `/ajustes/conta`, que mostra o campo de senha nova.
- **Quando salva:** ao abrir o app, ao voltar para ele, ao reconectar, a cada 60 s com o app aberto e 2 s depois de cada alteração local (`useAutoSync`). Nunca em paralelo: chamadas durante uma rodada marcam outra ao final (no máximo 3). Sem trabalho em segundo plano com o app fechado.
- **Fila:** os ganchos do Dexie enfileiram cada criação, alteração e exclusão depois do commit, só com a conta ligada. Enquanto o motor grava algo vindo da conta, `withRemoteApply` impede o eco. Limitação conhecida: se o app fechar entre o commit e a gravação na fila, essa alteração só sobe na próxima edição do mesmo registro.
- **Apagar tudo / dados de exemplo:** apagam só no aparelho e saem da conta nele. A conta não muda.
- **Erros:** ficam em `syncMeta.config.lastError` e aparecem em Ajustes → Conta. O app segue funcionando sem internet.

## 6. Configuração

- Vercel: `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (chave publicável, feita para ficar no app). Sem elas, Ajustes → Conta mostra "Indisponível" e o app funciona só no aparelho.
- Supabase → Authentication → URL Configuration: **Site URL** com o endereço do app em produção e `…/ajustes/conta` nas Redirect URLs, para os links de confirmação e de senha nova voltarem ao app.
- O plano grátis pausa o projeto depois de 7 dias sem nenhum acesso.

## 7. Testes

`sync.test.ts` (dois aparelhos na mesma conta, merge, exclusão, edição pendente, fatores e ajustes no aparelho novo, PIN fora da conta, sair, erro de rede, apagar tudo) e `transport.test.ts` (gravação, leitura paginada, erro sem detalhe técnico).

Pendentes: teste com a conta de verdade em dois aparelhos; revisão jurídica antes de abrir para outras pessoas (dado de saúde em servidor de terceiros, `compliance/01`).
