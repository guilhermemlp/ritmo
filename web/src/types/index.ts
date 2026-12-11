/** Tipos do Ritmo. Espelham docs/contracts.md §2: mudou aqui, mude lá. */
export type LocalDate = string; // "YYYY-MM-DD"
export type TimeOfDay = string; // "HH:mm"
export type ISODateTime = string;
/** Escala relativa ao habitual: 1 muito abaixo · 3 habitual · 5 muito acima. */
export type Rel5 = 1 | 2 | 3 | 4 | 5;
/** Urgência de episódio (absoluta): 1 leve … 5 intensa. */
export type Scale5 = 1 | 2 | 3 | 4 | 5;

export type Slot = 'morning' | 'midday' | 'evening';
export type CheckInStatus = 'draft' | 'complete';

/** Emoções do bloco Humor (RF-53): ids estáveis, nunca renomear; rótulos em COPY.emotions. */
export type EmotionId = 'joy' | 'enthusiasm' | 'calm' | 'sadness' | 'irritability' | 'anger' | 'anxiety' | 'fear' | 'frustration' | 'guilt' | 'loneliness';
export interface MoodBlock {
  /** Estado geral, relativo ao habitual (não é escala de bem-estar). */
  value?: Rel5;
  /** Emoções percebidas: várias ao mesmo tempo; ausente ou vazio = nenhuma. */
  emotions?: EmotionId[];
  varied?: boolean; course?: string;
  /** Legado (escolha única em texto): só lido e editável em registros antigos. Não converter em `emotions`. */
  extra?: string;
}
export interface EnergyBlock {
  energy?: Rel5; agitation?: Rel5; anxiety?: Rel5;
  /** Oscilação ("Variou bastante"). `course` é só a direção (RF-55). */
  varied?: boolean; course?: string;
  /** Legado (RF-55): deriva das escalas; só lido e editável em registros antigos. */
  combo?: string;
}
export interface SleepBlock { bedtime?: TimeOfDay; wakeTime?: TimeOfDay; rest?: Rel5; quality?: string; awakenings?: string }
export interface CognitionBlock { speed?: Rel5; rumination?: Rel5; focus?: Rel5; main?: string }
export type Completion = 'yes' | 'partial' | 'no';
export interface BehaviorBlock { initiation?: Rel5; sociability?: Rel5; initiative?: Rel5; completion?: Completion }
export interface ImpulsivityBlock { had?: boolean }
export interface RoutineBlock {
  medTaken?: boolean; medTime?: TimeOfDay; substances?: string[]; caffeineCups?: number;
  lastCaffeine?: TimeOfDay; exercised?: boolean; stressor?: boolean; tags?: string[];
}
export interface CycleBlock { phase?: string; sensations?: string[] }

export interface BlockAnswers {
  mood?: MoodBlock; energy?: EnergyBlock; sleep?: SleepBlock; cognition?: CognitionBlock;
  behavior?: BehaviorBlock; impulsivity?: ImpulsivityBlock; routine?: RoutineBlock; cycle?: CycleBlock;
}
export type BlockKey = keyof BlockAnswers;

export interface CheckIn {
  id: string; date: LocalDate; slot: Slot; status: CheckInStatus;
  createdAt: ISODateTime; updatedAt: ISODateTime; durationSec?: number; answers: BlockAnswers;
}

export type Outcome = 'completed' | 'interrupted' | 'not_completed';
export interface Episode {
  id: string; date: LocalDate; occurredAt: ISODateTime; urgency: Scale5;
  before: string[]; sought?: string; outcome?: Outcome; after?: string; noteId?: string;
}
export interface Note {
  id: string; date: LocalDate; createdAt: ISODateTime; updatedAt: ISODateTime;
  title: string; text: string; mood?: Rel5; tags: string[]; pinned: boolean;
}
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

export interface DateRange { from: LocalDate; to: LocalDate }

/** Visão diária derivada dos check-ins, episódios e pausas (entrada dos cálculos). */
export interface DayRecord {
  date: LocalDate;
  paused: boolean;
  mood?: number; energy?: number; agitation?: number; anxiety?: number;
  /** Menor e maior energia entre os registros do dia (pico e vale). */
  energyMin?: number; energyMax?: number;
  bedtime?: TimeOfDay; wakeTime?: TimeOfDay;
  /** Duração do sono em horas. */
  sleepHours?: number;
  /** Menos de 6 h 30 de sono. */
  shortSleep?: boolean;
  speed?: number; rumination?: number; focus?: number;
  completion?: Completion;
  medTaken?: boolean; lateMedication?: boolean;
  lateCaffeine?: boolean; exercised?: boolean; stressor?: boolean;
  episodes: Episode[];
}

export type MetricResult<T> =
  | { status: 'ok'; value: T; samples: number }
  | { status: 'insufficient'; have: number; need: number };
