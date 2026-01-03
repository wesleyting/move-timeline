export const BLOCK_TYPES = {
  MORNING_WALK: "MORNING_WALK",
  ROUTINES: "ROUTINES",
  HIIT: "HIIT",
  NIGHT_WALK: "NIGHT_WALK",
};

export function buildDefaultPlan() {
  return [
    {
      id: "morning-walk",
      type: BLOCK_TYPES.MORNING_WALK,
      title: "Morning Walk",
      subtitle: "Brisk Walk (2KM~)",
      status: "pending",
    },
    {
      id: "routines-1",
      type: BLOCK_TYPES.ROUTINES,
      title: "Routines",
      subtitle: "Hourly Routine",
      status: "pending",
      routinesTarget: 5,
      routinesDone: 0,
    },
    {
      id: "hiit",
      type: BLOCK_TYPES.HIIT,
      title: "HIIT",
      subtitle: "15 minute Workout",
      status: "pending",
    },
    {
      id: "routines-2",
      type: BLOCK_TYPES.ROUTINES,
      title: "Routines",
      subtitle: "Hourly Routine",
      status: "pending",
      routinesTarget: 5,
      routinesDone: 0,
    },
    {
      id: "night-walk",
      type: BLOCK_TYPES.NIGHT_WALK,
      title: "Night Exercise",
      subtitle: "Light Jogging (~5KM)",
      status: "pending",
    },
  ];
}

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
