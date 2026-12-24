import { AgeGroup, ChildNotificationKind, NotificationPreferences } from '../types/gigglego';

export const DEFAULT_NOTIFICATION_PREFS = (uid: string): Omit<NotificationPreferences, 'updatedAt'> => ({
  uid,
  pushEnabled: true,
  missionReminders: true,
  approvalsAndCoins: true,
  giftUpdates: true,
  screenTimeAlerts: true,
  billingAndSecurity: true,
  quietHoursEnabled: true,
  quietStart: '21:00',
  quietEnd: '07:00',
  hideSensitiveLockScreen: true,
});

export function isWithinQuietHours(prefs: Pick<NotificationPreferences, 'quietHoursEnabled' | 'quietStart' | 'quietEnd'>, now = new Date()): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const parse = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (Number.isFinite(h) ? h : 21) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const current = now.getHours() * 60 + now.getMinutes();
  const start = parse(prefs.quietStart);
  const end = parse(prefs.quietEnd);
  if (start === end) return false;
  return start > end ? current >= start || current < end : current >= start && current < end;
}

export interface AdaptiveNotificationDraft {
  title: string;
  body: string;
  kind: ChildNotificationKind;
  deepLink: string;
}

/**
 * Generates age-adaptive notification copy for children without manipulative or guilt-based language.
 */
export function buildAgeAdaptiveChildNotification(
  ageGroup: AgeGroup,
  event:
    | { type: 'APPROVED'; missionTitle: string; coins: number }
    | { type: 'REJECTED'; missionTitle: string; feedback: string }
    | { type: 'BONUS'; coins: number; note: string }
    | { type: 'GIFT_APPROVED'; productName: string }
    | { type: 'GIFT_REJECTED'; productName: string }
    | { type: 'GIFT_DELIVERY'; productName: string; status: string }
    | { type: 'PAUSED' }
    | { type: 'MISSION_INVITE'; missionTitle: string; coins: number },
): AdaptiveNotificationDraft {
  const isLittle = ageGroup === 'LITTLE_EXPLORERS';
  const isMaster = ageGroup === 'CHALLENGE_MASTERS';

  switch (event.type) {
    case 'APPROVED':
      if (isLittle) {
        return {
          title: `Yay! You earned +${event.coins} coins!`,
          body: `Red Panda loved "${event.missionTitle}". Come see your shiny reward!`,
          kind: 'MISSION_APPROVED',
          deepLink: 'gigglego://kids/rewards',
        };
      }
      if (isMaster) {
        return {
          title: `Challenge approved (+${event.coins} coins)`,
          body: `"${event.missionTitle}" verified. Balance updated.`,
          kind: 'MISSION_APPROVED',
          deepLink: 'gigglego://kids/rewards',
        };
      }
      return {
        title: `Quest complete! +${event.coins} GiggleCoins`,
        body: `Awesome job on "${event.missionTitle}". Your streak just grew!`,
        kind: 'MISSION_APPROVED',
        deepLink: 'gigglego://kids/rewards',
      };

    case 'REJECTED':
      if (isLittle) {
        return {
          title: 'Almost there, little explorer!',
          body: event.feedback || `Let us try "${event.missionTitle}" together next time!`,
          kind: 'MISSION_FEEDBACK',
          deepLink: 'gigglego://kids/missions',
        };
      }
      if (isMaster) {
        return {
          title: `Update needed: ${event.missionTitle}`,
          body: event.feedback || 'Check your parent note and resubmit when ready.',
          kind: 'MISSION_FEEDBACK',
          deepLink: 'gigglego://kids/missions',
        };
      }
      return {
        title: 'Quick note on your quest',
        body: event.feedback || `Give "${event.missionTitle}" another shot to earn your coins.`,
        kind: 'MISSION_FEEDBACK',
        deepLink: 'gigglego://kids/missions',
      };

    case 'BONUS':
      return isLittle
        ? {
            title: `Surprise +${event.coins} coins!`,
            body: event.note || 'Your grown-up sent you a happy star bonus!',
            kind: 'COINS_EARNED',
            deepLink: 'gigglego://kids/rewards',
          }
        : isMaster
          ? {
              title: `Bonus credit: +${event.coins} coins`,
              body: event.note || 'A parent bonus was added to your balance.',
              kind: 'COINS_EARNED',
              deepLink: 'gigglego://kids/rewards',
            }
          : {
              title: `Bonus treasure! +${event.coins} coins`,
              body: event.note || 'Your parent awarded extra GiggleCoins for great effort.',
              kind: 'COINS_EARNED',
              deepLink: 'gigglego://kids/rewards',
            };

    case 'GIFT_APPROVED':
      return isLittle
        ? {
            title: 'Your gift got a thumbs up!',
            body: `Your grown-up said yes to ${event.productName}!`,
            kind: 'GIFT_STATUS',
            deepLink: 'gigglego://kids/shop',
          }
        : isMaster
          ? {
              title: 'Redemption approved',
              body: `${event.productName} is confirmed and queued for fulfillment.`,
              kind: 'GIFT_STATUS',
              deepLink: 'gigglego://kids/shop',
            }
          : {
              title: 'Gift unlocked!',
              body: `Your parent approved ${event.productName}. Getting it ready to pack!`,
              kind: 'GIFT_STATUS',
              deepLink: 'gigglego://kids/shop',
            };

    case 'GIFT_REJECTED':
      return isLittle
        ? {
            title: 'Gift saved for later',
            body: `Let us keep saving for ${event.productName}. You are doing great!`,
            kind: 'GIFT_STATUS',
            deepLink: 'gigglego://kids/shop',
          }
        : {
            title: `Update on ${event.productName}`,
            body: 'Your parent paused this gift request for now. Check your Gift Shop.',
            kind: 'GIFT_STATUS',
            deepLink: 'gigglego://kids/shop',
          };

    case 'GIFT_DELIVERY':
      return isLittle
        ? {
            title: event.status === 'DELIVERED' ? 'Your gift is here!' : 'Your gift is traveling!',
            body: `${event.productName} is now ${event.status.toLowerCase().replaceAll('_', ' ')}.`,
            kind: 'GIFT_DELIVERY',
            deepLink: 'gigglego://kids/shop',
          }
        : {
            title: `${event.productName}: ${event.status.toLowerCase().replaceAll('_', ' ')}`,
            body:
              event.status === 'DISPATCHED'
                ? 'Your reward package is on the way.'
                : event.status === 'DELIVERED'
                  ? 'Delivered! Enjoy your real-world reward.'
                  : 'Order status updated.',
            kind: 'GIFT_DELIVERY',
            deepLink: 'gigglego://kids/shop',
          };

    case 'PAUSED':
      return isLittle
        ? {
            title: 'Time for a stretch break!',
            body: 'Screen time is resting right now. Let us play offline!',
            kind: 'DEVICE_NOTICE',
            deepLink: 'gigglego://kids/home',
          }
        : isMaster
          ? {
              title: 'Device pause enabled',
              body: 'Your parent turned on a temporary break window.',
              kind: 'DEVICE_NOTICE',
              deepLink: 'gigglego://kids/home',
            }
          : {
              title: 'Adventure break time',
              body: 'Screen time is paused by your parent. Emergency calls stay available.',
              kind: 'DEVICE_NOTICE',
              deepLink: 'gigglego://kids/home',
            };

    case 'MISSION_INVITE':
      return isLittle
        ? {
            title: `New fun play: ${event.missionTitle}`,
            body: `Earn +${event.coins} shiny coins with today's adventure!`,
            kind: 'MISSION_INVITE',
            deepLink: 'gigglego://kids/missions',
          }
        : isMaster
          ? {
              title: `New challenge: ${event.missionTitle}`,
              body: `Worth +${event.coins} GiggleCoins when verified.`,
              kind: 'MISSION_INVITE',
              deepLink: 'gigglego://kids/missions',
            }
          : {
              title: `New mission unlocked!`,
              body: `Try "${event.missionTitle}" to claim +${event.coins} GiggleCoins.`,
              kind: 'MISSION_INVITE',
              deepLink: 'gigglego://kids/missions',
            };
  }
}
