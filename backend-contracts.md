# Ritmo — Contrato de sync opcional (etapa 4, rascunho)

> **Status: rascunho, não implementado.** Só vira contrato depois que as decisões da §7 forem tomadas e a revisão jurídica (`compliance/01`) cobrir a sincronização.
> Entradas: `contracts.md` (modelo, formato de backup e regras de privacidade) e `features.md` (RF-F2-02).

## 1. Princípio

- O app continua **local-first**. O IndexedDB é a fonte primária; o sync é um espelho cifrado.
- **Desligado por padrão.** Ativado só por escolha explícita, com texto de consentimento próprio.
- O servidor guarda **somente texto cifrado** e os metadados da §4. Ele não consegue ler conteúdo.
- Sem sync, o app se comporta exatamente como hoje (regra "Sem rede" de `contracts.md` §1 vale).

## 2. Criptografia no cliente

| Item | Regra (A = assunção a validar) |
|---|---|
| Chave-mestra | Derivada de uma **frase de sincronização** escolhida pela pessoa com PBKDF2-HMAC-SHA-256 via WebCrypto, com salt aleatório de 16 bytes guardado no aparelho e no servidor (salt não é segredo). Iterações: 600 000 (A, recomendação OWASP; medir tempo em celular de entrada). |
| Chave por registro | AES-GCM 256, IV aleatório de 96 bits por cifragem. Nunca reutilizar IV com a mesma chave. |
| Chave fora do servidor | A frase e a chave-mestra nunca são enviadas. |
| Perda da frase | Dados na nuvem ficam irrecuperáveis. Aviso obrigatório na ativação e opção de exportar o backup local antes. |
| Frase × PIN do app | São independentes. O PIN local (`privacy.pinHash`) nunca sincroniza. |

Payload cifrado = JSON do registro no mesmo formato do backup (`contracts.md` §6), um registro por vez. Os campos de identificação ficam em claro para o servidor só o necessário para sincronizar (§4).

## 3. Servidor (Supabase, free tier)

Uma tabela e políticas de acesso por linha:

```sql
create table sync_records (
  owner_key     text    not null,          -- hash da chave de sync, não a chave (A)
  record_type   text    not null check (record_type in ('checkIn','episode','note','factor','pause','settings')),
  record_id     uuid    not null,
  version       bigint  not null,          -- contador otimista por registro
  updated_at    timestamptz not null default now(),   -- relógio do servidor
  deleted       boolean not null default false,       -- tombstone
  iv            bytea   not null,
  ciphertext    bytea   not null,
  primary key (owner_key, record_type, record_id)
);
-- RLS: acesso só se o cabeçalho de autenticação bater com owner_key (A: ver §7.1)
```

- **Push:** `upsert` com condição `version = versão_conhecida + 1`. Conflito de versão devolve o registro atual para o cliente resolver.
- **Pull:** `select ... where updated_at > cursor order by updated_at`. O cursor é guardado no aparelho.
- **Exclusão:** tombstone (`deleted = true`, ciphertext vazio). Tombstones são apagados após 90 dias sem sync de nenhum aparelho (A).
- **Apagar tudo na nuvem:** `delete` de todas as linhas do `owner_key`. Deve ser ação separada de `wipeAll` local, com confirmação.

## 4. Metadados visíveis ao servidor (declarar no texto de privacidade)

Visível: `owner_key`, tipo do registro, UUID do registro, número de versão, horários de alteração e tamanho aproximado do ciphertext. **Não visível:** datas de check-in no conteúdo, humor, sono, notas, gatilhos e episódios (ficam cifrados). Os horários de alteração ainda revelam padrões de uso; por isso o servidor deve ser região de baixa exposição e o texto deve dizer isso com clareza.

## 5. Resolução de conflitos

| Tipo | Regra |
|---|---|
| Check-in (`date`+`slot`) | Mesclagem **por bloco**: cada bloco de `answers` tem o seu `updatedAt` implícito (último `saveBlock` vence no bloco). Dois aparelhos com o mesmo `date`+`slot` e IDs diferentes são fundidos num só, mantendo o ID mais antigo. |
| Notas, episódios, fatores, pausas | Último `updatedAt` vence no registro inteiro. |
| Settings | Último `updatedAt` vence, exceto `privacy.pinHash`, `schemaVersion` e `onboardingDone`, que são locais. |
| Exclusão × edição | Tombstone vence se for posterior à última edição; senão, a edição ressuscita o registro. |

## 6. Mudanças no modelo local (só quando implementar)

- Nova `version(2)` do Dexie com tabela `outbox` (`id, recordType, recordId, op, createdAt`) e campo `syncedAt` em cada tabela. Migração com `.upgrade()`, sem editar a versão 1.
- Cursor e salt em `settings` (campos novos, opcionais).
- Atualizar `contracts.md` §2, §3, §4 e §10 no mesmo commit.

## 7. Decisões em aberto (bloqueiam a implementação)

1. **Identidade:** (a) autenticação anônima do Supabase amarrada a um dispositivo; (b) "código de sincronização" gerado a partir da frase, sem conta; (c) login com email. Recomendado: **(b)**, porque não coleta email nem vincula identidade a dado de saúde. Validar com o advogado(a).
2. **Quais dados sincronizam:** só check-ins, ou também notas e episódios? Recomendado: check-ins e episódios; notas só com escolha separada (coerente com §7.5 de `features.md`).
3. **Região do projeto Supabase:** verificar se há região no Brasil no free tier e a política de pausa de projetos inativos, que pode apagar a disponibilidade do espelho.
4. **Múltiplos aparelhos sem sync contínuo:** aceitar que o espelho pode ficar defasado até o próximo aberto do app.
5. **Revisão LGPD:** sincronização de dado de saúde exige consentimento específico e termo de operador (Supabase). Só ativar depois da revisão do item 1 de `compliance/README.md`.

## 8. Critérios de pronto (quando for implementar)

1. Teste de ida e volta: dois "aparelhos" simulados com `fake-indexeddb` convergem sem perda, incluindo conflito de check-in e exclusão.
2. Nenhum texto em claro no payload enviado (teste que intercepta `fetch` e procura trechos conhecidos).
3. Frase errada não decifra nada e não corrompe o local.
4. Desligar o sync não apaga dados locais; "apagar na nuvem" apaga só o espelho.
5. Modo offline: alterações ficam na `outbox` e sobem ao reconectar.
