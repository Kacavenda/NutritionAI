import { Storage } from 'expo-sqlite/kv-store';
export const readDevice = (key: string) => Storage.getItemSync(key);
export const writeDevice = (key: string, value: string) => Storage.setItemSync(key, value);
