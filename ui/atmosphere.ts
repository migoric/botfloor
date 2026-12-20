import { colorScheme } from "nsh";

/**
 * 表面材质：光、纸纹、墨面。
 *
 * 质感不靠渐变按钮和大阴影，而是三件安静的东西：
 * 1. 桌面上斜落的一束窗光（圆形的径向暖光）+ 右下角的反光（防止米纸发死）；
 * 2. 极淡的经纬纤维纹（1px 线、3px 周期，透明度 1–2%）：远看是纸，近看有织理；
 * 3. 墨色侧栏的竖向油光：顶部受光、底部收暗，像一块刷过漆的木板。
 * 全是纯装饰：pointerEvents: none，两套主题各一份（颜色不能写死，深色下得换一套）。
 * NSH 的渐变解析只认 `radial-gradient(circle at X Y, …)` 这组写法（椭圆的尺寸 + 负百分比会整条失效）。
 */

export const PAPER_LIGHT = [
  "radial-gradient(circle at 6% 0%, rgba(255,252,244,0.95) 0%, rgba(255,252,244,0) 60%)",
  "radial-gradient(circle at 100% 110%, rgba(168,132,76,0.11) 0%, rgba(168,132,76,0) 60%)",
  "repeating-linear-gradient(0deg, rgba(66,52,32,0.014) 0 1px, transparent 1px 3px)",
  "repeating-linear-gradient(90deg, rgba(66,52,32,0.009) 0 1px, transparent 1px 3px)",
].join(", ");

export const PAPER_DARK = [
  "radial-gradient(circle at 10% 0%, rgba(255,236,200,0.062) 0%, rgba(255,236,200,0) 55%)",
  "radial-gradient(circle at 100% 110%, rgba(88,140,120,0.075) 0%, rgba(88,140,120,0) 60%)",
  "repeating-linear-gradient(0deg, rgba(255,246,230,0.008) 0 1px, transparent 1px 3px)",
  "repeating-linear-gradient(90deg, rgba(255,246,230,0.005) 0 1px, transparent 1px 3px)",
].join(", ");

/** 米纸工作区的环境光与纸纹（随深浅色切换） */
export function paperAtmosphere(): string {
  return colorScheme() === "dark" ? PAPER_DARK : PAPER_LIGHT;
}

/** 墨色侧栏的油光：顶部暖光 + 竖向受光到收暗（侧栏两套主题恒深，一份就够） */
export const SIDEBAR_SHEEN = [
  "radial-gradient(circle at 0% 0%, rgba(255,240,214,0.085) 0%, rgba(255,240,214,0) 62%)",
  "linear-gradient(180deg, rgba(255,244,224,0.05) 0%, rgba(255,244,224,0.01) 24%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.24) 100%)",
].join(", ");

/** 侧栏右缘的一线高光：把墨面和工作区切开，不靠一条死黑线 */
export const SIDEBAR_EDGE =
  "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 26%, rgba(255,255,255,0.015) 68%, rgba(255,255,255,0.05) 100%)";

/** 一段材料的「落定」曲线：起步快、尾巴长，不弹跳（Apple / affect 的 soft settle） */
export const SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];
