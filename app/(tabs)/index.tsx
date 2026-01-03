import * as Linking from "expo-linking";
import { useEffect, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import {
  Appbar,
  Badge,
  Button,
  Card,
  Chip,
  Divider,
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

// ----- Shortcut helpers -----
function shortcutUrl(name: string) {
  const encoded = encodeURIComponent(name);
  return `shortcuts://run-shortcut?name=${encoded}`;
}

async function runShortcut(name: string) {
  await Linking.openURL(shortcutUrl(name));
}

// ----- UI helpers -----
function StatusChip({ status }: { status: string }) {
  // Keep it theme-safe (no hardcoded colors)
  if (status === "active") return <Chip icon="play" compact selected>Active</Chip>;
  if (status === "completed") return <Chip icon="check" compact>Done</Chip>;
  if (status === "skipped") return <Chip icon="close" compact>Skipped</Chip>;
  return <Chip icon="clock-outline" compact>Pending</Chip>;
}

export default function TodayScreen() {
  const [state, setState] = useState<any>(null);

  // Snackbar feedback
  const [snack, setSnack] = useState<{ visible: boolean; text: string }>({
    visible: false,
    text: "",
  });

  // Prevent accidental double taps on routine Complete
  const [roundLocked, setRoundLocked] = useState(false);

  useEffect(() => {
    loadState().then(setState);
  }, []);

  useEffect(() => {
    if (state) saveState(state);
  }, [state]);

  if (!state) return null;

  const { blocks, activeIndex, isPaused } = state;

  const doneCount = blocks.filter((b: any) => b.status === "completed").length;
  const totalCount = blocks.length;
  const progress = totalCount ? doneCount / totalCount : 0;

  const activeBlock = activeIndex >= 0 ? blocks[activeIndex] : null;

  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header>
        <Appbar.Action icon="arrow-left" onPress={() => setState(goBack(state))} />
          <Appbar.Action
  icon="refresh"
  onPress={() => {
    Alert.alert(
      "Reset today?",
      "This will clear today's progress and start fresh.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            // when notifications are added, we’ll cancel them here too
            const fresh = await resetTodayState();
            setState(fresh);
            setSnack({ visible: true, text: "Reset to fresh day plan." });
          },
        },
      ]
    );
  }}
/>

        <Appbar.Content title="Today" />
        {isPaused ? (
          <Appbar.Action icon="play" onPress={() => setState(resumeState(state))} />
        ) : (
          <Appbar.Action icon="pause" onPress={() => setState(pauseState(state))} />
        )}
      </Appbar.Header>

      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 28,
          gap: 12,
        }}
      >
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
                {/* Header row */}
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text variant="titleMedium">{b.title}</Text>
                    <Text variant="bodySmall">{b.subtitle}</Text>
                  </View>
                  <StatusChip status={b.status} />
                </View>

                {/* Expanded actions */}
                {expanded && (
                  <>
                    {isPaused ? (
                      <Text variant="bodySmall">Resume to continue.</Text>
                    ) : (
                      <>
                        {/* Walk blocks: run shortcut AND mark complete */}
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
                                // Mark complete either way (your preference)
                                setState((s: any) => completeBlock(s, b.id));
                              }
                            }}
                          >
                            Open Strava and mark done
                          </Button>
                        )}

                        {/* Routine block */}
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
                                  onPress={() => {
                                    // lock to prevent double taps
                                    setRoundLocked(true);
                                    setTimeout(() => setRoundLocked(false), 600);

                                    const prevDone = b.routinesDone ?? 0;
                                    const nextState = incrementRoutine(state, b.id);

                                    const updated = nextState.blocks.find((x: any) => x.id === b.id);
                                    const nextDone = updated?.routinesDone ?? prevDone;
                                    const target = updated?.routinesTarget ?? 10;

                                    setState(nextState);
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

                        {/* Done / Skip for non-walk blocks */}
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
