import { colorScheme } from "nsh";

/**
 * 表面材质（v19「墨与信号」）：骨白画布 + 一层极淡的工程坐标格（88pt 一道经纬线）。
 *
 * 1. 内容面：骨白底上铺 88pt 的细网格（横 2% / 竖 3% 墨），再压一束左上暖光——
 *    远看是干净的纸，近看有刻度，像一张仪表草图，不是一片死白；
 * 2. 侧栏：同一套骨白偏灰，顶部受光；选中项是墨色药丸（见 sidebar）；
 * 3. 深色下换成炭黑底 + 3% 白网格 + 左上一点信号橙的余温。
 * 纯装饰：pointerEvents: none。NSH 的渐变解析只认 `repeating-linear-gradient(90deg, … 0 1px, transparent 1px Npx)`
 * 和 `radial-gradient(circle at X Y, …)` 这组写法。
 */

export const SURFACE_LIGHT = [
  "radial-gradient(circle at 10% 0%, rgba(255,250,238,0.92) 0%, rgba(255,250,238,0) 55%)",
  "repeating-linear-gradient(90deg, rgba(22,22,24,0.03) 0 1px, transparent 1px 88px)",
  "repeating-linear-gradient(0deg, rgba(22,22,24,0.02) 0 1px, transparent 1px 88px)",
].join(", ");

export const SURFACE_DARK = [
  "radial-gradient(circle at 12% 0%, rgba(255,122,69,0.06) 0%, rgba(255,122,69,0) 55%)",
  "repeating-linear-gradient(90deg, rgba(255,255,255,0.024) 0 1px, transparent 1px 88px)",
  "repeating-linear-gradient(0deg, rgba(255,255,255,0.016) 0 1px, transparent 1px 88px)",
].join(", ");

/** 内容工作区的环境光与坐标格（随深浅色切换） */
export function surfaceAtmosphere(): string {
  return colorScheme() === "dark" ? SURFACE_DARK : SURFACE_LIGHT;
}

/** 侧栏的顶光：浅色是骨白面上的一层柔光，深色是炭面上的一线冷光 */
export function sidebarSheen(): string {
  return colorScheme() === "dark"
    ? "linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0.012) 22%, rgba(0,0,0,0.14) 100%)"
    : "linear-gradient(180deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.2) 20%, rgba(0,0,0,0.015) 100%)";
}

/** 一段材料的「落定」曲线：起步快、尾巴长，不弹跳 */
export const SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** 弹入曲线：比 SETTLE 更急的起手，给浮层/滑块用 */
export const SNAP: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** 卡片落影：贴地硬影 + 一层宽而淡的扩散影（不用 ring，也不用发光） */
export const SHADOW_RAISED = "0 1px 1px rgba(16,16,18,0.05), 0 10px 24px -14px rgba(16,16,18,0.18)";
export const SHADOW_FLOAT = "0 2px 4px rgba(16,16,18,0.06), 0 24px 56px -20px rgba(16,16,18,0.32)";
