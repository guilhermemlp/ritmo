/**
 * Dados de EXEMPLO (100% sintéticos, semente fixa) para explorar as telas de análise.
 * Têm efeitos plantados de propósito (ex.: sono curto → mais energia no dia seguinte):
 * NÃO dizem nada sobre a pessoa. Só são gravados quando o usuário pede.
 */
import { addDays, minutesToTime, todayLocal } from '@/lib/dates';
import { DEFAULT_SETTINGS, db, wipeAll } from '@/lib/db';
import { cloudConfigured, signOut } from '@/lib/sync/account';
import type { CheckIn, Episode, Factor, Note, Rel5, Scale5 } from '@/types';

export const DEFAULT_FACTORS: Omit<Factor, 'id'>[] = [
  { kind: 'substance', label: 'Cafeína', active: true }, { kind: 'substance', label: 'Álcool', active: true }, { kind: 'substance', label: 'Nicotina', active: true },
  { kind: 'trigger', label: 'Prazo no trabalho', active: true }, { kind: 'activity', label: 'Caminhada', active: true },
  ...['Trabalho', 'Conflito', 'Solidão', 'Boa notícia', 'Dia corrido', 'Tempo livre'].map((label) => ({ kind: 'tag' as const, label, active: true })),
];

/**
 * Id fixo dos fatores padrão: aparelhos sincronizados geram o mesmo id e não duplicam a lista.
 * O id sai do rótulo salvo, então os rótulos de DEFAULT_FACTORS nunca mudam. Para mostrar outro
 * texto na tela, use `tagLabel` (copy), como em "Solidão" → "Fiquei sozinho(a)".
 */
export const defaultFactorId = (f: Omit<Factor, 'id'>): string =>
  `padrao-${f.kind}-${f.label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')}`;

/** Garante os fatores padrão na primeira abertura. */
export async function seedDefaults(): Promise<void> {
  if ((await db().factors.count()) > 0) return;
  await db().factors.bulkPut(DEFAULT_FACTORS.map((f) => ({ ...f, id: defaultFactorId(f) })));
}

const mulberry = (s: number) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const cl = (v: number): Rel5 => Math.max(1, Math.min(5, Math.round(v))) as Rel5;
const hm = (h: number): string => minutesToTime(Math.round(h * 60));

export async function loadSampleData(days = 60): Promise<void> {
  // Proteção final: as telas não oferecem dados de exemplo com a conta ligada; se sobrar uma
  // sessão aberta, sai dela para os dados fictícios nunca subirem para a conta real.
  if (cloudConfigured()) await signOut().catch(() => undefined);
  await wipeAll();
  const rng = mulberry(11);
  const nrm = (): number => { let u = 0; for (let i = 0; i < 4; i++) u += rng(); return (u - 2) / 0.58; };
  const today = todayLocal();
  const ci: CheckIn[] = [];
  const eps: Episode[] = [];
  let prevShort = false;
  const now = new Date().toISOString();
  const mk = (date: string, slot: CheckIn['slot'], answers: CheckIn['answers']): CheckIn => ({ id: crypto.randomUUID(), date, slot, status: 'complete', createdAt: now, updatedAt: now, durationSec: 50 + Math.round(rng() * 40), answers });

  for (let i = 0; i < days; i++) {
    const date = addDays(today, -(days - 1 - i));
    const run = i >= days - 22 && i <= days - 17;
    const bed = (((23.3 + nrm() * 0.7 + (run ? 1.5 : 0)) % 24) + 24) % 24;
    const wake = Math.max(4.5, Math.min(9.5, 7 + nrm() * 0.6 - (run ? 1.4 : 0)));
    const dur = (wake + 24 - bed) % 24, short = dur < 6.5;
    const stress = rng() < 0.2, caf = Math.round(1 + rng() * 3), lastCaf = Math.round(9 + rng() * 8.5), ex = rng() < 0.35, medLate = rng() < 0.14;
    const en = 3 + (run ? 1.3 : 0) + (prevShort ? 0.75 : 0) + nrm() * 0.5;
    const anx = 2 + (lastCaf >= 15 ? 0.95 : 0) - (ex ? 0.6 : 0) + (stress ? 0.8 : 0) + nrm() * 0.5;
    const ag = 2.2 + 0.45 * (en - 3) + (lastCaf >= 15 ? 0.45 : 0) + nrm() * 0.45;
    const val = 3.1 + (run ? 0.5 : 0) - (stress ? 0.6 : 0) + nrm() * 0.5;
    const isToday = i === days - 1;
    ci.push(mk(date, 'morning', { sleep: { bedtime: hm(bed), wakeTime: hm(wake), rest: cl(3 + (short ? -1 : 0.3) + nrm() * 0.4) }, mood: { value: cl(val - 0.2) }, energy: { energy: cl(en - 0.5 + nrm() * 0.3), agitation: cl(ag - 0.2), anxiety: cl(anx) } }));
    if (!isToday) {
      ci.push(mk(date, 'midday', { mood: { value: cl(val + 0.1) }, energy: { energy: cl(en + 0.4 + nrm() * 0.3), agitation: cl(ag + 0.2) } }));
      ci.push(mk(date, 'evening', {
        mood: { value: cl(val) }, energy: { energy: cl(en - 0.2), agitation: cl(ag), anxiety: cl(anx) },
        cognition: { speed: cl(2.8 + (run ? 1 : 0) + nrm() * 0.5), rumination: cl(2.2 + anx * 0.25 - 0.4 + nrm() * 0.5), focus: cl(2.4 + (short ? 0.5 : 0) + nrm() * 0.5) },
        behavior: { initiation: cl(3.3 - (short ? 0.4 : 0) + nrm() * 0.5), sociability: cl(3 + nrm() * 0.6), initiative: cl(3 + (run ? 1 : 0) + nrm() * 0.5), completion: rng() < (run ? 0.5 : 0.74) ? 'yes' : rng() < 0.55 ? 'partial' : 'no' },
        routine: { medTaken: !medLate || rng() < 0.5, medTime: hm(medLate ? 10.2 : 8 + rng() * 0.5), substances: caf ? ['Cafeína'] : ['Nada'], caffeineCups: caf, lastCaffeine: hm(lastCaf), exercised: ex, stressor: stress },
        impulsivity: {},
      }));
    }
    const p = 0.05 + (ag > 3 ? 0.14 : 0) + (prevShort ? 0.14 : 0) + (stress ? 0.16 : 0) + (run ? 0.3 : 0) + (anx > 3 ? 0.1 : 0);
    if (!isToday && rng() < p) {
      const before: string[] = [];
      if (prevShort) before.push('Cansado'); if (ag > 3) before.push('Acelerado'); if (stress) before.push('Em conflito');
      if (val < 3 || en < 2.8) before.push('Entediado'); if (anx > 3) before.push('Ansioso'); if (rng() < 0.35) before.push('Sozinho'); if (rng() < 0.5) before.push('Estímulo à mão');
      const sought = val < 2.9 ? 'Validação' : anx > 3.1 ? 'Alívio de tensão' : en > 3.9 ? 'Excitação' : en < 2.9 ? 'Fuga do tédio' : rng() < 0.5 ? 'Conexão' : 'Regular humor/energia';
      const outcome: Episode['outcome'] = sought === 'Validação' ? (rng() < 0.7 ? 'not_completed' : 'interrupted') : sought === 'Excitação' ? (rng() < 0.7 ? 'completed' : 'interrupted') : rng() < 0.5 ? 'completed' : rng() < 0.5 ? 'interrupted' : 'not_completed';
      const hour = [21, 22, 23, 0, 1, 15, 19, 22][Math.floor(rng() * 8)]!;
      const at = new Date(date + 'T00:00:00'); at.setHours(hour, 10);
      eps.push({ id: crypto.randomUUID(), date, occurredAt: at.toISOString(), urgency: Math.max(1, Math.min(5, Math.round(2 + (ag - 2) + nrm() * 0.6))) as Scale5, before: [...new Set(before)], sought, outcome, after: outcome === 'completed' ? (rng() < 0.55 ? 'Alívio' : 'Vazio') : 'Vazio' });
    }
    prevShort = short;
  }

  const nd = (k: number): string => addDays(today, -k);
  const note = (k: number, title: string, text: string, mood: Rel5, tags: string[], pinned = false): Note => ({ id: crypto.randomUUID(), date: nd(k), createdAt: new Date(nd(k) + 'T20:10:00').toISOString(), updatedAt: now, title, text, mood, tags, pinned });
  await db().transaction('rw', [db().checkIns, db().episodes, db().notes, db().factors, db().settings], async () => {
    await db().checkIns.bulkPut(ci);
    await db().episodes.bulkPut(eps);
    await db().notes.bulkPut([
      note(0, 'Uma tarde mais leve', 'Hoje acordei com mais disposição do que ontem. Consegui terminar o relatório antes do almoço e saí para caminhar dez minutos. Quero lembrar que começar pequeno funcionou.', 4, ['Trabalho'], true),
      note(2, 'Sobre a noite de ontem', 'Dormi tarde de novo, mexendo no celular. Notei que na manhã seguinte a cabeça estava mais acelerada.', 3, ['Dia corrido']),
      note(5, '', 'Dia corrido. Pouco tempo para mim, mas tudo bem. Amanhã tento separar vinte minutos só para respirar.', 3, ['Dia corrido']),
      note(9, 'Depois de um momento difícil', 'A urgência veio no fim do dia, quando fiquei sozinho e entediado. Passou depois que saí de casa. Anotar ajuda a ver que não durou tanto quanto parecia.', 2, ['Solidão']),
      note(16, 'Gratidão', 'Uma conversa boa com uma amiga. Um café quente. A luz da tarde na janela.', 5, ['Boa notícia']),
    ]);
    await db().factors.bulkPut(DEFAULT_FACTORS.map((f) => ({ ...f, id: crypto.randomUUID() })));
    await db().settings.put({ ...DEFAULT_SETTINGS, onboardingDone: true, consentAt: now, coping: ['Sair para caminhar 10 minutos', 'Água gelada no rosto', 'Ligar para alguém de confiança'], support: { name: 'Pessoa de confiança', phone: '+55 11 90000-0000' } });
  });
}
