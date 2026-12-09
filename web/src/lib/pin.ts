/** PIN: guardamos só o hash (SHA-256 com sal local), nunca o PIN. */
const SALT_KEY = 'ritmo-pin-salt';

function salt(): string {
  let s = localStorage.getItem(SALT_KEY);
  if (!s) { s = crypto.randomUUID(); localStorage.setItem(SALT_KEY, s); }
  return s;
}

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt()}:${pin}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return (await hashPin(pin)) === hash;
}
