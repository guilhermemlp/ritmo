# Ritmo — Contratos do Frontend (contracts.md)

> Etapa 3. Entradas: `features.md` (o quê) e `screens.md` (telas). Este arquivo fixa **tipos, schema Dexie, API de dados, cálculos e formatos de arquivo**.
> O código em `web/` implementa estes contratos. **Mudou um contrato → atualizar aqui e em `web/src/types` juntos.**
> Stack: Next.js 15 (App Router) · TypeScript estrito · Tailwind · Dexie · Zod · Vitest. Referência visual e de comportamento: `prototype/`.

## 1. Convenções

| Item | Regra |
|---|---|
| Datas | `LocalDate` = `"YYYY-MM-DD"` no fuso do aparelho. Nunca agrupar por dia usando UTC. |
| Horas | `TimeOfDay` = `"HH:mm"`. Sono que cruza a meia-noite conta `+24 h` quando `bedtime < 12:00`. |
| Instantes | `ISODateTime` = `new Date().toISOString()`. |
| IDs | `crypto.randomUUID()`. |
| Ausente | Campo não respondido = `undefined`. Nunca `null`, `""` ou `0`. Pular não é falha. |
| Escala | `Rel5 = 1..5` **relativa ao habitual da pessoa**: 1 muito abaixo · 3 habitual · 5 muito acima. Descreve intensidade, não "melhor" ou "pior". |
| Dia do sono | O sono pertence ao dia em que a pessoa **acordou**. |
| Sem rede | Nenhum `fetch` a terceiros. Dados só no IndexedDB. |
| Idioma | Todo texto de UI vem de `src/lib/copy/pt-BR.ts`, com lint de vocabulário (§9). |

## 2. Tipos (`src/types/index.ts`)

```ts
export type LocalDate = string; export type TimeOfDay = string; export type ISODateTime = string;
export type Rel5 = 1 | 2 | 3 | 4 | 5;          // relativa ao habitual
export type Scale5 = 1 | 2 | 3 | 4 | 5;        // urgência de episódio (absoluta: 1 leve … 5 intensa)

export type Slot = 'morning' | 'midday' | 'evening';
export type CheckInStatus = 'draft' | 'complete';

/** Os 5 blocos padrão são sempre oferecidos; 3 são opcionais (Settings.optionalBlocks). */
/** Emoções do bloco Humor (RF-53): ids estáveis, nunca renomear; o rótulo pt-BR fica em copy. */
export type EmotionId = 'joy' | 'enthusiasm' | 'calm' | 'sadness' | 'irritability' | 'anger' | 'anxiety' | 'fear' | 'frustration' | 'guilt' | 'loneliness';
export interface MoodBlock      {
  value?: Rel5;              // estado geral, relativo ao habitual (não é escala de bem-estar)
  emotions?: EmotionId[];    // emoções percebidas, várias ao mesmo tempo; ausente ou [] = nenhuma
  varied?: boolean; course?: string;
  extra?: string;            // legado (escolha única, texto): só lido e editável em registros antigos; não converter
}
export interface EnergyBlock    { energy?: Rel5; agitation?: Rel5; anxiety?: Rel5; varied?: boolean; course?: string;
  combo?: string;            // legado (RF-55): só lido e editável em registros antigos
}
// RF-55: `varied` = oscilação; `course` = direção. Valores antigos de `course`, `quality` e
// `cognition.main` que saíram das listas continuam válidos e aparecem no registro que os tem.
export interface SleepBlock     { bedtime?: TimeOfDay; wakeTime?: TimeOfDay; rest?: Rel5; quality?: string; awakenings?: string }
export interface CognitionBlock { speed?: Rel5; rumination?: Rel5; focus?: Rel5; main?: string }
export type Completion = 'yes' | 'partial' | 'no';
export interface BehaviorBlock  { initiation?: Rel5; sociability?: Rel5; initiative?: Rel5; completion?: Completion }
export interface ImpulsivityBlock { had?: boolean }                 // detalhes ficam em Episode
export interface RoutineBlock   { medTaken?: boolean; medTime?: TimeOfDay; substances?: string[]; caffeineCups?: number; lastCaffeine?: TimeOfDay; exercised?: boolean; stressor?: boolean; tags?: string[] }
export interface CycleBlock     { phase?: string; sensations?: string[] }

export interface BlockAnswers {
  mood?: MoodBlock; energy?: EnergyBlock; sleep?: SleepBlock; cognition?: CognitionBlock; behavior?: BehaviorBlock;
  impulsivity?: ImpulsivityBlock; routine?: RoutineBlock; cycle?: CycleBlock;
}
export interface CheckIn {
  id: string; date: LocalDate; slot: Slot; status: CheckInStatus;
  createdAt: ISODateTime; updatedAt: ISODateTime; durationSec?: number; answers: BlockAnswers;
}

export type Outcome = 'completed' | 'interrupted' | 'not_completed';
export interface Episode {
  id: string; date: LocalDate; occurredAt: ISODateTime;
  urgency: Scale5;
  before: string[];            // estados antes (lista fixa + fatores do usuário)
  sought?: string;             // validação, alívio de tensão, fuga do tédio, conexão, excitação, regular humor/energia
  outcome?: Outcome; after?: string; noteId?: string;
}
export interface Note { id: string; date: LocalDate; createdAt: ISODateTime; updatedAt: ISODateTime; title: string; text: string; mood?: Rel5; tags: string[]; pinned: boolean }
export type FactorKind = 'substance' | 'trigger' | 'activity' | 'tag';
export interface Factor { id: string; kind: FactorKind; label: string; active: boolean }
export interface PauseRange { id: string; startDate: LocalDate; endDate?: LocalDate; createdAt: ISODateTime }

export interface Settings {
  id: 'singleton'; onboardingDone: boolean; consentAt?: ISODateTime; schemaVersion: number;
  mode: 'essential' | 'complete'; flowStyle: 'blocks' | 'steps';
  optionalBlocks: { impulsivity: boolean; routine: boolean; cycle: boolean };
  usesMedication: boolean;
  reminders: Record<Slot, { enabled: boolean; time: TimeOfDay }>;
  theme: 'system' | 'light' | 'dark'; fontScale: 1 | 1.1 | 1.2; motion: boolean;
  privacy: { discreet: boolean };
  coping: string[]; support?: { name: string; phone: string };
  showEpisodeInterval: boolean;
}
```

**Regras:** um check-in por `(date, slot)` para `morning` e `evening`; `midday` também é um por dia (o bloco mescla; as métricas usam a média dos slots do dia). Um bloco "tem registro" se qualquer campo dele existe. O check-in vira `complete` ao salvar (nunca exige bloco algum).

## 3. Banco (`src/lib/db/index.ts`) — Dexie `ritmo-db`

```ts
this.version(1).stores({
  checkIns: 'id, date, slot, status, [date+slot], updatedAt',
  episodes: 'id, date, occurredAt',
  notes:    'id, date, updatedAt, pinned',
  factors:  'id, kind, active',
  pauses:   'id, startDate, endDate',
  settings: 'id',
});
```
Migrações: nova `version(n+1)` com `.upgrade()`; nunca editar versão publicada. Campos opcionais novos dentro de `answers` (ex.: `mood.emotions`, RF-53) não pedem migração nem mudam `schemaVersion`/`formatVersion`: registros antigos simplesmente não têm o campo, e ids desconhecidos são preservados e ignorados na tela. `version(2)` (sync): tabelas `outbox` e `syncMeta`, ver `backend-contracts.md` §6. `settings` tem sempre a linha `singleton`. Na abertura: `navigator.storage?.persist?.()`.

## 4. API de dados (`src/lib/db/index.ts`, arquivo único) — todas `async`, testáveis com `fake-indexeddb`

```ts
// check-ins
getCheckIn(date, slot): Promise<CheckIn | undefined>
listCheckIns(range: DateRange): Promise<CheckIn[]>
saveBlock<K extends keyof BlockAnswers>(date, slot, block: K, patch: Partial<NonNullable<BlockAnswers[K]>>): Promise<CheckIn>   // grava por bloco (rascunho)
completeCheckIn(id, durationSec): Promise<CheckIn>
// episódios
addEpisode(input: Omit<Episode,'id'|'date'>): Promise<Episode>   updateEpisode(id, patch)   removeEpisode(id)   listEpisodes(range)
// notas
upsertNote(note: Partial<Note> & { text: string }): Promise<Note>   removeNote(id)   listNotes(q?: { text?: string; tag?: string })
// fatores, pausas e ajustes
listFactors(kind?)  addFactor(kind,label)  toggleFactor(id)    startPause(from,to?)  endPause(id,end)  isPausedOn(date,pauses)
getSettings()  updateSettings(patch)
// dados (CSV, backup, limpeza)
exportCsv(range): Promise<Blob>   createBackup(): Promise<Blob>   restoreBackup(text: string): Promise<RestoreReport>   wipeAll(): Promise<void>
```
`restoreBackup` valida tudo com Zod **antes** de apagar algo. `wipeAll` recria `settings` padrão. Notas e episódios entram no backup, no CSV de episódios e **nunca** no resumo para consulta sem escolha explícita.

## 5. Cálculos (`src/lib/calculations`) — funções puras, sem banco

Entrada comum: `{ days: DayRecord[]; pauses: PauseRange[] }`. `DayRecord` é a visão diária derivada (`buildDays`): média dos slots do dia para humor/energia/agitação/ansiedade, pico e vale, sono (`bedtime`, `wakeTime`, `durationH`, `short`), cognição, comportamento, rotina, episódios do dia.

**Regras (NFR-11):** dias em pausa saem do cálculo; dia sem dado não entra (sem imputação); cada função tem mínimo de amostras e devolve `MetricResult<T>` = `{status:'ok',value,samples} | {status:'insufficient',have,need}`.

| Função | Definição | Mínimo |
|---|---|---|
| `median`, `mean`, `sd` | Estatística básica (`sd` populacional). | — |
| `rollingBaseline(values, i, window=14)` | Mediana dos `window` valores anteriores. | 5 |
| `baselineBand(values, halfWidth=0.8)` | Faixa habitual = mediana ± `halfWidth` por dia. | 5 |
| `deviations(values, {threshold=0.8, minRun=4, events})` | `runs` (≥ `minRun` dias seguidos fora da faixa, mesmo sentido), `singles` (fora da faixa, isolados) e `withEvent` (isolados com estressor). Texto descritivo, sem rótulo clínico. | 14 dias |
| `sleepRegularity(days)` | `bedtimeSdMin`, `wakeSdMin`; trata a virada da meia-noite. | 5 |
| `exposures` / `outcomes` | Exposições: `shortSleep (<6h30)`, `lateCaffeine (≥15h)`, `exercise`, `lateMedication`, `stressor`. Desfechos: `energy`, `anxiety`, `agitation`, `episodeDay (%)`. | — |
| `explore(days, exposure, outcome, lag∈{0,1,2})` | Compara a média do desfecho em `d` com/sem a exposição em `d-lag`. Devolve `{withMean, withoutMean, nWith, nWithout, diff}`. | **21 dias**, n ≥ 5 por grupo |
| `topFindings(days)` | Combinações ordenadas por `abs(diff)/sd(desfecho)`. | 21 |
| `episodeStats(episodes, days)` | Contagem, urgência média, faixa do dia mais comum, frequência de cada "antes", cruzamento `sought × energia (baixa/média/alta)`, distribuição de `outcome`, % com sono curto na véspera vs. todos os dias. | **5 episódios** |
| `completionRate`, `medAdherence` | `(sim + 0,5·parte)/total` e `tomou/registrado`. | 5 |
| `describe(metric)` | Frases a partir de templates de `copy`. Nunca "normal", "doença" ou recomendação (NFR-14). | — |

**Linguagem estatística (NFR-16):** toda saída de `explore`/`episodeStats` carrega `n`; a UI mostra "coincidiu com", nunca "causou".

## 6. CSV, backup e privacidade

- **CSV:** UTF-8 com BOM, separador `;`, `\r\n`, booleanos `sim/não`, listas `a|b`, ausente vazio. Uma linha por check-in; a coluna `emocoes` (logo após `humor`) traz os rótulos pt-BR das emoções (`Tristeza|Irritabilidade`); depois de `duracao_s` vêm, nesta ordem, as colunas do aprofundamento (RF-55): `humor_oscilou` (sim/vazio), `humor_direcao`, `humor_outro_legado` (`mood.extra`), `energia_oscilou`, `energia_direcao`, `energia_combinacao_legado` (`energy.combo`), `sono_qualidade`, `sono_despertares`, `pensamentos_outro` (`cognition.main`), `ciclo_fase`, `ciclo_sensacoes` (lista `a|b`). Colunas novas entram sempre no fim. `marcas` usa o rótulo mostrado na tela (`tagLabel`: o valor salvo "Solidão" sai como "Fiquei sozinho(a)"); episódios em CSV separado (`ritmo_episodios_*.csv`). Cabeçalhos pt-BR.
- **Backup JSON:** `{ app:'ritmo', formatVersion:1, schemaVersion:1, exportedAt, settings, checkIns, episodes, notes, factors, pauses }`. Validação Zod; versão maior → `BACKUP_VERSION`.
- **Resumo (PDF):** gerado no aparelho (`window.print` com CSS de impressão). Seções escolhidas pelo usuário; episódios podem ficar de fora; **notas nunca entram por padrão**.
- **Modo discreto:** nome/ícone/notificações neutros.

## 7. Plataforma

**Hoje:** `persistStorage` (em `src/lib/db/index.ts`) e o service worker (`public/sw.js`, registrado por `RegisterSW`) para uso offline; manifest e ícones PNG para instalação. **Lembretes:** implementados em `src/lib/utils/platform.ts` (`scheduleReminders` com `useReminders` no `AppShell`). Best effort: sem servidor de push, o aviso dispara enquanto o app está aberto ou em segundo plano; instalar o app torna o aviso mais confiável. A permissão é pedida só ao ativar o primeiro lembrete; dia de pausa pula o aviso.

`requestNotificationPermission`, `scheduleReminders` (best effort), `persistStorage`, `isInstalled`, `promptInstall`. Permissão só ao ativar o primeiro lembrete. Texto neutro; com modo discreto, "Você tem um lembrete." Camada trocável por Capacitor em [F2].

## 8. Telas, rotas e componentes

Rotas: `/` redireciona · `/onboarding` · `/hoje` · `/check-in (`?slot=morning|midday|evening`; sem o parâmetro, escolhe pela hora)` · `/tendencias` · `/padroes` (`?aba=episodios|explorar`) · `/historico` · `/historico/[date]` · `/caderno` (lista + editor; em telas grandes, dois painéis) · `/resumo` · `/ajustes/[secao]` · `/pausa` · `/bloqueio`.
Componentes compartilhados (`web/src/components`): `AppShell` (barra lateral/abas, atalhos, `useUi`), `EpisodeSheet`, `RegisterSW` e, em `ui.tsx`, `Dial`, `TrendChart`, `SleepChart`, `Spark`, `Face`, `Bars`, `Icon`, `ViewSwitch`. Blocos, escala e editor de notas ficam dentro das páginas.
**Regras de UI:** alvos ≥ 44 px (meta 48) · contraste ≥ 4,5:1 nos dois temas (verificado) · série distinta por traço, não só cor · escala em **uma** cor · `prefers-reduced-motion` respeitado · atalhos de teclado em ≥ 960 px (`E`, `C`, `N`, `/`, `Ctrl+K`, `1–5`).

## 9. Textos

`src/lib/copy/pt-BR.ts` (`as const`). `npm test` roda o **lint de linguagem**: falha se aparecer (sem distinção de caixa) `sintoma`, `doença`, `doente`, `transtorno`, `paciente`, `falha`, `streak`. `crise` só em `help.*`. Sem contador de dias nem "recaída".

## 10. Critérios de pronto

1. Tipos de §2 compilam em `strict`; sem `any` nas funções de §4–§5.
2. Cálculos de §5 com testes (Vitest), cobertura ≥ 90%, incluindo: pausa, abaixo do mínimo, virada da meia-noite, `n` por grupo e sequências.
3. Ida e volta `createBackup → wipeAll → restoreBackup` sem perda.
4. Check-in em blocos: Essencial ≤ 90 s; fechar no meio e reabrir retoma o rascunho.
5. Contraste AA nos dois temas; navegação por teclado; funciona offline.
6. Nenhuma requisição de rede com dados do usuário.

## 11. Backend (etapa 4)

Só após o front estável: Supabase opcional, sincronização com criptografia no cliente, reaproveitando o formato de backup. Contrato em `backend-contracts.md`. Motor, cifragem, merge e transporte em `web/src/lib/sync` (desligados, sem tela). Quando o sync for ativado pela UI, a regra "Sem rede" (§1) e a regra 6 de §10 passam a valer só para quem não ativou o sync; essa atualização entra junto com a implementação.
