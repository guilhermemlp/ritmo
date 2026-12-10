/**
 * Cifragem no cliente do sync opcional (docs/backend-contracts.md §2).
 * A frase de sincronização nunca sai do aparelho. Uma única derivação PBKDF2 gera
 * a chave AES-GCM e o identificador do dono (hash SHA-256 da segunda metade).
 * Cada registro é cifrado com IV aleatório e vinculado a (tipo, id) via AAD,
 * para que o servidor não consiga trocar um registro por outro.
 */

export const KDF_ITERATIONS = 600_000;
export const MIN_PASSPHRASE_LENGTH = 12;

export interface SyncKeys {
  aes: CryptoKey;
  /** Identificador do dono no servidor (hex). Não permite decifrar nada. */
  ownerKey: string;
}

export interface Sealed {
  iv: string;
  ciphertext: string;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64 = (bytes: Uint8Array): string => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const fromB64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Sal aleatório de 16 bytes, em base64. Não é segredo; fica no aparelho e no servidor. */
export function newSalt(): string {
  return toB64(crypto.getRandomValues(new Uint8Array(16)));
}

export class SyncCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncCryptoError';
  }
}

/** Deriva as chaves a partir da frase. Frase errada não gera erro aqui; só falha ao decifrar. */
export async function deriveSyncKeys(
  passphrase: string,
  saltB64: string,
  iterations: number = KDF_ITERATIONS,
): Promise<SyncKeys> {
  const phrase = passphrase.normalize('NFC');
  if (phrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new SyncCryptoError(`A frase precisa ter pelo menos ${MIN_PASSPHRASE_LENGTH} caracteres.`);
  }
  const base = await crypto.subtle.importKey('raw', enc.encode(phrase), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(saltB64) as BufferSource, iterations },
      base,
      512,
    ),
  );
  const aes = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const ownerKey = toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bits.slice(32))));
  return { aes, ownerKey };
}

const aad = (recordType: string, recordId: string): BufferSource => enc.encode(`ritmo:${recordType}:${recordId}`);

export async function seal(keys: SyncKeys, value: unknown, recordType: string, recordId: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(recordType, recordId) },
    keys.aes,
    enc.encode(JSON.stringify(value)),
  );
  return { iv: toB64(iv), ciphertext: toB64(new Uint8Array(ct)) };
}

/** Lança SyncCryptoError se a chave, o registro ou o tipo/id não batem. */
export async function open<T>(keys: SyncKeys, sealed: Sealed, recordType: string, recordId: string): Promise<T> {
  try {
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(sealed.iv) as BufferSource, additionalData: aad(recordType, recordId) },
      keys.aes,
      fromB64(sealed.ciphertext) as BufferSource,
    );
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    throw new SyncCryptoError('Não foi possível decifrar este registro. Confira a frase de sincronização.');
  }
}
