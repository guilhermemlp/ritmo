'use client';
/**
 * Ajustes → Conta. Entrar, criar conta, recuperar a senha, sair e apagar a conta.
 * Logado, tudo o que a pessoa registra é salvo na conta sozinho e aparece nos outros aparelhos.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useUi } from '@/components/AppShell';
import { Icon } from '@/components/ui';
import { getSettings, updateSettings } from '@/lib/db';
import {
  cloudConfigured, currentUser, deleteAccount, friendly, getClient, sendPasswordReset, signIn, signOut, signUp, updatePassword,
} from '@/lib/sync/account';
import { connectAccount, disconnectAccount, runSync } from '@/lib/sync/engine';
import { cloudTransport, useSyncStatus } from '@/lib/sync/useSync';

const input = { height: 50, borderRadius: 14, border: '1px solid var(--line2)', background: 'var(--surface)', padding: '0 14px', width: '100%', color: 'var(--ink)' } as const;
const MIN_PASSWORD = 8;
const label = { display: 'grid', gap: 6, fontWeight: 600, fontSize: '.9rem' } as const;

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
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [password2, setPassword2] = useState('');
  const [show, setShow] = useState(false);
  const [sent, setSent] = useState(false);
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
    if ((await getSettings()).onboardingDone) return;
    if (hadCloudData) {
      // A conta já tem registros (e o consentimento dado no outro aparelho): direto para o app.
      // O AppShell leva de /onboarding para /hoje quando vir isso; aqui a página é /ajustes/conta.
      await updateSettings({ onboardingDone: true });
      router.replace('/hoje');
    } else {
      // Conta nova: termina o primeiro uso (privacidade e preferências).
      router.replace('/onboarding?etapa=privacidade');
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
      <div style={{ maxWidth: 520 }}>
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
      </div>
    );
  }

  if (config?.enabled) {
    return (
      <div style={{ maxWidth: 520 }}>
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
      </div>
    );
  }

  const emailOk = /\S+@\S+\.\S+/.test(email);
  const go = (m: typeof mode): void => { setMode(m); setMsg(''); setSent(false); setPassword(''); setPassword2(''); };
  const valid = mode === 'forgot'
    ? emailOk
    : emailOk && password.length >= MIN_PASSWORD && (mode === 'in' || password === password2);

  const submit = async (): Promise<void> => {
    setBusy(true); setMsg('');
    try {
      if (mode === 'forgot') {
        await sendPasswordReset(email.trim());
        setSent(true);
        return;
      }
      if (mode === 'up') {
        const r = await signUp(email.trim(), password);
        if (r === 'confirm') { setSent(true); return; }
      } else {
        await signIn(email.trim(), password);
      }
      setPassword(''); setPassword2('');
      await connect();
      toast('Pronto. Seus registros estão salvos na conta.');
    } catch (e) { setMsg(friendly(e)); } finally { setBusy(false); }
  };

  const title = mode === 'in' ? 'Entrar na sua conta' : mode === 'up' ? 'Criar sua conta' : 'Recuperar a senha';
  const action = mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Enviar link';

  return (
    <div style={{ maxWidth: 420 }}>
      <p className="sub" style={{ margin: '8px 0 18px' }}>Com a conta, seus registros ficam salvos e aparecem em qualquer aparelho em que você entrar. Você entra uma vez e continua conectado até sair.</p>
      <div className="card">
        <h2 style={{ font: '600 1.15rem var(--sans, inherit)', margin: '0 0 14px' }}>{title}</h2>
        {sent ? (
          <div role="status">
            <p className="sub">
              {mode === 'forgot'
                ? <>Se houver uma conta com <b>{email.trim()}</b>, enviamos um link para criar uma senha nova. Abra o e-mail e toque no link.</>
                : <>Enviamos um link de confirmação para <b>{email.trim()}</b>. Abra o e-mail e toque no link para ativar a conta e entrar.</>}
            </p>
            <button type="button" className="link" style={{ marginTop: 10 }} onClick={() => go('in')}>Voltar para entrar</button>
          </div>
        ) : (
          <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); if (valid && !busy) void submit(); }}>
            {mode === 'forgot' && <p className="sub" style={{ margin: 0 }}>Informe o e-mail da conta. Enviaremos um link para você criar uma senha nova.</p>}
            <label style={label}>E-mail
              <input style={input} type="email" name="email" autoComplete={mode === 'up' ? 'email' : 'username'} inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {mode !== 'forgot' && (
              <div style={label}>
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="conta-senha">Senha</label>
                  {mode === 'in' && <button type="button" className="link" style={{ minHeight: 24, margin: 0, padding: 0 }} onClick={() => go('forgot')}>Esqueci minha senha</button>}
                </span>
                <input id="conta-senha" style={input} type={show ? 'text' : 'password'} name="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                {mode === 'up' && <small className="sub" style={{ fontWeight: 400 }}>Mínimo de {MIN_PASSWORD} caracteres.</small>}
              </div>
            )}
            {mode === 'up' && (
              <div style={label}>
                <label htmlFor="conta-senha2">Confirmar senha</label>
                <input id="conta-senha2" style={input} type={show ? 'text' : 'password'} name="password2" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
                {password2 && password !== password2 && <small style={{ fontWeight: 400, color: 'var(--danger, #c0392b)' }}>As senhas não conferem.</small>}
              </div>
            )}
            {mode !== 'forgot' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.9rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostrar senha
              </label>
            )}
            {msg && <p className="note" role="alert" style={{ margin: 0 }}>{msg}</p>}
            <button type="submit" className="btn primary" disabled={!valid || busy}>{busy ? 'Aguarde…' : action}</button>
          </form>
        )}
      </div>
      {!sent && (
        <p className="sub" style={{ marginTop: 14, textAlign: 'center' }}>
          {mode === 'in'
            ? <>Ainda não tem conta? <button type="button" className="link" style={{ minHeight: 24, margin: 0, padding: 0 }} onClick={() => go('up')}>Criar conta</button></>
            : <>{mode === 'up' ? 'Já tem conta? ' : 'Lembrou a senha? '}<button type="button" className="link" style={{ minHeight: 24, margin: 0, padding: 0 }} onClick={() => go('in')}>Entrar</button></>}
        </p>
      )}
      <p className="note" style={{ marginTop: 12 }}>Os registros ficam protegidos pela sua conta: só ela tem acesso. O que já está neste aparelho entra na conta quando você conectar.</p>
    </div>
  );
}
