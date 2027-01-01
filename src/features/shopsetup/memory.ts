import * as SecureStore from 'expo-secure-store';

// What the person chose to skip, and "I'll finish setup later". A preference kept on this phone, per person, like the web's browser storage.
// Blocked or damaged storage means nothing was skipped.
const key = (what: 'skipped' | 'later', userId: string) =>
  `agro360.shopSetup.${what}.${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

export async function readSkipped(userId: string): Promise<Set<string>> {
  try {
    const list: unknown = JSON.parse((await SecureStore.getItemAsync(key('skipped', userId))) ?? '[]');
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
export async function writeSkipped(userId: string, skipped: ReadonlySet<string>): Promise<void> {
  try {
    await SecureStore.setItemAsync(key('skipped', userId), JSON.stringify([...skipped]));
  } catch {
    /* not remembered */
  }
}
export async function readLater(userId: string): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(key('later', userId))) !== null;
  } catch {
    return false;
  }
}
export async function writeLater(userId: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key('later', userId), '1');
  } catch {
    /* not remembered */
  }
}
