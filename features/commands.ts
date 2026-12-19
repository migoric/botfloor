import { cleanup, effect, keymap } from "nsh";
import { Menu } from "nsh/desktop";
import {
  approveSelected,
  botFilter,
  bots,
  filter,
  focusComposer,
  rejectSelected,
  retrySelected,
  selectedTask,
  setFilter,
} from "./store";

/**
 * 命令只定义一次：键盘快捷键、菜单栏、右键菜单都调用 store 里同一个动作。
 * 菜单栏是原生 NSMenu（Window / Edit / 应用菜单由 NSH 补齐），快捷键在菜单里看得见。
 */
export function installCommands() {
  effect(() => {
    const unbind = keymap.bind({
      "mod+k": focusComposer,
      "mod+1": () => setFilter("all"),
      "mod+2": () => setFilter("approval"),
      "mod+3": () => setFilter("running"),
      "mod+4": () => setFilter("done"),
      "mod+enter": approveSelected,
      "mod+backspace": rejectSelected,
      "mod+r": retrySelected,
    });
    cleanup(unbind);
  });

  effect(() => {
    const current = selectedTask();
    const canApprove = current?.state === "needs_approval";
    const canRetry = current?.state === "failed";
    const noBot = botFilter() === null;

    Menu.setApplicationMenu([
      {
        label: "任务",
        submenu: [
          { label: "派活…", shortcut: "mod+k", onSelect: focusComposer },
          { type: "separator" },
          { label: "批准当前任务", shortcut: "mod+enter", disabled: !canApprove, onSelect: approveSelected },
          { label: "拒绝当前任务", shortcut: "mod+backspace", disabled: !canApprove, onSelect: rejectSelected },
          { label: "重试当前任务", shortcut: "mod+r", disabled: !canRetry, onSelect: retrySelected },
        ],
      },
      {
        label: "视图",
        submenu: [
          { label: "全部任务", shortcut: "mod+1", checked: filter() === "all" && noBot, onSelect: () => setFilter("all") },
          { label: "待批准", shortcut: "mod+2", checked: filter() === "approval" && noBot, onSelect: () => setFilter("approval") },
          { label: "进行中", shortcut: "mod+3", checked: filter() === "running" && noBot, onSelect: () => setFilter("running") },
          { label: "已结束", shortcut: "mod+4", checked: filter() === "done" && noBot, onSelect: () => setFilter("done") },
          { type: "separator" },
          {
            label: "只看 Bot",
            submenu: bots().map((b) => ({
              label: b.name,
              checked: botFilter() === b.id,
              onSelect: () => botFilter.set(botFilter() === b.id ? null : b.id),
            })),
          },
        ],
      },
    ]);
    cleanup(() => Menu.setApplicationMenu(null));
  });
}
