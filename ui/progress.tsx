import { createMotion, effect, View } from "nsh";
import { SETTLE } from "./atmosphere";

/**
 * 2px 信号进度线：整条圆角轨道上压一根信号橙细线（墨底上的唯一高饱和色）。
 * - 推进：transform scaleX + 500ms soft settle（只动 transform，不重排）；
 * - 进行中（live）：线里有一道 80pt 的柔光从左扫到右，1.9s 一次，只有正在跑的任务才亮（结束就停）；
 * - 填充自带自上而下的轻微受光，看起来像嵌在卡里的细金属条。
 */

function Sheen() {
  const sweep = createMotion({});
  effect(() => {
    void sweep.play({
      duration: 1900,
      iterations: "infinite",
      easing: "easeInOut",
      keyframes: [{ translateX: -90 }, { translateX: 430 }],
    });
  });
  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        width: 80,
        pointerEvents: "none",
        backgroundImage: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.7), rgba(255,255,255,0))",
        opacity: sweep.opacity,
        transform: sweep.transform,
      }}
    />
  );
}

export function ProgressLine(props: { percent: () => number; live?: () => boolean }) {
  const percent = () => Math.max(0, Math.min(100, props.percent()));
  const live = () => (props.live ? props.live() : false);
  return (
    <View class="relative h-[2px] overflow-hidden rounded-full bg-border">
      <View
        class="relative h-full w-full origin-left overflow-hidden rounded-full bg-signal transition-transform duration-500"
        style={{
          scale: [percent() / 100, 1],
          transitionTimingFunction: `cubic-bezier(${SETTLE.join(", ")})`,
          backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.34), rgba(255,255,255,0) 62%)",
        }}
      >
        <If when={live()}>
          <Sheen />
        </If>
      </View>
    </View>
  );
}

/**
 * 小转圈：正在跑的列表行 / 蜂巢里在忙的专员用。
 * 一个 1.5px 的墨灰圆环 + 一段信号橙弧，900ms 匀速转一圈；只动 transform，由 UI 线程跑。
 */
export function Spinner(props: { size?: number; class?: string }) {
  const spin = createMotion({});
  effect(() => {
    void spin.play({ duration: 900, iterations: "infinite", easing: "linear", keyframes: { rotate: [0, 360] } });
  });
  const px = () => props.size ?? 14;
  return (
    <View
      class={`shrink-0 rounded-full border-[1.5px] border-foreground/15 border-t-signal ${props.class ?? ""}`}
      style={{ width: px(), height: px(), transform: spin.transform }}
    />
  );
}
