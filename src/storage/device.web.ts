export const readDevice = (key: string) =>
  typeof window === 'undefined' ? null : window.localStorage.getItem(key);
export const writeDevice = (key: string, value: string) => window.localStorage.setItem(key, value);
