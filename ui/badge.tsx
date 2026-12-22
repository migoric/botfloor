import { Text, View } from "nsh";
import { STATE_META, type TaskState } from "../features/store";

/**
 * 状态软胶囊（v32）：低饱和柔色底 + 圆点 + 同色文字；进行中圆点带柔和呼吸。
 */
const PILL: Record<TaskState, string> = {
  queued: "bg-secondary text-muted-foreground",
  running: "bg-signal/10 text-signal-ink",
  needs_approval: "bg-approval/10 text-approval",
  done: "bg-secondary text-muted-foreground",
  failed: "bg-destructive/10 text-destructive",
};
const DOT: Record<TaskState, string> = {
  queued: "bg-faint",
  running: "bg-signal",
  needs_approval: "bg-approval",
  done: "bg-done",
  failed: "bg-failed",
};

export function StatusBadge(props: { state: TaskState; pulse?: boolean }) {
  const meta = () => STATE_META[props.state];
  const live = () => props.pulse || props.state === "running";
  return (
    <View class={`shrink-0 flex-row items-center gap-1.5 rounded-full px-2.5 py-[3px] ${PILL[props.state]}`}>
      <View class={`size-1.5 rounded-full ${DOT[props.state]} ${live() ? "animate-pulse" : ""}`} />
      <Text class={`text-caption leading-4 font-medium ${PILL[props.state].split(" ").pop() ?? ""}`}>{meta().label}</Text>
    </View>
  );
}
