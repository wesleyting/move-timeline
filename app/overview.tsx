import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import {
    Appbar,
    Badge,
    Card,
    Chip,
    Divider,
    ProgressBar,
    Text,
} from "react-native-paper";

import {
    getHistoryByDate,
    getLastNDaysKeys,
    getTodaySummary,
    loadState,
} from "../lib/store.js";

function YesNoChip({ ok }: { ok: boolean | null }) {
  if (ok === null) return <Chip compact icon="help-circle-outline">N A</Chip>;
  return ok ? (
    <Chip compact icon="check">Done</Chip>
  ) : (
    <Chip compact icon="close">Not yet</Chip>
  );
}

function DayRow({
  dateKey,
  entry,
}: {
  dateKey: string;
  entry: any | null;
}) {
  // dateKey is YYYY-MM-DD
  const label = dateKey.slice(5); // MM-DD

  const morning = entry ? !!entry.morningWalkDone : false;
  const routinesHit = entry ? !!entry.routinesHit : false;
  const night = entry ? !!entry.nightWalkDone : false;

  const routinesText = entry
    ? `${entry.routinesDone ?? 0}/${entry.routinesTarget ?? 10}`
    : "0/10";

  return (
    <Card mode="outlined">
      <Card.Content style={{ gap: 10 }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text variant="titleMedium">{label}</Text>

          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Chip compact icon={morning ? "check" : "close"}>
              AM
            </Chip>

            <Chip compact icon={routinesHit ? "check" : "progress-clock"}>
              {routinesText}
            </Chip>

            <Chip compact icon={night ? "check" : "close"}>
              PM
            </Chip>
          </View>
        </View>
      </Card.Content>
    </Card>
  );
}

export default function OverviewScreen() {
  const [state, setState] = useState<any>(null);

  useEffect(() => {
    loadState().then(setState);
  }, []);

  const summary = useMemo(() => {
    if (!state) return null;
    return getTodaySummary(state);
  }, [state]);

  const historyByDate = useMemo(() => {
    if (!state) return {};
    return getHistoryByDate(state);
  }, [state]);

  const last7 = useMemo(() => getLastNDaysKeys(7), []);

  if (!state || !summary) {
    return (
      <View style={{ flex: 1, padding: 16, justifyContent: "center" }}>
        <Text variant="titleMedium">Loading…</Text>
      </View>
    );
  }

  const progress =
    summary.totalBlocks > 0 ? summary.completedBlocks / summary.totalBlocks : 0;

  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Overview" />
        <Appbar.Action icon="refresh" onPress={() => loadState().then(setState)} />
      </Appbar.Header>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {/* Today summary */}
        <Card mode="elevated">
          <Card.Content style={{ gap: 12 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text variant="titleLarge">Today</Text>
              <Badge>
                {summary.completedBlocks}/{summary.totalBlocks}
              </Badge>
            </View>

            <ProgressBar progress={progress} />
            <Text variant="bodySmall">{Math.round(progress * 100)}% complete</Text>
          </Card.Content>
        </Card>

        {/* Status */}
        <Card mode="outlined">
          <Card.Content style={{ gap: 12 }}>
            <Text variant="titleMedium">Status</Text>
            <Divider />

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text variant="bodyLarge">Morning walk</Text>
              </View>
              <YesNoChip ok={summary.morningWalkDone} />
            </View>

            <Divider />

            <View style={{ gap: 6 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text variant="bodyLarge">Routines</Text>
                </View>
                <Chip compact icon="target">
                  {summary.routinesDone}/{summary.routinesTarget}
                </Chip>
              </View>

              <ProgressBar
                progress={
                  summary.routinesTarget > 0
                    ? Math.min(1, summary.routinesDone / summary.routinesTarget)
                    : 0
                }
              />
            </View>

            <Divider />

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text variant="bodyLarge">Night walk</Text>
              </View>
              <YesNoChip ok={summary.nightWalkDone} />
            </View>
          </Card.Content>
        </Card>

        {/* 7-day */}
        <Card mode="outlined">
          <Card.Content style={{ gap: 12 }}>
            <Text variant="titleMedium">Last 7 days</Text>
            <Text variant="bodySmall">
              AM walk, routines progress, PM walk.
            </Text>
          </Card.Content>
        </Card>

        {last7.map((k) => (
          <DayRow key={k} dateKey={k} entry={historyByDate[k] ?? null} />
        ))}
      </ScrollView>
    </View>
  );
}

