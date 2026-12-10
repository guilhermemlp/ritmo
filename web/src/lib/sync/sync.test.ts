import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  RitmoDB, addEpisode, addFactor, db, getSettings, listCheckIns, listEpisodes, listNotes, removeEpisode, saveBlock, updateEpisode,
  updateSettings, upsertNote, setDb, wipeAll, DEFAULT_SETTINGS,
} from '@/lib/db';
import { seedDefaults } from '@/lib/sample';
import type { CheckIn, Settings } from '@/types';
import { SyncCryptoError, deriveSyncKeys, newSalt, open, seal } from './crypto';
import { deleteRemoteSpace, disableSync, enableSync, runStoredSync, storedSession, syncNow } from './engine';
import { mergeCheckIn, mergeSettings, pickSameSlotWinner } from './merge';
import { SyncTransportError, memoryTransport, type OutgoingRow, type SyncTransport } from './transport';

const PHRASE = 'frase de teste longa o bastante';
const FAST = 1000; // iterações de teste; o padrão (600 000) é usado só em produção
const RANGE = { from: '2026-03-01', to: '2026-03-31' };
let n = 0;
const device = (): RitmoDB => new RitmoDB(`ritmo-sync-test-${n++}`);

describe('criptografia do sync', () => {
  it('cifra e decifra, e recusa registro trocado (AAD)', async () => {
    const keys = await deriveSyncKeys(PHRASE, newSalt(), FAST);
    const sealed = await seal(keys, { text: 'oi' }, 'note', 'n1');
    await expect(open(keys, sealed, 'note', 'n1')).resolves.toEqual({ text: 'oi' });
    await expect(open(keys, sealed, 'note', 'n2')).rejects.toBeInstanceOf(SyncCryptoError);
    await expect(open(keys, sealed, 'episode', 'n1')).rejects.toBeInstanceOf(SyncCryptoError);
  });

  it('frase errada não decifra', async () => {
    const salt = newSalt();
    const right = await deriveSyncKeys(PHRASE, salt, FAST);
    const wrong = await deriveSyncKeys('outra frase igualmente longa', salt, FAST);
    const sealed = await seal(right, { a: 1 }, 'note', 'x');
    await expect(open(wrong, sealed, 'note', 'x')).rejects.toBeInstanceOf(SyncCryptoError);
    expect(wrong.ownerKey).not.toBe(right.ownerKey);
  });

  it('mesma frase e sal dão o mesmo dono; sal diferente, outro dono', async () => {
    const salt = newSalt();
    const a = await deriveSyncKeys(PHRASE, salt, FAST);
    const b = await deriveSyncKeys(PHRASE, salt, FAST);
    const c = await deriveSyncKeys(PHRASE, newSalt(), FAST);
    expect(a.ownerKey).toBe(b.ownerKey);
    expect(a.ownerKey).not.toBe(c.ownerKey);
    expect(a.ownerKey).toMatch(/^[0-9a-f]{64}$/);
  });

  it('recusa frase curta', async () => {
    await expect(deriveSyncKeys('curta', newSalt(), FAST)).rejects.toBeInstanceOf(SyncCryptoError);
  });
});

describe('regras de merge', () => {
  const base: CheckIn = {
    id: 'c1', date: '2026-03-01', slot: 'morning', status: 'draft',
    createdAt: '2026-03-01T08:00:00.000Z', updatedAt: '2026-03-01T08:00:00.000Z',
    answers: { mood: { value: 2 }, sleep: { rest: 2 } },
  };

  it('mescla blocos campo a campo; o campo mais recente vence', () => {
    const other: CheckIn = {
      ...base, id: 'c1', status: 'complete', updatedAt: '2026-03-01T09:00:00.000Z',
      answers: { mood: { value: 5 }, energy: { energy: 4 } },
    };
    const m = mergeCheckIn(base, other);
    expect(m.answers.mood?.value).toBe(5);
    expect(m.answers.sleep?.rest).toBe(2);
    expect(m.answers.energy?.energy).toBe(4);
    expect(m.status).toBe('complete');
    expect(m.updatedAt).toBe('2026-03-01T09:00:00.000Z');
  });

  it('em (data, slot) duplicado, fica o check-in criado primeiro', () => {
    const later: CheckIn = { ...base, id: 'z', createdAt: '2026-03-01T08:30:00.000Z' };
    expect(pickSameSlotWinner(later, base).keep.id).toBe('c1');
  });

  it('configurações: o remoto vence, mas PIN e onboarding ficam locais', () => {
    const local: Settings = { ...DEFAULT_SETTINGS, onboardingDone: true, privacy: { discreet: false, autoLockMin: 1, pinHash: 'h' } };
    const remote: Settings = { ...DEFAULT_SETTINGS, mode: 'complete', onboardingDone: false };
    const m = mergeSettings(local, remote);
    expect(m.mode).toBe('complete');
    expect(m.onboardingDone).toBe(true);
    expect(m.privacy.pinHash).toBe('h');
  });
});

describe('sync entre dois aparelhos', () => {
  it('dados chegam nos dois sentidos e nada em texto claro vai ao servidor', async () => {
    const server = memoryTransport();
    const sent: OutgoingRow[] = [];
    const transport: SyncTransport = {
      ...server,
      upsert: async (rows) => { sent.push(...rows); return server.upsert(rows); },
    };

    const A = device(); setDb(A);
    await saveBlock('2026-03-01', 'morning', 'mood', { value: 4 });
    await upsertNote({ text: 'segredo da nota' });
    const session = await enableSync(PHRASE, transport, undefined, FAST);

    const B = device(); setDb(B);
    await enableSync(PHRASE, transport, session.code, FAST);
    expect(await listCheckIns(RANGE)).toHaveLength(1);
    expect((await listNotes())[0]?.text).toBe('segredo da nota');
    await saveBlock('2026-03-02', 'evening', 'sleep', { rest: 3 });
    await syncNow(session.keys, transport); // B envia

    setDb(A);
    await syncNow(session.keys, transport); // A recebe
    expect(await listCheckIns(RANGE)).toHaveLength(2);
    expect(JSON.stringify(sent)).not.toContain('segredo');
    expect(JSON.stringify(sent)).not.toContain('2026-03-01');
  });

  it('mesmo (data, slot) criado nos dois aparelhos vira um só, com os blocos de ambos', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    const session = await enableSync(PHRASE, transport, undefined, FAST);
    const B = device(); setDb(B);
    await enableSync(PHRASE, transport, session.code, FAST);

    setDb(A); await saveBlock('2026-03-05', 'morning', 'mood', { value: 2 });
    setDb(B); await saveBlock('2026-03-05', 'morning', 'sleep', { rest: 4 });

    setDb(A); await syncNow(session.keys, transport);
    setDb(B); await syncNow(session.keys, transport);
    setDb(A); await syncNow(session.keys, transport);

    for (const dev of [A, B]) {
      setDb(dev);
      const rows = await listCheckIns({ from: '2026-03-05', to: '2026-03-05' });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.answers.mood?.value).toBe(2);
      expect(rows[0]?.answers.sleep?.rest).toBe(4);
    }
  });

  it('apagar no aparelho A remove no B', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    const ep = await addEpisode({ occurredAt: '2026-03-03T10:00:00.000Z', urgency: 3, before: ['tensão'] });
    const session = await enableSync(PHRASE, transport, undefined, FAST);
    const B = device(); setDb(B);
    await enableSync(PHRASE, transport, session.code, FAST);
    expect(await listEpisodes(RANGE)).toHaveLength(1);

    setDb(A); await removeEpisode(ep.id); await syncNow(session.keys, transport);
    setDb(B); await syncNow(session.keys, transport);
    expect(await listEpisodes(RANGE)).toHaveLength(0);
  });

  it('edição local pendente não é sobrescrita pelo que vem do servidor', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    const ep = await addEpisode({ occurredAt: '2026-03-04T10:00:00.000Z', urgency: 2, before: [] });
    const session = await enableSync(PHRASE, transport, undefined, FAST);
    const B = device(); setDb(B);
    await enableSync(PHRASE, transport, session.code, FAST);

    setDb(A); await updateEpisode(ep.id, { after: 'do A' }); await syncNow(session.keys, transport);
    setDb(B); await updateEpisode(ep.id, { outcome: 'completed' }); // ainda não enviado
    await syncNow(session.keys, transport);

    const final = (await listEpisodes(RANGE))[0];
    expect(final?.outcome).toBe('completed');
    setDb(A); await syncNow(session.keys, transport);
    expect((await listEpisodes(RANGE))[0]?.outcome).toBe('completed');
  });

  it('frase errada abre um espaço vazio separado e não mexe nos dados locais', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    await saveBlock('2026-03-06', 'morning', 'mood', { value: 3 });
    const session = await enableSync(PHRASE, transport, undefined, FAST);

    const B = device(); setDb(B);
    await saveBlock('2026-03-07', 'morning', 'mood', { value: 1 });
    await enableSync('outra frase igualmente longa', transport, session.code, FAST);
    const mine = await listCheckIns(RANGE);
    expect(mine.map((c) => c.date)).toEqual(['2026-03-07']);
  });

  it('sem sync ligado, nada entra na fila de envio', async () => {
    const A = device(); setDb(A);
    await saveBlock('2026-03-08', 'morning', 'mood', { value: 3 });
    await updateSettings({ mode: 'complete' });
    expect(await db().outbox.count()).toBe(0);
  });

  it('desligar o sync mantém os dados locais e para de enfileirar', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    await enableSync(PHRASE, transport, undefined, FAST);
    await disableSync();
    await saveBlock('2026-03-09', 'morning', 'mood', { value: 3 });
    expect(await db().outbox.count()).toBe(0);
    expect(await listCheckIns(RANGE)).toHaveLength(1);
  });

  it('apagar o espelho na nuvem não toca nos dados locais', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    await saveBlock('2026-03-10', 'morning', 'mood', { value: 3 });
    const session = await enableSync(PHRASE, transport, undefined, FAST);
    await deleteRemoteSpace(session.keys, transport);
    expect(await transport.fetchSince(session.keys.ownerKey)).toHaveLength(0);
    expect(await listCheckIns(RANGE)).toHaveLength(1);
    expect((await getSettings()).mode).toBe(DEFAULT_SETTINGS.mode);
  });
});

describe('sync automático com a sessão guardada', () => {
  it('guarda a chave no aparelho e sincroniza sem pedir a frase de novo', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    const session = await enableSync(PHRASE, transport, undefined, FAST);
    const stored = await storedSession();
    expect(stored?.code).toBe(session.code);
    expect(stored?.keys.ownerKey).toBe(session.keys.ownerKey);
    expect(JSON.stringify(await db().syncMeta.get('config'))).not.toContain(PHRASE);

    await upsertNote({ text: 'escrita depois de ligar' });
    await new Promise((r) => setTimeout(r, 20)); // o gancho enfileira depois do commit
    const report = await runStoredSync(transport);
    expect(report?.pushed).toBeGreaterThan(0);
    expect((await db().syncMeta.get('config'))?.lastSyncAt).toBeTruthy();

    const B = device(); setDb(B);
    await enableSync(PHRASE, transport, session.code, FAST);
    expect((await listNotes()).map((x) => x.text)).toContain('escrita depois de ligar');
  });

  it('desligado, não há sessão e nada é sincronizado', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    await enableSync(PHRASE, transport, undefined, FAST);
    await disableSync();
    expect(await storedSession()).toBeUndefined();
    expect(await runStoredSync(transport)).toBeUndefined();
  });

  it('erro de rede fica registrado e não derruba o app', async () => {
    const ok = memoryTransport();
    const A = device(); setDb(A);
    await enableSync(PHRASE, ok, undefined, FAST);
    const broken: SyncTransport = { ...ok, fetchSince: async () => { throw new SyncTransportError('Não foi possível sincronizar agora. Tente mais tarde.'); } };
    await expect(runStoredSync(broken)).resolves.toBeUndefined();
    expect((await db().syncMeta.get('config'))?.lastError).toMatch(/Não foi possível/);
  });

  it('segundo aparelho novo recebe os fatores e as configurações da nuvem, sem duplicar', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    await seedDefaults();
    await updateSettings({ mode: 'complete' });
    const session = await enableSync(PHRASE, transport, undefined, FAST);
    const factorsA = await db().factors.count();

    const B = device(); setDb(B);
    await addFactor('tag', 'Trabalho'); // fator padrão antigo, com id aleatório
    await enableSync(PHRASE, transport, session.code, FAST);
    expect(await db().factors.count()).toBe(factorsA);
    expect((await getSettings()).mode).toBe('complete');
  });

  it('apagar tudo neste aparelho desliga o sync aqui e não apaga a nuvem', async () => {
    const transport = memoryTransport();
    const A = device(); setDb(A);
    await saveBlock('2026-03-11', 'morning', 'mood', { value: 3 });
    const session = await enableSync(PHRASE, transport, undefined, FAST);
    const before = (await transport.fetchSince(session.keys.ownerKey)).length;
    await wipeAll();
    expect(await storedSession()).toBeUndefined();
    expect(await db().outbox.count()).toBe(0);
    expect(await transport.fetchSince(session.keys.ownerKey)).toHaveLength(before);
  });
});
