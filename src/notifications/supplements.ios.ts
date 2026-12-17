import { useEffect } from 'react';
import { router } from 'expo-router';
import type { Routine } from '../domain/supplements';
import type { NotificationResponse } from 'expo-notifications';

export const alertsSupported = true;
const prefix = 'nutritionai-supplement-';
export async function setAlert(item: Routine) {
  const notifications = await import('expo-notifications');
  const identifier = prefix + item.id;
  if (!item.notify) return notifications.cancelScheduledNotificationAsync(identifier);
  let permission = await notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
  }
  if (!permission.granted && permission.ios?.status !== notifications.IosAuthorizationStatus.PROVISIONAL)
    throw Error(
      'Obaveštenja nisu dozvoljena. Omogući ih u podešavanjima iPhone-a ili isključi podsetnik i sačuvaj izbor.',
    );
  const [hour, minute] = item.time.split(':').map(Number);
  // Stable identifiers replace the old iOS request. No names, dosage or health data on lock screen.
  await notifications.scheduleNotificationAsync({
    identifier,
    content: { title: 'NutritionAI', body: 'Vreme je da proveriš današnje suplemente.', sound: 'default' },
    trigger: { type: notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
  });
}

export function useSupplementLinks(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void import('expo-notifications')
      .then((n) => {
        if (disposed) return;
        n.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldSetBadge: false,
            shouldPlaySound: true,
          }),
        });
        const open = (r: NotificationResponse | null) => {
          if (!disposed && r?.notification.request.identifier.startsWith(prefix)) {
            n.clearLastNotificationResponse();
            router.navigate('/supplements');
          }
        };
        const sub = n.addNotificationResponseReceivedListener(open);
        cleanup = () => sub.remove();
        open(n.getLastNotificationResponse());
      })
      .catch(() => {
        /* Keep the journal available if the host cannot load notifications. */
      });
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [enabled]);
}
