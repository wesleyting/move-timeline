import * as Linking from "expo-linking";
import { useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import {
  Appbar,
  Badge,
  Button,
  Card,
  Chip,
  Divider,
  Menu,
  ProgressBar,
  Snackbar,
  Text,
} from "react-native-paper";

import {
  completeBlock,
  decrementRoutine,
  goBack,
  incrementRoutine,
  loadState,
  pauseState,
  resetTodayState,
  resumeState,
  saveState,
  skipBlock,
} from "../../lib/store.js";

import {
  cancelAllReminders,
  computeNextReminderAt,
  DEFAULTS,
  ensureNotificationPermission,
  scheduleRoutineReminder,
} from "../../lib/reminders.js";


import { router } from "expo-router";

import * as Notifications from "expo-notifications";

// ----- Shortcut helpers -----
function shortcutUrl(name: string) {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`;
}
async function runShortcut(name: string) {
  await Linking.openURL(shortcutUrl(name));
}

// ----- UI helpers -----
function StatusChip({ status }: { status: string }) {
  if (status === "active") return <Chip icon="play" compact selected>Active</Chip>;
  if (status === "completed") return <Chip icon="check" compact>Done</Chip>;
  if (status === "skipped") return <Chip icon="close" compact>Skipped</Chip>;
  return <Chip icon="clock-outline" compact>Pending</Chip>;
}

export default function TodayScreen() {
  const [state, setState] = useState<any>(null);
  const [nowTick, setNowTick] = useState(Date.now());


  const [menuVisible, setMenuVisible] = useState(false);

  

  const [snack, setSnack] = useState<{ visible: boolean; text: string }>({
    visible: false,
    text: "",
  });

  const [roundLocked, setRoundLocked] = useState(false);

  // Force re-render while a reminder is active so "mins left" stays correct
  const [, forceTick] = useState(0);

  // --------- Hooks MUST be unconditional ---------

  // Load + permissions
  useEffect(() => {
    loadState().then(setState);
    ensureNotificationPermission();
  }, []);

  // Persist
  useEffect(() => {
    if (state) saveState(state);
  }, [state]);

  // Derived values (safe even when state is null)
  const blocks = state?.blocks ?? [];
  const activeIndex = state?.activeIndex ?? -1;
  const isPaused = !!state?.isPaused;
  const activeBlock = activeIndex >= 0 ? blocks[activeIndex] : null;

  const isActiveRoutine = activeBlock?.type === "ROUTINES";

  const doneCount = useMemo(
    () => blocks.filter((b: any) => b.status === "completed").length,
    [blocks]
  );
  const totalCount = blocks.length;
  const progress = totalCount ? doneCount / totalCount : 0;

  // Re-render every second while an active routine reminder exists
  useEffect(() => {
    if (!state?.nextReminderAt || isPaused || !isActiveRoutine) return;
    const t = setInterval(() => forceTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [state?.nextReminderAt, isPaused, isActiveRoutine]);


  useEffect(() => {
  const t = setInterval(() => {
    setNowTick(Date.now());
  }, 15000); // update every 15 seconds

  return () => clearInterval(t);
}, []);


const isDue = useMemo(() => {
  if (!state?.nextReminderAt) return false;
  return nowTick >= new Date(state.nextReminderAt).getTime();
}, [state?.nextReminderAt, nowTick]);


  
  // Minutes left: computed from real current time (prevents "random extra minutes")
const minsLeft = useMemo(() => {
  if (!state?.nextReminderAt) return null;

  const targetMs = new Date(state.nextReminderAt).getTime();
  const diffSec = Math.max(0, Math.round((targetMs - nowTick) / 1000));

  if (diffSec < 60) return "<1";
  return Math.floor(diffSec / 60);
}, [state?.nextReminderAt, nowTick]);


  // Notifications sync (never skipped)
  useEffect(() => {
    if (!state) return;

    const sync = async () => {
      // Cancel reminders if paused or not in routines
      if (state.isPaused || !isActiveRoutine) {
        if (state.reminderId) await cancelAllReminders();;

        // Clear metadata if present
        if (state.reminderId || state.nextReminderAt) {
          setState((s: any) => ({ ...s, reminderId: null, nextReminderAt: null }));
        }
        return;
      }

      // If we enter routines and there's no reminder yet, schedule one for +interval
      if (!state.nextReminderAt || !state.reminderId) {
        const now = new Date();
        const nextAt = computeNextReminderAt(now, DEFAULTS.intervalMinutes);
        const id = await scheduleRoutineReminder({ when: nextAt });

        setState((s: any) => ({
          ...s,
          reminderId: id,
          nextReminderAt: nextAt.toISOString(),
        }));
      }
    };

    sync();
  }, [state?.isPaused, state?.activeIndex, isActiveRoutine]);

  // --------- Render ---------
  if (!state) {
    return (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 16, justifyContent: "center" }}>
          <Text variant="titleMedium">Loading…</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header>
        <Appbar.Action icon="arrow-left" onPress={() => setState(goBack(state))} />

        <Appbar.Action
          icon="refresh"
          onPress={() =>
            Alert.alert(
              "Reset today?",
              "This will clear today's progress and reminders.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Reset",
                  style: "destructive",
                  onPress: async () => {
                    if (state.reminderId) await cancelAllReminders();
                    const fresh = await resetTodayState();
                    setState(fresh);
                    setSnack({ visible: true, text: "Day reset." });
                  },
                },
              ]
            )
          }
        />

        <Appbar.Content title="Today" />

        {isPaused ? (
          <Appbar.Action icon="play" onPress={() => setState(resumeState(state))} />
        ) : (
          <Appbar.Action icon="pause" onPress={() => setState(pauseState(state))} />
        )}

        {/* Invisible spacer action to keep title centered */}
<Menu
  key={menuVisible ? "menu-open" : "menu-closed"}
  visible={menuVisible}
  onDismiss={() => setMenuVisible(false)}
  anchor={
    <Appbar.Action
      icon="dots-horizontal"
      onPress={() => setMenuVisible((v) => !v)}
    />
  }
>
  <Menu.Item
    leadingIcon="chart-bar"
    title="Overview"
    onPress={() => {
      setMenuVisible(false);
      router.push("/overview");
    }}
  />

  <Menu.Item
    leadingIcon="bell-off"
    title="Clear reminders"
    onPress={() => {
      setMenuVisible(false);
      Alert.alert(
        "Clear all reminders?",
        "This will cancel all scheduled notifications for today.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Clear",
            style: "destructive",
            onPress: async () => {
              await Notifications.cancelAllScheduledNotificationsAsync();
              setSnack({
                visible: true,
                text: "All reminders cleared",
              });
            },
          },
        ]
      );
    }}
  />
</Menu>



      </Appbar.Header>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {/* Summary / Dashboard */}
        <Card mode="elevated">
          <Card.Content style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text variant="titleLarge">Today</Text>
              <Badge>
                {doneCount}/{totalCount}
              </Badge>
            </View>

            <Text variant="titleMedium">
              {isPaused ? "Paused" : activeBlock ? `Now: ${activeBlock.title}` : "Day complete"}
            </Text>

            <ProgressBar progress={progress} />

{isActiveRoutine && state.nextReminderAt && !isPaused && (
  isDue ? (
    <Text variant="bodySmall">
      Complete a round to reset the timer.
    </Text>
  ) : (
    <Text variant="bodySmall">
      Next reminder in {minsLeft ?? "?"} min at{" "}
      {new Date(state.nextReminderAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })}
    </Text>
  )
)}


            <Divider />

            <Text variant="bodySmall">
              {isPaused
                ? "Notifications and actions are paused."
                : "Tap the active block to complete it and move forward."}
            </Text>
          </Card.Content>
        </Card>

        {/* Timeline blocks */}
        {blocks.map((b: any, i: number) => {
          const expanded = i === activeIndex;
          const isMorningWalk = b.type === "MORNING_WALK";
          const isNightWalk = b.type === "NIGHT_WALK";
          const isWalkBlock = isMorningWalk || isNightWalk;
          const isRoutineBlock = b.type === "ROUTINES";

          return (
            <Card key={b.id} mode="outlined">
              <Card.Content style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text variant="titleMedium">{b.title}</Text>
                    <Text variant="bodySmall">{b.subtitle}</Text>
                  </View>
                  <StatusChip status={b.status} />
                </View>

                {expanded && (
                  <>
                    {isPaused ? (
                      <Text variant="bodySmall">Resume to continue.</Text>
                    ) : (
                      <>
                        {isWalkBlock && (
                          <Button
                            icon="run"
                            mode="contained"
                            disabled={b.status !== "active"}
                            onPress={async () => {
                              try {
                                if (isMorningWalk) await runShortcut("Morning Strava");
                                if (isNightWalk) await runShortcut("Night Strava");
                              } finally {
                                setState((s: any) => completeBlock(s, b.id));
                              }
                            }}
                          >
                            Open Strava and mark done
                          </Button>
                        )}

                        {isRoutineBlock && (
                          <Card mode="contained">
                            <Card.Content style={{ gap: 12 }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                                <Text variant="titleMedium">Routine rounds</Text>
                                <Chip compact icon="target">
                                  {b.routinesDone ?? 0}/{b.routinesTarget ?? 10}
                                </Chip>
                              </View>

                              <View style={{ flexDirection: "row", gap: 10 }}>
                                <Button
                                  icon="minus"
                                  mode="outlined"
                                  style={{ flex: 1 }}
                                  disabled={roundLocked || (b.routinesDone ?? 0) <= 0}
                                  onPress={() => {
                                    const nextState = decrementRoutine(state, b.id);
                                    const updated = nextState.blocks.find((x: any) => x.id === b.id);
                                    const target = updated?.routinesTarget ?? 10;

                                    setState(nextState);
                                    setSnack({
                                      visible: true,
                                      text: `Round removed: ${updated?.routinesDone ?? 0}/${target}`,
                                    });
                                  }}
                                >
                                  Minus
                                </Button>

                                <Button
                                  icon="check"
                                  mode="contained"
                                  style={{ flex: 1 }}
                                  disabled={roundLocked}
                                  onPress={async () => {
                                    setRoundLocked(true);
                                    setTimeout(() => setRoundLocked(false), 600);

                                    const prevDone = b.routinesDone ?? 0;
                                    const nextState = incrementRoutine(state, b.id);

                                    const updated = nextState.blocks.find((x: any) => x.id === b.id);
                                    const nextDone = updated?.routinesDone ?? prevDone;
                                    const target = updated?.routinesTarget ?? 10;

                                    // ✅ Reset timer: cancel old reminder and schedule fresh +interval
                                    try {
                                      if (state.reminderId) await cancelAllReminders();

                                      const now = new Date();
                                      const nextAt = computeNextReminderAt(now, DEFAULTS.intervalMinutes);
                                      const newId = await scheduleRoutineReminder({ when: nextAt });

                                      setState({
                                        ...nextState,
                                        reminderId: newId,
                                        nextReminderAt: nextAt.toISOString(),
                                      });
                                    } catch {
                                      // If scheduling fails, still keep progress
                                      setState(nextState);
                                    }

                                    setSnack({
                                      visible: true,
                                      text: `Round completed: ${nextDone}/${target}`,
                                    });
                                  }}
                                >
                                  Complete
                                </Button>
                              </View>

                              <Divider />

                              <Text variant="bodySmall">
                                Round suggestion: 20 squats, 10 push-ups, 3 min marching.
                              </Text>
                            </Card.Content>
                          </Card>
                        )}

                        {!isWalkBlock && (
                          <View style={{ flexDirection: "row", gap: 10 }}>
                            <Button
                              icon="check"
                              mode="contained"
                              style={{ flex: 1 }}
                              disabled={b.status !== "active"}
                              onPress={() => setState(completeBlock(state, b.id))}
                            >
                              Done
                            </Button>
                            <Button
                              icon="close"
                              mode="outlined"
                              style={{ flex: 1 }}
                              disabled={b.status !== "active"}
                              onPress={() => setState(skipBlock(state, b.id))}
                            >
                              Skip
                            </Button>
                          </View>
                        )}
                      </>
                    )}
                  </>
                )}
              </Card.Content>
            </Card>
          );
        })}
      </ScrollView>

      <Snackbar
        visible={snack.visible}
        onDismiss={() => setSnack({ visible: false, text: "" })}
        duration={1400}
      >
        {snack.text}
      </Snackbar>
    </View>
  );
}
