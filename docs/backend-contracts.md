# Ritmo — Contrato de sync opcional (etapa 4)

> **Status (2026-12-10): implementado, com tela em Ajustes → Sincronização.** Motor, cifragem, merge, adaptador Supabase, sessão guardada e sync automático têm testes (`web/src/lib/sync`). Falta aplicar `web/supabase/schema.sql` no projeto Supabase e definir `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` na Vercel; sem elas a tela mostra "Indisponível". Uso pessoal decidido pelo dono; distribuição a terceiros continua dependendo da revisão jurídica (`compliance/01`).
> Entradas: `contracts.md` (modelo, formato de backup e regras de privacidade) e `features.md` (RF-F2-02).

## 1. Princípio

- O app continua **local-first**. O IndexedDB é a fonte primária; o sync é um espelho cifrado.
- **Desligado por padrão.** Ativado só por escolha explícita, com texto de consentimento próprio.
- O servidor guarda **somente texto cifrado** e os metadados da §4. Ele não consegue ler conteúdo.
- Sem sync ligado, o app se comporta como antes: nenhuma linha é enfileirada e nenhum `fetch` é feito (regra "Sem rede" de `contracts.md` §1 vale).

## 2. Criptografia no cliente (`web/src/lib/sync/crypto.ts`)

| Item | Regra (A = assunção a validar) |
|---|---|
| Derivação | PBKDF2-HMAC-SHA-256 via WebCrypto sobre a **frase de sincronização** (mínimo 12 caracteres, NFC). Uma derivação de 512 bits gera a chave AES (256 bits) e o `owner_key` (SHA-256 da outra metade). |
| Iterações | 600 000 (A, recomendação OWASP). Medir o tempo em celular de entrada antes de liberar. |
| Código de sincronização | O sal (16 bytes, base64). Não é segredo. Quem ativa o primeiro aparelho recebe o código; o segundo aparelho precisa do **código + frase**. |
| Chave por registro | AES-GCM 256, IV aleatório de 96 bits por cifragem. |
| AAD | Cada cifragem é vinculada a `ritmo:<tipo>:<id>`. Um registro copiado para outro id não decifra. |
| Chave fora do servidor | A frase e a chave nunca são enviadas. A chave fica só em memória na sessão. |
| Frase errada | Não dá erro ao ativar: o `owner_key` muda e o aparelho entra num **espaço vazio separado**. Os dados locais não mudam. A UI deve avisar isso (critério 3 da §8). |
| Perda da frase | Dados na nuvem ficam irrecuperáveis. Aviso obrigatório na ativação e oferta de exportar o backup local antes. |
| PIN do app | Independente da frase. `privacy.pinHash` nunca sai do aparelho. |

Payload cifrado = JSON do registro (`settings` sem `privacy.pinHash`).

## 3. Servidor (Supabase, free tier) — `web/supabase/schema.sql`

Tabela `sync_records` com chave `(owner_key, record_type, record_id)`, colunas `updated_at` (carimbo do servidor por trigger), `deleted`, `iv` e `ciphertext` em `text` (base64). RLS: a linha só é visível se `owner_key` bater com o cabeçalho `X-Ritmo-Owner` enviado pelo app.

- **Push:** `upsert` por chave. O último envio vence no servidor. Por isso **cada sincronização faz pull antes do push**, e o merge da §5 roda no cliente. Limitação aceita (A): duas gravações simultâneas de aparelhos diferentes podem perder uma edição. Um contador de versão fecharia isso; fica para depois.
- **Pull:** linhas com `updated_at >= cursor`, paginadas de 500 em 500. O cursor (carimbo do servidor) fica em `syncMeta`. O `>=` reaplica a última linha, o que é seguro porque o merge é idempotente.
- **Exclusão:** tombstone (`deleted = true`, ciphertext vazio). Retenção de 90 dias dos tombstones: tarefa `pg_cron` diária em `schema.sql`.
- **Apagar o espelho:** `delete` de todas as linhas do `owner_key`. Não toca no local.
- **Limitação conhecida:** quem souber o `owner_key` lê e apaga as linhas desse espaço (são só ciphertexts). A decisão 7.1 pode trocar isso por uma função de servidor.

## 4. Metadados visíveis ao servidor (declarar no texto de privacidade)

Visível: `owner_key`, tipo do registro, id do registro, horário da alteração, marca de exclusão e tamanho aproximado do ciphertext. **Não visível:** datas de check-in, humor, sono, notas, gatilhos e episódios. Os horários de alteração revelam padrões de uso; o texto deve dizer isso com clareza.

## 5. Resolução de conflitos (`web/src/lib/sync/merge.ts`, `engine.ts`)

| Tipo | Regra implementada |
|---|---|
| Check-in, mesmo id | Mescla campo a campo nos blocos; o registro mais recente vence em cada campo; `complete` se qualquer um estiver completo. |
| Check-in, mesmo `date`+`slot`, ids diferentes | Fica o criado primeiro (empate: id menor). O outro é apagado localmente e os dois ids entram na fila (o descartado vai como tombstone). |
| Notas | Último `updatedAt` vence. Se o local for mais novo, ele é reenviado. |
| Episódios, fatores, pausas | Não têm `updatedAt`. O remoto substitui o local, **salvo** se houver alteração local pendente na fila. |
| Configurações | O remoto vence, exceto `privacy.pinHash`, `onboardingDone` e `schemaVersion`, que são locais. Pendência local também prevalece. |
| Exclusão remota | Apaga o local, salvo se houver alteração local pendente ou se a edição local for posterior ao tombstone. |
| Configurações | Nunca são apagadas por sync. |

Assunção (A): o relógio do servidor e o do aparelho são comparados em algumas regras de exclusão; desvio grande de relógio pode gerar uma decisão errada.

## 6. Modelo local (implementado)

- `version(2)` do Dexie com as tabelas `outbox` (`key = tipo:id`, `queuedAt`) e `syncMeta` (`config`: `enabled`, `salt`, `cursor`). A versão 1 não foi editada e o `SCHEMA_VERSION` do backup continua 1.
- `syncMeta` fica **fora do backup** de propósito.
- Os hooks do Dexie enfileiram cada criação, alteração e exclusão **depois do commit** da transação, e só se o sync estiver ligado. Enquanto o motor grava algo vindo do servidor, a flag `withRemoteApply` impede o eco.
- Limitação conhecida: a fila é escrita em uma transação separada, logo após o commit. Se o app fechar nessa janela, a alteração não sobe.

## 7. Decisões em aberto (bloqueiam a ativação, não o código)

1. **Identidade:** o código implementado segue a opção (b), código de sincronização + frase, sem conta. Validar com o advogado(a) antes de ativar.
2. **Escopo (decidido em 2026-12-10):** sincroniza tudo o que a pessoa registra: check-ins, episódios, notas do Caderno, fatores, pausas e ajustes. Só o hash do PIN fica no aparelho.
3. **Região e pausa do Supabase free tier:** verificar região no Brasil e a política de pausa de projetos inativos.
4. **Espelho defasado:** aceito. O sync só roda com o app aberto (sem push em segundo plano).
5. **Revisão LGPD:** sincronização de dado de saúde exige consentimento específico e termo de operador. Só ativar depois da revisão do item 1 de `compliance/README.md`.

## 8. Critérios de pronto

Já cobertos por testes (`sync.test.ts`, `transport.test.ts`):

1. Dois aparelhos simulados convergem: envio nos dois sentidos, conflito de check-in por (data, slot), exclusão e edição pendente.
2. Nenhum texto em claro no que sai para o servidor (teste procura trechos conhecidos no payload enviado).
3. Frase errada não decifra e não altera o local (abre espaço vazio separado).
4. Desligar o sync não apaga dados locais e para de enfileirar; apagar o espelho não toca no local.
5. Cifragem: ida e volta, AAD impede troca de registro, frase curta é recusada.
6. Transporte: cabeçalho do dono, paginação do pull, erro do servidor vira mensagem sem detalhe técnico.

## 9. Uso no app

- **Sessão:** ao ligar, a chave AES é guardada no IndexedDB como `CryptoKey` não exportável (`syncMeta.config.aes`), junto com `ownerKey`. A frase não é salva. Desligar apaga a chave.
- **Quando sincroniza:** ao abrir o app, ao voltar para ele, ao reconectar, a cada 60 s com o app aberto e 2 s depois de cada alteração local (`useAutoSync`). Nunca em paralelo: chamadas durante uma rodada marcam outra ao final (no máximo 3).
- **Segundo aparelho:** entra com código + frase. As configurações vêm da nuvem (as locais não sobem). Se o aparelho não tem registros próprios, a lista de fatores local é trocada pela da nuvem. Fatores padrão novos usam id fixo (`padrao-<tipo>-<rótulo>`) para não duplicar.
- **Apagar tudo / dados de exemplo:** apagam só no aparelho e desligam o sync nele; a nuvem não muda. Apagar a nuvem é ação separada na tela de sincronização (também desliga o sync no aparelho).
- **Erros:** ficam em `syncMeta.config.lastError` e aparecem na tela; o app segue funcionando offline.

Pendentes:

- Criar o projeto Supabase, aplicar `web/supabase/schema.sql` e ligar `supabaseTransport` com URL e chave pública por variável de ambiente.
- Medir o tempo do PBKDF2 em celular de entrada. Ferramenta pronta: abrir `/ajustes/medir` no aparelho (3 rodadas com 600 mil iterações, mostra a mediana). Referência: ~240 ms por rodada num computador comum (Node). Se a mediana passar de ~2 s num celular de entrada, reduzir `KDF_ITERATIONS` ou mostrar progresso na ativação.
- Teste de sync com o app de verdade em dois navegadores/aparelhos.
