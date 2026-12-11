/**
 * Conta do Ritmo (Supabase Auth, e-mail e senha). O cliente só é carregado quando a conta é usada.
 * A sessão fica salva no aparelho e se renova sozinha: o login dura até a pessoa sair.
 */
import type { SupabaseClient, User } from '@supabase/supabase-js';

let client: Promise<SupabaseClient> | null = null;

/** Configurado no build (variáveis públicas da Vercel). Ler pelo nome completo: o Next só embute assim. */
export function cloudConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function getClient(): Promise<SupabaseClient> {
  if (!cloudConfigured()) return Promise.reject(new AccountError('A conta ainda não está disponível nesta versão.'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'ritmo-conta' },
    }));
  return client;
}

export class AccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccountError';
  }
}

/** Mensagens do Supabase em pt-BR, sem detalhe técnico. */
export function friendly(err: unknown): string {
  if (err instanceof AccountError) return err.message;
  const raw = err as { message?: string; code?: string } | undefined;
  const code = raw?.code ?? '';
  const msg = (raw?.message ?? '').toLowerCase();
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'E-mail ou senha não conferem.';
  if (code === 'email_not_confirmed' || msg.includes('not confirmed')) return 'Confirme o e-mail pelo link que enviamos e tente de novo.';
  if (code === 'user_already_exists' || msg.includes('already registered')) return 'Já existe uma conta com este e-mail. Use “Entrar”.';
  if (code === 'weak_password' || msg.includes('password should')) return 'Use uma senha com pelo menos 8 caracteres.';
  if (code === 'over_email_send_rate_limit' || msg.includes('rate limit')) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  if (msg.includes('fetch') || msg.includes('network')) return 'Sem conexão agora. Tente de novo quando estiver on-line.';
  return 'Não foi possível concluir agora. Tente mais tarde.';
}

const appUrl = (path: string): string => `${window.location.origin}${path}`;

export async function currentUser(): Promise<User | null> {
  if (!cloudConfigured()) return null;
  const { data } = await (await getClient()).auth.getSession();
  return data.session?.user ?? null;
}

/** Cria a conta. Devolve `confirm` quando o Supabase pede confirmação por e-mail antes de entrar. */
export async function signUp(email: string, password: string): Promise<'signed-in' | 'confirm'> {
  const { data, error } = await (await getClient()).auth.signUp({
    email, password, options: { emailRedirectTo: appUrl('/ajustes/conta') },
  });
  if (error) throw new AccountError(friendly(error));
  return data.session ? 'signed-in' : 'confirm';
}

export async function signIn(email: string, password: string): Promise<User> {
  const { data, error } = await (await getClient()).auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new AccountError(friendly(error));
  return data.user;
}

export async function signOut(): Promise<void> {
  await (await getClient()).auth.signOut({ scope: 'local' });
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await (await getClient()).auth.resetPasswordForEmail(email, { redirectTo: appUrl('/ajustes/conta') });
  if (error) throw new AccountError(friendly(error));
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await (await getClient()).auth.updateUser({ password });
  if (error) throw new AccountError(friendly(error));
}

/** Apaga a conta e tudo o que está salvo nela (função `delete_my_account` em schema.sql). */
export async function deleteAccount(): Promise<void> {
  const c = await getClient();
  const { error } = await c.rpc('delete_my_account');
  if (error) throw new AccountError(friendly(error));
  await c.auth.signOut({ scope: 'local' });
}

