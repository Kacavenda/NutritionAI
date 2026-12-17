import type { Routine } from '../domain/supplements';

// In a browser only the checklist is available.
export const alertsSupported: boolean = false;
export async function setAlert(item: Routine) {
  if (item.notify) throw Error('Za obaveštenja koristi iPhone.');
}
export function useSupplementLinks(_enabled: boolean) {}
