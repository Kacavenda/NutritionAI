import * as SecureStore from 'expo-secure-store';
// Chunk long sessions for platforms with small secure-item limits. The index is committed last.
export const sessionStorage = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.count`));
    if (!count || count > 64) return null;
    const chunks = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return chunks.every((chunk) => chunk !== null) ? chunks.join('') : null;
  },
  async setItem(key: string, value: string) {
    const count = Math.ceil(value.length / 1500);
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * 1500, (i + 1) * 1500));
    await SecureStore.setItemAsync(`${key}.count`, String(count));
  },
  async removeItem(key: string) {
    const count = Math.min(64, Number(await SecureStore.getItemAsync(`${key}.count`)) || 0);
    await SecureStore.deleteItemAsync(`${key}.count`);
    await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${key}.${i}`)));
  },
};
