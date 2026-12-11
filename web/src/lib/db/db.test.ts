import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CSV_HEADER, DEFAULT_SETTINGS, RitmoDB, RitmoError, addEpisode, addFactor, completeCheckIn, createBackup, endPause, exportCsv,
  getCheckIn, getSettings, listCheckIns, listEpisodes, listFactors, listNotes, listPauses, removeEpisode, removeNote,
  restoreBackup, saveBlock, startPause, toggleFactor, updateEpisode, updateSettings, upsertNote, setDb, wipeAll, db,
} from './index';

let n = 0;
beforeEach(() => {
  setDb(new RitmoDB(`ritmo-test-${n++}`));
});

const text = async (b: Blob): Promise<string> => b.text();

describe('configurações', () => {
  it('cria os padrões na primeira abertura e atualiza', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
    const s = await updateSettings({ mode: 'complete', optionalBlocks: { impulsivity: true, routine: false, cycle: true } });
    expect(s.mode).toBe('complete');
    expect((await getSettings()).optionalBlocks.cycle).toBe(true);
    expect(s.id).toBe('singleton');
  });
});

describe('leitura em transação somente leitura (liveQuery)', () => {
  it('getSettings e getCheckIn não gravam, então funcionam em transação "r"', async () => {
    const d = db();
    await expect(d.transaction('r', d.settings, () => getSettings())).resolves.toEqual(DEFAULT_SETTINGS);
    await expect(d.transaction('r', d.checkIns, () => getCheckIn('2026-01-01', 'morning'))).resolves.toBeUndefined();
    expect(await d.settings.count()).toBe(0); // a leitura não criou registro
  });
});

describe('check-ins', () => {
  it('grava por bloco, mescla e mantém um registro por (data, slot)', async () => {
    await saveBlock('2026-02-01', 'morning', 'mood', { value: 4 });
    await saveBlock('2026-02-01', 'morning', 'mood', { varied: true });
    await saveBlock('2026-02-01', 'morning', 'sleep', { bedtime: '23:30', wakeTime: '07:00' });
    const all = await listCheckIns({ from: '2026-02-01', to: '2026-02-01' });
    expect(all).toHaveLength(1);
    expect(all[0]?.status).toBe('draft');
    expect(all[0]?.answers.mood).toEqual({ value: 4, varied: true });
    expect(all[0]?.answers.sleep?.bedtime).toBe('23:30');
    expect(await getCheckIn('2026-02-01', 'evening')).toBeUndefined();
  });
  it('conclui com a duração e falha se não existe', async () => {
    const c = await saveBlock('2026-02-02', 'evening', 'energy', { energy: 3 });
    const done = await completeCheckIn(c.id, 74);
    expect(done.status).toBe('complete');
    expect(done.durationSec).toBe(74);
    await expect(completeCheckIn('nao-existe', 1)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('lista só o intervalo pedido', async () => {
    await saveBlock('2026-02-01', 'morning', 'mood', { value: 3 });
    await saveBlock('2026-02-10', 'morning', 'mood', { value: 3 });
    expect(await listCheckIns({ from: '2026-02-05', to: '2026-02-28' })).toHaveLength(1);
  });
});

describe('episódios', () => {
  it('cria com a data local do instante, atualiza e remove', async () => {
    const e = await addEpisode({ occurredAt: '2026-03-05T22:10:00', urgency: 4, before: ['Cansado'] });
    expect(e.date).toBe('2026-03-05');
    expect(await listEpisodes({ from: '2026-03-01', to: '2026-03-31' })).toHaveLength(1);
    const u = await updateEpisode(e.id, { sought: 'Validação', outcome: 'interrupted' });
    expect(u.sought).toBe('Validação');
    await removeEpisode(e.id);
    expect(await listEpisodes({ from: '2026-03-01', to: '2026-03-31' })).toHaveLength(0);
    await expect(updateEpisode('x', {})).rejects.toBeInstanceOf(RitmoError);
  });
});

describe('caderno', () => {
  it('salva, edita mantendo a criação, fixa e busca sem acento', async () => {
    const a = await upsertNote({ text: 'Dormi mal e fiquei ansioso', title: 'Noite difícil', tags: ['Pouco sono'] });
    const b = await upsertNote({ text: 'Caminhada boa', title: 'Gratidão', pinned: true });
    const edited = await upsertNote({ id: a.id, text: 'Dormi mal e fiquei ansioso. Passou.' });
    expect(edited.createdAt).toBe(a.createdAt);
    expect(edited.title).toBe('Noite difícil');
    const all = await listNotes();
    expect(all[0]?.id).toBe(b.id);
    expect((await listNotes({ text: 'ANSIOSO' })).map((x) => x.id)).toEqual([a.id]);
    expect((await listNotes({ text: 'gratidao' })).map((x) => x.id)).toEqual([b.id]);
    expect((await listNotes({ tag: 'Pouco sono' })).map((x) => x.id)).toEqual([a.id]);
    await removeNote(a.id);
    expect(await listNotes()).toHaveLength(1);
  });

  it('o humor da nota pode ser desmarcado; omitido, fica o anterior', async () => {
    const n = await upsertNote({ text: 'x', mood: 2 });
    expect((await upsertNote({ id: n.id, text: 'x y' })).mood).toBe(2);
    expect((await upsertNote({ id: n.id, text: 'x y', mood: undefined })).mood).toBeUndefined();
  });
});

describe('fatores e pausas', () => {
  it('cria, alterna e filtra fatores', async () => {
    const f = await addFactor('substance', '  Cafeína ');
    await addFactor('trigger', 'Prazo');
    expect(f.label).toBe('Cafeína');
    expect((await toggleFactor(f.id)).active).toBe(false);
    expect(await listFactors('substance')).toHaveLength(1);
    expect(await listFactors()).toHaveLength(2);
    await expect(toggleFactor('x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('inicia e encerra pausa', async () => {
    const p = await startPause('2026-04-01');
    await endPause(p.id, '2026-04-03');
    expect((await listPauses())[0]?.endDate).toBe('2026-04-03');
  });
});

describe('CSV', () => {
  it('UTF-8 com BOM, separador ; e cabeçalho completo', async () => {
    await saveBlock('2026-05-01', 'evening', 'mood', { value: 4 });
    await saveBlock('2026-05-01', 'evening', 'routine', { medTaken: true, substances: ['Cafeína', 'Álcool'], exercised: false });
    const bytes = new Uint8Array(await (await exportCsv({ from: '2026-05-01', to: '2026-05-01' })).arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM UTF-8 (Blob.text() o remove)
    const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [head, row] = csv.slice(1).split('\r\n');
    expect(head).toBe(CSV_HEADER.join(';'));
    expect(row).toContain('2026-05-01;noite;rascunho;4');
    expect(row).toContain('Cafeína|Álcool');
    expect(row?.split(';')).toHaveLength(CSV_HEADER.length);
  });
  it('emoções numa coluna própria, logo após o humor, com rótulos em português', async () => {
    await saveBlock('2026-05-03', 'evening', 'mood', { value: 3, emotions: ['sadness', 'irritability'] });
    await saveBlock('2026-05-04', 'evening', 'mood', { value: 2 });
    const csv = await text(await exportCsv({ from: '2026-05-03', to: '2026-05-04' }));
    const [head, com, sem] = csv.replace(/^\uFEFF/, '').split('\r\n');
    const cols = head!.split(';');
    expect(cols.indexOf('emocoes')).toBe(cols.indexOf('humor') + 1);
    expect(com!.split(';')[cols.indexOf('emocoes')]).toBe('Tristeza|Irritabilidade');
    expect(sem!.split(';')[cols.indexOf('emocoes')]).toBe('');
  });

  it('as colunas que já existiam continuam na mesma ordem; o aprofundamento vem no fim', () => {
    expect(CSV_HEADER.slice(0, 28)).toEqual([
      'data', 'tipo', 'status', 'humor', 'emocoes', 'energia', 'agitacao', 'ansiedade', 'dormiu_as', 'acordou_as', 'descanso',
      'vel_pensamento', 'ruminacao', 'dificuldade_foco', 'iniciar_tarefas', 'sociabilidade', 'iniciativa', 'concluiu',
      'houve_episodio', 'medicacao', 'medicacao_hora', 'consumo', 'cafe_xicaras', 'ultima_cafeina', 'exercicio', 'estressor',
      'marcas', 'duracao_s',
    ]);
    expect(CSV_HEADER.slice(28)).toEqual([
      'humor_oscilou', 'humor_direcao', 'humor_outro_legado', 'energia_oscilou', 'energia_direcao', 'energia_combinacao_legado',
      'sono_qualidade', 'sono_despertares', 'pensamentos_outro', 'ciclo_fase', 'ciclo_sensacoes',
    ]);
  });

  it('exporta o aprofundamento (inclusive o legado); vazio quando não respondido', async () => {
    const d = '2026-05-05';
    await saveBlock(d, 'evening', 'mood', { value: 3, varied: true, course: 'Subiu ao longo do dia', extra: 'Euforia' });
    await saveBlock(d, 'evening', 'energy', { energy: 4, varied: true, course: 'Caiu à tarde', combo: 'As duas altas' });
    await saveBlock(d, 'evening', 'sleep', { quality: 'Dormi pouco sem sentir necessidade de mais', awakenings: '2 vezes' });
    await saveBlock(d, 'evening', 'cognition', { main: 'Preocupação' });
    await saveBlock(d, 'evening', 'cycle', { phase: 'Lútea', sensations: ['Cólica', 'Cansaço'] });
    await saveBlock(d, 'evening', 'routine', { tags: ['Solidão', 'Trabalho'] });
    await saveBlock('2026-05-06', 'evening', 'mood', { value: 2 });
    const csv = await text(await exportCsv({ from: d, to: '2026-05-06' }));
    const [head, cheio, vazio] = csv.replace(/^\uFEFF/, '').split('\r\n');
    const col = (linha: string | undefined, nome: string): string | undefined => linha?.split(';')[head!.split(';').indexOf(nome)];
    expect(col(cheio, 'humor_oscilou')).toBe('sim');
    expect(col(cheio, 'humor_direcao')).toBe('Subiu ao longo do dia');
    expect(col(cheio, 'humor_outro_legado')).toBe('Euforia');
    expect(col(cheio, 'energia_oscilou')).toBe('sim');
    expect(col(cheio, 'energia_direcao')).toBe('Caiu à tarde');
    expect(col(cheio, 'energia_combinacao_legado')).toBe('As duas altas');
    expect(col(cheio, 'sono_qualidade')).toBe('Dormi pouco sem sentir necessidade de mais');
    expect(col(cheio, 'sono_despertares')).toBe('2 vezes');
    expect(col(cheio, 'pensamentos_outro')).toBe('Preocupação');
    expect(col(cheio, 'ciclo_fase')).toBe('Lútea');
    expect(col(cheio, 'ciclo_sensacoes')).toBe('Cólica|Cansaço');
    expect(col(cheio, 'marcas')).toBe('Fiquei sozinho(a)|Trabalho');
    for (const nome of CSV_HEADER.slice(28)) expect(col(vazio, nome)).toBe('');
    expect(vazio?.split(';')).toHaveLength(CSV_HEADER.length);
  });

  it('escapa aspas e ponto e vírgula', async () => {
    await saveBlock('2026-05-02', 'evening', 'routine', { tags: ['a;b', 'c"d'] });
    const csv = await text(await exportCsv({ from: '2026-05-02', to: '2026-05-02' }));
    expect(csv).toContain('"a;b|c""d"');
  });
});

describe('backup e restauração', () => {
  it('ida e volta sem perda (criar → apagar → restaurar)', async () => {
    await saveBlock('2026-06-01', 'morning', 'sleep', { bedtime: '23:00', wakeTime: '07:00' });
    await addEpisode({ occurredAt: '2026-06-01T22:00:00', urgency: 3, before: ['Sozinho'], sought: 'Conexão' });
    await upsertNote({ text: 'Nota de teste', tags: ['x'], pinned: true });
    await addFactor('tag', 'Trabalho');
    await startPause('2026-06-10', '2026-06-12');
    await updateSettings({ mode: 'complete', coping: ['Caminhar'] });
    const before = {
      c: await db().checkIns.toArray(), e: await db().episodes.toArray(), n: await db().notes.toArray(),
      f: await db().factors.toArray(), p: await db().pauses.toArray(), s: await getSettings(),
    };
    const file = await text(await createBackup());
    await wipeAll();
    expect(await db().checkIns.count()).toBe(0);
    expect((await getSettings()).mode).toBe('essential');
    const report = await restoreBackup(file);
    expect(report).toEqual({ checkIns: 1, episodes: 1, notes: 1, factors: 1, pauses: 1 });
    expect(await db().checkIns.toArray()).toEqual(before.c);
    expect(await db().episodes.toArray()).toEqual(before.e);
    expect(await db().notes.toArray()).toEqual(before.n);
    expect(await db().factors.toArray()).toEqual(before.f);
    expect(await db().pauses.toArray()).toEqual(before.p);
    expect(await getSettings()).toEqual(before.s);
  });
  it('arquivo inválido não altera nada', async () => {
    await upsertNote({ text: 'continua aqui' });
    await expect(restoreBackup('não é json')).rejects.toMatchObject({ code: 'BACKUP_INVALID' });
    await expect(restoreBackup('{"app":"outro","formatVersion":1}')).rejects.toMatchObject({ code: 'BACKUP_INVALID' });
    const bad = JSON.stringify({ app: 'ritmo', formatVersion: 1, schemaVersion: 1, exportedAt: '', settings: { id: 'singleton' }, checkIns: [{ id: '' }], episodes: [], notes: [], factors: [], pauses: [] });
    await expect(restoreBackup(bad)).rejects.toMatchObject({ code: 'BACKUP_INVALID' });
    expect((await listNotes()).map((x) => x.text)).toEqual(['continua aqui']);
  });
  it('versão mais nova é recusada com mensagem clara', async () => {
    const err = await restoreBackup(JSON.stringify({ app: 'ritmo', formatVersion: 99 })).catch((e: RitmoError) => e);
    expect(err).toBeInstanceOf(RitmoError);
    expect((err as RitmoError).code).toBe('BACKUP_VERSION');
    expect((err as RitmoError).message).toMatch(/versão mais nova/);
  });
});
