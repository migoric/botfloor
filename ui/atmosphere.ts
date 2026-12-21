import { colorScheme } from "nsh";

/**
 * 表面材质：一套接近 macOS 原生应用的分层。
 *
 * 1. 内容面：近白干净表面，只在上、下压极淡的冷灰光，让纯白不发死；
 * 2. 侧栏：浅灰半透镜面（顶亮底暗的一线柔光），右缘一条发丝边（border-sidebar-border）；
 * 3. 深色下各自换一套（颜色不能写死）。
 * 纯装饰：pointerEvents: none。NSH 的渐变解析只认 `radial-gradient(circle at X Y, …)` 这组写法。
 */

export const SURFACE_LIGHT = [
  "radial-gradient(circle at 14% 0%, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0) 55%)",
  "linear-gradient(180deg, rgba(246,247,250,0) 0%, rgba(239,242,247,0.7) 100%)",
].join(", ");

export const SURFACE_DARK = [
  "radial-gradient(circle at 16% 0%, rgba(96,118,160,0.11) 0%, rgba(96,118,160,0) 60%)",
  "linear-gradient(180deg, rgba(255,255,255,0.02) 0%, rgba(0,0,0,0.16) 100%)",
].join(", ");

/** 内容工作区的环境光（随深浅色切换） */
export function surfaceAtmosphere(): string {
  return colorScheme() === "dark" ? SURFACE_DARK : SURFACE_LIGHT;
}

/** 侧栏的柔光：浅色是磨砂玻璃的顶光，深色是暗面的一抹冷光 */
export function sidebarSheen(): string {
  return colorScheme() === "dark"
    ? "linear-gradient(180deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.015) 22%, rgba(0,0,0,0.12) 100%)"
    : "linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.26) 18%, rgba(0,0,0,0.012) 100%)";
}

/** 一段材料的「落定」曲线：起步快、尾巴长，不弹跳（Apple / affect 的 soft settle） */
export const SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];
