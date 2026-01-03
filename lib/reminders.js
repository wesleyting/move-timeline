import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// Show notification even if app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// ---- CONFIG ----
export const DEFAULTS = {
  intervalMinutes: 60, // set to 60 when done testing
};

const ANDROID_CHANNEL_ID = "routine";

// ---- PERMISSIONS + ANDROID CHANNEL ----
export async function ensureNotificationPermission() {
  const settings = await Notifications.getPermissionsAsync();
  if (settings.status !== "granted") {
    const req = await Notifications.requestPermissionsAsync();
    if (req.status !== "granted") return false;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: "Routine reminders",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 250, 150, 250],
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  return true;
}

// ---- TIME HELPERS ----
export function computeNextReminderAt(now, intervalMinutes) {
  return new Date(now.getTime() + intervalMinutes * 60 * 1000);
}

// ---- CANCEL HELPERS ----
export async function cancelAllReminders() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // ignore
  }
}

export async function scheduleRoutineReminder({ when }) {
  await cancelAllReminders();

  const seconds = Math.max(1, Math.round((when.getTime() - Date.now()) / 1000));

  const trigger = {
    type: "timeInterval",
    seconds,
    repeats: false,
  };

  const content =
    Platform.OS === "android"
      ? {
          title: "Routine Reminder",
          body: "Do a round of exercise now.",
          channelId: ANDROID_CHANNEL_ID,
          sound: "default",
        }
      : {
          title: "Routine Reminder",
          body: "Do a round of exercise now.",
          sound: "default",
        };

  const id = await Notifications.scheduleNotificationAsync({
    content,
    trigger,
  });

  return id;
}
