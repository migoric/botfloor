import { Image } from "nsh";
import activity from "../assets/icons/activity.svg";
import alert from "../assets/icons/alert.svg";
import arrowUp from "../assets/icons/arrow-up.svg";
import checkCircle from "../assets/icons/check-circle.svg";
import chevronDown from "../assets/icons/chevron-down.svg";
import chevronLeft from "../assets/icons/chevron-left.svg";
import chevronRight from "../assets/icons/chevron-right.svg";
import circle from "../assets/icons/circle.svg";
import circleX from "../assets/icons/circle-x.svg";
import clock from "../assets/icons/clock.svg";
import hexagon from "../assets/icons/hexagon.svg";
import command from "../assets/icons/command.svg";
import copy from "../assets/icons/copy.svg";
import inbox from "../assets/icons/inbox.svg";
import minusCircle from "../assets/icons/minus-circle.svg";
import plus from "../assets/icons/plus.svg";
import refresh from "../assets/icons/refresh.svg";
import search from "../assets/icons/search.svg";
import sparkles from "../assets/icons/sparkles.svg";
import store from "../assets/icons/store.svg";
import terminal from "../assets/icons/terminal.svg";
import wifiOff from "../assets/icons/wifi-off.svg";
import x from "../assets/icons/x.svg";
import zap from "../assets/icons/zap.svg";

/**
 * 一套单色 SVG 图标（24 网格、1.75 描边），和界面同一套墨色。
 * 图标永远用 tint-* 从主题取色，不写死颜色；尺寸由调用方给。
 */

const ICONS = {
  activity,
  alert,
  "arrow-up": arrowUp,
  "check-circle": checkCircle,
  "chevron-down": chevronDown,
  "chevron-left": chevronLeft,
  "chevron-right": chevronRight,
  circle,
  "circle-x": circleX,
  clock,
  command,
  copy,
  hexagon,
  inbox,
  "minus-circle": minusCircle,
  plus,
  refresh,
  search,
  sparkles,
  store,
  terminal,
  "wifi-off": wifiOff,
  x,
  zap,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon(props: { name: IconName; class?: string }) {
  return (
    <Image
      src={ICONS[props.name]}
      class={`size-4 shrink-0 ${props.class ?? "tint-muted-foreground"}`}
    />
  );
}
