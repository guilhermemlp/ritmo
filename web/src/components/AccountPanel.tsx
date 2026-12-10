'use client';
/**
 * Ajustes → Conta. Entrar, criar conta, recuperar a senha, sair e apagar a conta.
 * Logado, tudo o que a pessoa registra é salvo na conta sozinho e aparece nos outros aparelhos.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useUi } from '@/components/AppShell';
import { Icon, Seg } from '@/components/ui';
import { getSettings, updateSettings } from '@/lib/db';
import {
  cloudConfigured, currentUser, deleteAccount, friendly, getClient, sendPasswordReset, signIn, signOut, signUp, updatePassword,
} from '@/lib/sync/account';
import { connectAccount, disconnectAccount, runSync } from '@/lib/sync/engine';
import { cloudTransport, useSyncStatus } from '@/lib/sync/useSync';

const input = { height: 50, borderRadius: 14, border: '1px solid var(--line2)', background: 'var(--surface)', padding: '0 14px', width: '100%', color: 'var(--ink)' } as const;
const MIN_PASSWORD = 8;

const when = (iso?: string): string => {
  if (!iso) return 'ainda não';
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? `hoje às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export function AccountPanel(): ReactNode {
  const router = useRouter();
  const { toast } = useUi();
  const { config, pending } = useSyncStatus();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [confirm, setConfirm] = useState('');
  const configured = cloudConfigured();

  /** Liga a conta neste aparelho e, se ela já tinha registros, leva direto para o app. */
  const connect = async (): Promise<void> => {
    const user = await currentUser();
    const transport = await cloudTransport();
    if (!user || !transport) return;
    const { hadCloudData } = await connectAccount(user.id, user.email, transport);
    if (hadCloudData && !(await getSettings()).onboardingDone) {
      await updateSettings({ onboardingDone: true });
      router.replace('/hoje');
    }
  };

  // Volta do e-mail de confirmação ou de nova senha: a sessão chega pelo link.
  useEffect(() => {
    if (!configured) return;
    if (window.location.hash.includes('type=recovery')) setRecovery(true);
    let off: (() => void) | undefined;
    void getClient().then((c) => {
      const { data } = c.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') setRecovery(true); });
      off = () => data.subscription.unsubscribe();
    });
    void (async () => {
      if (config?.enabled) return;
      if (await currentUser()) { setBusy(true); try { await connect(); } catch (e) { setMsg(friendly(e)); } finally { setBusy(false); } }
    })();
    return () => off?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured]);

  if (!configured) {
    return <div className="card" style={{ marginTop: 18 }}><b>Indisponível nesta versão</b><p className="sub">A conta ainda não foi configurada no servidor do app. Seus registros continuam salvos neste aparelho.</p></div>;
  }

  if (recovery) {
    return (
      <>
        <p className="sub" style={{ margin: '8px 0 14px' }}>Escolha uma senha nova para a sua conta.</p>
        <input style={input} type="password" aria-label="Nova senha" placeholder={`Nova senha (mínimo ${MIN_PASSWORD} caracteres)`} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="button" className="btn primary" style={{ marginTop: 12 }} disabled={busy || password.length < MIN_PASSWORD} onClick={async () => {
          setBusy(true); setMsg('');
          try {
            await updatePassword(password);
            setPassword(''); setRecovery(false);
            history.replaceState(null, '', '/ajustes/conta');
            await connect();
            toast('Senha alterada.');
          } catch (e) { setMsg(friendly(e)); } finally { setBusy(false); }
        }}>Salvar nova senha</button>
        {msg && <p className="note" role="alert" style={{ marginTop: 10 }}>{msg}</p>}
      </>
    );
  }

  if (config?.enabled) {
    return (
      <>
        <div className="banner" style={{ margin: '14px 0' }}><Icon n="cloud" s={20} /><span>Conectado como <b>{config.email ?? 'sua conta'}</b>. Tudo o que você registra é salvo na conta sozinho e aparece nos seus outros aparelhos.</span></div>
        <div className="card">
          <div className="kv"><span>Último salvamento</span><b>{when(config.lastSyncAt)}</b></div>
          {pending > 0 && <div className="kv"><span>Aguardando envio</span><b>{pending}</b></div>}
          {config.lastError && <p className="note" role="status" style={{ marginTop: 8 }}>{config.lastError}</p>}
        </div>
        <button type="button" className="btn" disabled={busy} onClick={async () => {
          setBusy(true);
          const r = await runSync(cloudTransport);
          setBusy(false);
          toast(r ? 'Tudo salvo na conta.' : 'Não foi possível salvar agora. Tento de novo em instantes.');
        }}>{busy ? 'Salvando…' : 'Salvar agora'}</button>

        <div className="sec"><h2>Sair</h2></div>
        <button type="button" className="btn" onClick={async () => {
          await signOut(); await disconnectAccount();
          toast('Você saiu da conta. Seus registros continuam neste aparelho e na conta.');
        }}>Sair da conta</button>
        <p className="note" style={{ marginTop: 8 }}>Seus registros continuam neste aparelho e na conta. Ao entrar de novo, tudo volta a ser salvo.</p>

        <div className="sec"><h2>Apagar a conta</h2></div>
        <p className="sub" style={{ margin: '0 0 10px' }}>Apaga a conta e tudo o que está salvo nela. Os registros deste aparelho não mudam.</p>
        <div className="row"><input style={input} aria-label="Digite APAGAR para confirmar" placeholder="Digite APAGAR" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <button type="button" className="btn danger sm" disabled={confirm !== 'APAGAR' || busy} onClick={async () => {
            setBusy(true);
            try { await deleteAccount(); await disconnectAccount(); setConfirm(''); toast('Conta apagada.'); } catch (e) { toast(friendly(e)); } finally { setBusy(false); }
          }}><Icon n="trash" s={18} /> Apagar</button></div>
      </>
    );
  }

  const emailOk = /\S+@\S+\.\S+/.test(email);
  const valid = emailOk && password.length >= MIN_PASSWORD;
  const submit = async (): Promise<void> => {
    setBusy(true); setMsg('');
    try {
      if (mode === 'up') {
        const r = await signUp(email.trim(), password);
        if (r === 'confirm') { setMsg(`Enviamos um link para ${email.trim()}. Abra o e-mail neste aparelho para confirmar e entrar.`); return; }
      } else {
        await signIn(email.trim(), password);
      }
      setPassword('');
      await connect();
      toast('Pronto. Seus registros estão salvos na conta.');
    } catch (e) { setMsg(friendly(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <p className="sub" style={{ margin: '8px 0 14px' }}>Com a conta, seus registros ficam salvos e aparecem em qualquer aparelho em que você entrar. Você entra uma vez e continua conectado até sair.</p>
      <Seg label="Conta" value={mode} onChange={(m) => { setMode(m); setMsg(''); }} options={[['in', 'Entrar'], ['up', 'Criar conta']] as const} />
      <form className="stack" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); if (valid && !busy) void submit(); }}>
        <input style={input} type="email" aria-label="E-mail" placeholder="E-mail" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input style={input} type="password" aria-label="Senha" placeholder={mode === 'up' ? `Senha (mínimo ${MIN_PASSWORD} caracteres)` : 'Senha'} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit" className="btn primary" disabled={!valid || busy}>{busy ? 'Aguarde…' : mode === 'up' ? 'Criar conta' : 'Entrar'}</button>
      </form>
      {msg && <p className="note" role="alert" style={{ marginTop: 10 }}>{msg}</p>}
      {mode === 'in' && (
        <button type="button" className="btn" style={{ marginTop: 8 }} disabled={busy || !emailOk} onClick={async () => {
          setBusy(true); setMsg('');
          try { await sendPasswordReset(email.trim()); setMsg(`Enviamos um link para ${email.trim()} para criar uma senha nova.`); } catch (e) { setMsg(friendly(e)); } finally { setBusy(false); }
        }}>Esqueci a senha</button>
      )}
      <p className="note" style={{ marginTop: 12 }}>Os registros ficam protegidos pela sua conta: só ela tem acesso. O que já está neste aparelho entra na conta quando você conectar.</p>
    </>
  );
}
