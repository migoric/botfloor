import { colorScheme } from "nsh";

/**
 * 表面材质（v22「白纸与秩序」）：撤掉 v19 的工程坐标格和暖光。
 *
 * 那些网格和暖光曾经想做「仪表草图」，但落在真实产品里就是一层挥之不去的装饰噪点——
 * 让界面显得像 demo 而不是工具。v22 只留一层几乎看不出的垂直明暗，给内容一个安静的底：
 * 顶边比底边亮一点点，像一张摊平放在桌上的纸，近看有光，远看是干净的整面。
 * 纯装饰：pointerEvents: none。NSH 的渐变解析只认 linear-gradient / radial-gradient 这组写法。
 */

/** 内容工作区：一束极淡的中性顶光，无网格、无暖色 */
export const SURFACE_LIGHT =
  "linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.35) 30%, rgba(255,255,255,0) 72%)";
export const SURFACE_DARK =
  "linear-gradient(180deg, rgba(255,255,255,0.038) 0%, rgba(255,255,255,0.008) 32%, rgba(255,255,255,0) 70%)";

export function surfaceAtmosphere(): string {
  return colorScheme() === "dark" ? SURFACE_DARK : SURFACE_LIGHT;
}

/**
 * 玻璃工作区的环境底（v26+）：在中性顶光之上叠几团极淡冷暖光晕。
 *
 * 为什么需要：原生 glassEffect 的折射靠采样背后的颜色。纯灰背景上没有色相变化，
 * 玻璃就"看不见"——v26 全量玻璃化在截图上和 v25 几乎无差别，就是这个原因。
 * 这里给内容面一层几乎察觉不到、但足以让玻璃采到冷暖色的底：
 *   冷蓝（左上）+ 暖橙（右下，呼应 signal）+ 一抹青（中上），最后压中性顶光作基底。
 * alpha 极低（浅色 ≤0.10 / 深色 ≤0.14），近看有光、远看仍是干净的整面，不引入花哨感。
 * 纯装饰：pointerEvents: none，由调用方保证。
 */
export function glassAtmosphere(): string {
  if (colorScheme() === "dark") {
    return [
      "radial-gradient(circle at 14% 6%, rgba(104,132,255,0.13), transparent 62%)",
      "radial-gradient(circle at 92% 88%, rgba(232,104,66,0.10), transparent 58%)",
      "radial-gradient(circle at 70% 18%, rgba(64,190,198,0.07), transparent 52%)",
      SURFACE_DARK,
    ].join(", ");
  }
  return [
    "radial-gradient(circle at 14% 6%, rgba(120,142,255,0.09), transparent 62%)",
    "radial-gradient(circle at 92% 88%, rgba(232,120,80,0.07), transparent 58%)",
    "radial-gradient(circle at 70% 18%, rgba(72,196,190,0.05), transparent 52%)",
    SURFACE_LIGHT,
  ].join(", ");
}

/** 一段材料的「落定」曲线：起步快、尾巴长，不弹跳 */
export const SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** 弹入曲线：比 SETTLE 更急的起手，给浮层/滑块用 */
export const SNAP: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** v22：卡片不再堆叠阴影；只在浮层（弹窗/菜单）上保留一层干净的底影 */
export const SHADOW_FLOAT = "0 2px 4px rgba(16,16,18,0.06), 0 24px 56px -20px rgba(16,16,18,0.32)";
