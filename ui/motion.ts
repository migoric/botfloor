import { createMotion, type Motion, type MotionSpec } from "nsh";
import { SETTLE } from "./atmosphere";

/**
 * 动效令牌只在这里定义一次（其余组件不写 magic number）：
 * - 时长：instant 120 / fast 180 / base 240 / slow 360 / slower 500
 * - 曲线：进入 ease-out、两处之间 in-out、落定 SETTLE（cubic-bezier(0.22, 1, 0.36, 1)）
 * - 距离：4（标签）/ 8（弹出）/ 12（整页详情）
 * - 只动 opacity 和 transform；减动效由 NSH 的 motion 自己落到终点（不用另写分支）。
 */

/** 一段入场：淡入 + 上浮。delay 给列表波浪用，调用方自己按 index 截顶 */
export function enterSpec(delay = 0, distance = 8, duration = 380): MotionSpec {
  return {
    delay,
    duration,
    keyframes: [
      { opacity: 0, translateY: distance, easing: SETTLE },
      { opacity: 1, translateY: 0 },
    ],
  };
}

/** 组件挂载即播的入场 motion（用于条件挂载的卡片、行、空态） */
export function riseIn(options?: { delay?: number; distance?: number; duration?: number }): Motion {
  return createMotion({
    enter: enterSpec(options?.delay ?? 0, options?.distance ?? 8, options?.duration ?? 380),
  });
}

/** 自上而下落下的入场（离线条、命令面板内层用） */
export function dropIn(options?: { delay?: number; distance?: number; duration?: number }): Motion {
  return createMotion({
    enter: {
      delay: options?.delay ?? 0,
      duration: options?.duration ?? 300,
      keyframes: [
        { opacity: 0, translateY: -(options?.distance ?? 8), easing: SETTLE },
        { opacity: 1, translateY: 0 },
      ],
    },
  });
}

/** 详情页切换任务时的整页入场：淡入 + 12pt 上浮，慢 420ms */
export function detailSpec(): MotionSpec {
  return enterSpec(0, 12, 420);
}

/** 列表行的波浪延迟：前 8 行依次 34ms，后面的不再等 */
export function waveDelay(index: number, step = 34, max = 8): number {
  return Math.min(index, max) * step;
}
