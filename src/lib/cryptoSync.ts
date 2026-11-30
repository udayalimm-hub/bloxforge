function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export interface EncryptedBundle {
  algorithm: 'AES-256-GCM+PBKDF2';
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  checksum: string;
}

export async function encryptVaultAesGcm(
  payload: unknown,
  passphrase: string,
): Promise<EncryptedBundle> {
  if (!passphrase || passphrase.length < 6) {
    throw new Error('Şifreleme parolası en az 6 karakter olmalıdır.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const plaintext = JSON.stringify(payload);
  const checksum = (await sha256Hex(plaintext)).slice(0, 32);
  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  return {
    algorithm: 'AES-256-GCM+PBKDF2',
    saltB64: toBase64(salt),
    ivB64: toBase64(iv),
    ciphertextB64: toBase64(new Uint8Array(ciphertextBuffer)),
    checksum,
  };
}

export async function decryptVaultAesGcm<T = unknown>(
  bundle: { saltB64: string; ivB64: string; ciphertextB64: string; checksum?: string },
  passphrase: string,
): Promise<T> {
  const salt = fromBase64(bundle.saltB64);
  const iv = fromBase64(bundle.ivB64);
  const ciphertext = fromBase64(bundle.ciphertextB64);
  const key = await deriveAesKey(passphrase, salt);
  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    );
    const jsonText = new TextDecoder().decode(plainBuffer);
    if (bundle.checksum) {
      const actual = (await sha256Hex(jsonText)).slice(0, 32);
      if (actual !== bundle.checksum) {
        throw new Error('Yedek bütünlük doğrulaması başarısız oldu.');
      }
    }
    return JSON.parse(jsonText) as T;
  } catch (err) {
    if (err instanceof Error && err.message.includes('bütünlük')) {
      throw err;
    }
    throw new Error('Parola hatalı veya şifreli yedek dosyası bozulmuş.');
  }
}

export async function computeSyncDigest(state: unknown): Promise<string> {
  const hex = await sha256Hex(JSON.stringify(state));
  return hex.slice(0, 16);
}

// IndexedDB offline-first sync queue for cross-platform resilience
const IDB_NAME = 'bloxforge_sync_store';
const IDB_STORE = 'offline_queue';

export interface OfflineMutation {
  id: string;
  platform: string;
  action: string;
  payloadSummary: string;
  timestamp: number;
}

function openSyncDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineMutation(item: OfflineMutation): Promise<void> {
  try {
    const db = await openSyncDb();
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(item);
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch {
    // Fallback ignored if IndexedDB unavailable
  }
}

export async function readOfflineQueue(): Promise<OfflineMutation[]> {
  try {
    const db = await openSyncDb();
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).getAll();
    const result = await new Promise<OfflineMutation[]>((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
    db.close();
    return result;
  } catch {
    return [];
  }
}

export async function clearOfflineQueue(): Promise<void> {
  try {
    const db = await openSyncDb();
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).clear();
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch {
    // Fallback ignored
  }
}

// Automated Turkish moderation filter
const BANNED_TERMS = ['küfür', 'hack', 'hile', 'bedava-robux', 'dolandırıcı', 'spamlink'];

export function evaluateModerationFilter(text: string): { allowed: boolean; reason?: string } {
  const lower = text.toLocaleLowerCase('tr-TR');
  for (const term of BANNED_TERMS) {
    if (lower.includes(term)) {
      return {
        allowed: false,
        reason: `İçerik güvenlik filtresine takıldı ("${term}").`,
      };
    }
  }
  if (/https?:\/\/\S+/i.test(text)) {
    return {
      allowed: false,
      reason: 'Harici bağlantılar sohbet güvenliği nedeniyle engellendi.',
    };
  }
  return { allowed: true };
}
