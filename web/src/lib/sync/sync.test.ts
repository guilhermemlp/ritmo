import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  RitmoDB, addEpisode, addFactor, db, getSettings, listCheckIns, listEpisodes, listNotes, removeEpisode, saveBlock, updateEpisode,
  updateSettings, upsertNote, setDb, wipeAll, DEFAULT_SETTINGS,
} from '@/lib/db';
import { seedDefaults } from '@/lib/sample';
import type { CheckIn, Settings } from '@/types';
import { connectAccount, disconnectAccount, runSync, syncNow } from './engine';
import { mergeCheckIn, mergeSettings, pickSameSlotWinner } from './merge';
import { SyncTransportError, memoryTransport, type SyncTransport } from './transport';

const RANGE = { from: '2026-03-01', to: '2026-03-31' };
const USER = 'usuario-1';
let n = 0;
const device = (): RitmoDB => new RitmoDB(`ritmo-sync-test-${n++}`);
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 20)); // o gancho enfileira depois do commit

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

describe('conta em dois aparelhos', () => {
  it('o que é registrado num aparelho aparece no outro, e o que já existia sobe ao entrar', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    await saveBlock('2026-03-01', 'morning', 'mood', { value: 4 });
    await upsertNote({ text: 'nota do caderno' });
    await connectAccount(USER, 'a@b.c', conta);

    const B = device(); setDb(B);
    const { hadCloudData } = await connectAccount(USER, 'a@b.c', conta);
    expect(hadCloudData).toBe(true);
    expect(await listCheckIns(RANGE)).toHaveLength(1);
    expect((await listNotes())[0]?.text).toBe('nota do caderno');
    await saveBlock('2026-03-02', 'evening', 'sleep', { rest: 3 });
    await settle();
    await syncNow(conta);

    setDb(A);
    await syncNow(conta);
    expect(await listCheckIns(RANGE)).toHaveLength(2);
  });

  it('mesmo (data, slot) criado nos dois aparelhos vira um só, com os blocos de ambos', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A); await connectAccount(USER, undefined, conta);
    const B = device(); setDb(B); await connectAccount(USER, undefined, conta);

    setDb(A); await saveBlock('2026-03-05', 'morning', 'mood', { value: 2 }); await settle();
    setDb(B); await saveBlock('2026-03-05', 'morning', 'sleep', { rest: 4 }); await settle();

    setDb(A); await syncNow(conta);
    setDb(B); await syncNow(conta);
    setDb(A); await syncNow(conta);

    for (const dev of [A, B]) {
      setDb(dev);
      const rows = await listCheckIns({ from: '2026-03-05', to: '2026-03-05' });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.answers.mood?.value).toBe(2);
      expect(rows[0]?.answers.sleep?.rest).toBe(4);
    }
  });

  it('apagar um registro no aparelho A remove no B', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    const ep = await addEpisode({ occurredAt: '2026-03-03T10:00:00.000Z', urgency: 3, before: ['tensão'] });
    await connectAccount(USER, undefined, conta);
    const B = device(); setDb(B); await connectAccount(USER, undefined, conta);
    expect(await listEpisodes(RANGE)).toHaveLength(1);

    setDb(A); await removeEpisode(ep.id); await settle(); await syncNow(conta);
    setDb(B); await syncNow(conta);
    expect(await listEpisodes(RANGE)).toHaveLength(0);
  });

  it('edição local pendente não é sobrescrita pelo que vem da conta', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    const ep = await addEpisode({ occurredAt: '2026-03-04T10:00:00.000Z', urgency: 2, before: [] });
    await connectAccount(USER, undefined, conta);
    const B = device(); setDb(B); await connectAccount(USER, undefined, conta);

    setDb(A); await updateEpisode(ep.id, { after: 'do A' }); await settle(); await syncNow(conta);
    setDb(B); await updateEpisode(ep.id, { outcome: 'completed' }); await settle();
    await syncNow(conta);
    expect((await listEpisodes(RANGE))[0]?.outcome).toBe('completed');
    setDb(A); await syncNow(conta);
    expect((await listEpisodes(RANGE))[0]?.outcome).toBe('completed');
  });

  it('aparelho novo recebe os fatores e os ajustes da conta, sem duplicar', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    await seedDefaults();
    await updateSettings({ mode: 'complete' });
    await connectAccount(USER, undefined, conta);
    const factorsA = await db().factors.count();

    const B = device(); setDb(B);
    await addFactor('tag', 'Trabalho'); // fator padrão antigo, com id aleatório
    await connectAccount(USER, undefined, conta);
    expect(await db().factors.count()).toBe(factorsA);
    expect((await getSettings()).mode).toBe('complete');
  });

  it('o PIN nunca vai para a conta', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    await updateSettings({ privacy: { discreet: false, autoLockMin: 1, pinHash: 'hash-secreto' } });
    await connectAccount(USER, undefined, conta);
    expect(JSON.stringify([...conta.rows.values()])).not.toContain('hash-secreto');
  });
});

describe('conta: entrar, sair e falhas', () => {
  it('sem conta ligada, nada entra na fila de envio', async () => {
    const A = device(); setDb(A);
    await saveBlock('2026-03-08', 'morning', 'mood', { value: 3 });
    await updateSettings({ mode: 'complete' });
    await settle();
    expect(await db().outbox.count()).toBe(0);
  });

  it('sair mantém os registros no aparelho e na conta, e para de enviar', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    await saveBlock('2026-03-09', 'morning', 'mood', { value: 3 });
    await connectAccount(USER, undefined, conta);
    const saved = conta.rows.size;
    await disconnectAccount();
    await saveBlock('2026-03-10', 'morning', 'mood', { value: 2 }); await settle();
    expect(await db().outbox.count()).toBe(0);
    expect(await listCheckIns(RANGE)).toHaveLength(2);
    expect(conta.rows.size).toBe(saved);
    expect(await runSync(async () => conta)).toBeUndefined();
  });

  it('salvamento automático envia o que foi registrado depois de entrar', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    await connectAccount(USER, undefined, conta);
    await upsertNote({ text: 'escrita depois de entrar' }); await settle();
    const report = await runSync(async () => conta);
    expect(report?.pushed).toBeGreaterThan(0);
    expect((await db().syncMeta.get('config'))?.lastSyncAt).toBeTruthy();
    expect(JSON.stringify([...conta.rows.values()])).toContain('escrita depois de entrar');
  });

  it('erro de rede fica registrado e não derruba o app', async () => {
    const ok = memoryTransport();
    const A = device(); setDb(A);
    await connectAccount(USER, undefined, ok);
    const broken: SyncTransport = { ...ok, fetchSince: async () => { throw new SyncTransportError('Não foi possível salvar na conta agora. Tento de novo em instantes.'); } };
    await expect(runSync(async () => broken)).resolves.toBeUndefined();
    expect((await db().syncMeta.get('config'))?.lastError).toMatch(/Não foi possível/);
  });

  it('apagar tudo neste aparelho sai da conta aqui e não apaga a conta', async () => {
    const conta = memoryTransport();
    const A = device(); setDb(A);
    await saveBlock('2026-03-11', 'morning', 'mood', { value: 3 });
    await connectAccount(USER, undefined, conta);
    const before = conta.rows.size;
    await wipeAll();
    expect((await db().syncMeta.get('config'))?.enabled).toBeFalsy();
    expect(await db().outbox.count()).toBe(0);
    expect(conta.rows.size).toBe(before);
  });
});
