'use client';
/**
 * Ajustes → Sincronização (docs/backend-contracts.md). Liga, mostra o estado e desliga o sync.
 * A frase só existe nesta tela: vira a chave no aparelho e não é salva nem enviada.
 */
import { useState, type ReactNode } from 'react';
import { useUi } from '@/components/AppShell';
import { Icon, Seg } from '@/components/ui';
import { MIN_PASSPHRASE_LENGTH } from '@/lib/sync/crypto';
import { deleteRemoteSpace, disableSync, enableSync, runStoredSync, storedSession } from '@/lib/sync/engine';
import { configuredTransport } from '@/lib/sync/transport';
import { useSyncStatus } from '@/lib/sync/useSync';

const input = { height: 50, borderRadius: 14, border: '1px solid var(--line2)', background: 'var(--surface)', padding: '0 14px', width: '100%', color: 'var(--ink)' } as const;

const when = (iso?: string): string => {
  if (!iso) return 'ainda não';
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? `hoje às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export function SyncPanel(): ReactNode {
  const { toast } = useUi();
  const { config, pending } = useSyncStatus();
  const transport = configuredTransport();
  const [mode, setMode] = useState<'first' | 'join'>('first');
  const [phrase, setPhrase] = useState('');
  const [phrase2, setPhrase2] = useState('');
  const [code, setCode] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');

  if (!transport) {
    return <div className="card" style={{ marginTop: 18 }}><b>Indisponível nesta versão</b><p className="sub">A sincronização ainda não foi configurada no servidor do app.</p></div>;
  }

  if (config?.enabled) {
    const syncNow = async (): Promise<void> => {
      setBusy(true);
      const r = await runStoredSync(transport);
      setBusy(false);
      toast(r ? 'Sincronizado.' : 'Não foi possível sincronizar agora. Tente mais tarde.');
    };
    const copy = async (): Promise<void> => {
      try { await navigator.clipboard.writeText(config.salt ?? ''); toast('Código copiado.'); } catch { toast('Não foi possível copiar. Selecione o código e copie.'); }
    };
    return (
      <>
        <div className="banner" style={{ margin: '14px 0' }}><Icon n="cloud" s={20} /><span>Ligada neste aparelho. Última sincronização: <b>{when(config.lastSyncAt)}</b>{pending > 0 ? ` · ${pending} alterações aguardando envio` : ''}.</span></div>
        {config.lastError && <p className="note" role="status" style={{ margin: '0 0 12px' }}>{config.lastError}</p>}
        <button type="button" className="btn primary" disabled={busy} onClick={() => { void syncNow(); }}>{busy ? 'Sincronizando…' : 'Sincronizar agora'}</button>

        <div className="sec"><h2>Ligar em outro aparelho</h2></div>
        <p className="sub" style={{ margin: '0 0 10px' }}>No outro aparelho, abra Ajustes → Sincronização, escolha “Já uso em outro” e informe este código e a mesma frase.</p>
        <div className="card"><code style={{ wordBreak: 'break-all', fontSize: '1rem' }} aria-label="Código de sincronização">{config.salt}</code></div>
        <button type="button" className="btn" onClick={() => { void copy(); }}>Copiar código</button>

        <div className="sec"><h2>Desligar</h2></div>
        <button type="button" className="btn" onClick={async () => { await disableSync(); toast('Sincronização desligada neste aparelho. Seus dados continuam aqui.'); }}>Desligar neste aparelho</button>
        <p className="note" style={{ marginTop: 8 }}>Os dados ficam neste aparelho e na nuvem. Para religar, use o mesmo código e a mesma frase.</p>

        <div className="sec"><h2>Apagar a cópia na nuvem</h2></div>
        <p className="sub" style={{ margin: '0 0 10px' }}>Apaga tudo o que está na nuvem e desliga a sincronização aqui. Os dados deste aparelho não mudam. Outros aparelhos ainda ligados voltam a enviar o que têm.</p>
        <div className="row"><input style={input} aria-label="Digite APAGAR para confirmar" placeholder="Digite APAGAR" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <button type="button" className="btn danger sm" disabled={confirm !== 'APAGAR' || busy} onClick={async () => {
            const s = await storedSession();
            setBusy(true);
            try {
              if (s) await deleteRemoteSpace(s.keys, transport);
              await disableSync();
              setConfirm('');
              toast('Cópia na nuvem apagada.');
            } catch { toast('Não foi possível apagar agora. Tente mais tarde.'); } finally { setBusy(false); }
          }}><Icon n="trash" s={18} /> Apagar</button></div>
      </>
    );
  }

  const short = phrase.normalize('NFC').length < MIN_PASSPHRASE_LENGTH;
  const mismatch = mode === 'first' && phrase !== phrase2;
  const noCode = mode === 'join' && code.trim().length < 8;
  const canStart = agree && !short && !mismatch && !noCode && !busy;

  const start = async (): Promise<void> => {
    setBusy(true);
    try {
      await enableSync(phrase, transport, mode === 'join' ? code.trim() : undefined);
      setPhrase(''); setPhrase2(''); setCode(''); setAgree(false);
      toast(mode === 'join' ? 'Sincronização ligada. Seus registros chegaram.' : 'Sincronização ligada.');
    } catch (err) {
      toast((err as Error).message || 'Não foi possível ligar agora. Tente mais tarde.');
    } finally { setBusy(false); }
  };

  return (
    <>
      <p className="sub" style={{ margin: '8px 0 14px' }}>Mantém os mesmos registros em mais de um aparelho e guarda uma cópia na nuvem.</p>
      <div className="card">
        <b>O que vai para a nuvem</b>
        <p className="sub" style={{ marginTop: 4 }}>Tudo o que você registra: check-ins, episódios, notas do Caderno, fatores, pausas e ajustes. O PIN fica só neste aparelho.</p>
        <p className="sub" style={{ marginTop: 8 }}>Tudo é cifrado neste aparelho com a sua frase antes de sair. O servidor guarda só texto ilegível e não tem como ler o conteúdo.</p>
        <p className="sub" style={{ marginTop: 8 }}><b>Se você esquecer a frase, ninguém consegue recuperar a cópia na nuvem.</b> Os dados que já estão em cada aparelho continuam lá.</p>
      </div>

      <div className="sec"><h2>Este aparelho é</h2></div>
      <Seg label="Este aparelho é" value={mode} onChange={setMode}
        options={[['first', 'O primeiro'], ['join', 'Já uso em outro']] as const} />

      <div className="stack" style={{ marginTop: 14 }}>
        {mode === 'join' && <input style={input} aria-label="Código de sincronização" placeholder="Código do outro aparelho" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />}
        <input style={input} type="password" aria-label="Frase de sincronização" placeholder={`Frase (mínimo ${MIN_PASSPHRASE_LENGTH} caracteres)`} autoComplete="new-password" value={phrase} onChange={(e) => setPhrase(e.target.value)} />
        {mode === 'first' && <input style={input} type="password" aria-label="Repita a frase" placeholder="Repita a frase" autoComplete="new-password" value={phrase2} onChange={(e) => setPhrase2(e.target.value)} />}
      </div>
      <p className="note" style={{ marginTop: 8 }}>
        {mode === 'first' ? 'Use uma frase longa que você lembre, como quatro palavras soltas. Anote em lugar seguro.' : 'Use exatamente a mesma frase do outro aparelho. Com frase diferente, abre-se um espaço vazio e separado.'}
      </p>

      <label className="li" style={{ marginTop: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 22, height: 22 }} />
        <span className="grow">Entendi e quero guardar uma cópia cifrada dos meus registros na nuvem.</span>
      </label>

      <button type="button" className="btn primary" style={{ marginTop: 14 }} disabled={!canStart} onClick={() => { void start(); }}>
        <Icon n="cloud" s={18} /> {busy ? 'Gerando a chave… pode levar alguns segundos' : 'Ligar sincronização'}
      </button>
    </>
  );
}
