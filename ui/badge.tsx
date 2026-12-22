import { Text, View } from "nsh";
import { STATE_META, type TaskState } from "../features/store";

/** 状态指示（v33）：一颗小圆点 + 状态文字，不套彩色胶囊底。 */
const DOT: Record<TaskState, string> = {
  queued: "bg-faint",
  running: "bg-signal",
  needs_approval: "bg-approval",
  done: "bg-done",
  failed: "bg-failed",
};
const TEXT: Record<TaskState, string> = {
  queued: "text-muted-foreground",
  running: "text-signal-ink",
  needs_approval: "text-approval",
  done: "text-muted-foreground",
  failed: "text-destructive",
};

export function StatusBadge(props: { state: TaskState; pulse?: boolean }) {
  const meta = () => STATE_META[props.state];
  const live = () => props.pulse || props.state === "running";
  return (
    <View class="shrink-0 flex-row items-center gap-1.5">
      <View class={`size-1.5 rounded-full ${DOT[props.state]} ${live() ? "animate-pulse" : ""}`} />
      <Text class={`text-caption leading-4 font-medium ${TEXT[props.state]}`}>{meta().label}</Text>
    </View>
  );
}
