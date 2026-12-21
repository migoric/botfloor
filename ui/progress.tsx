import { createMotion, effect, View } from "nsh";
import { SETTLE } from "./atmosphere";

/**
 * 2px 进度线：整条圆角轨道上压一根主色细线。
 * - 推进：transform scaleX + 500ms soft settle（只动 transform，不重排）；
 * - 进行中（live）：线里有一道 80pt 的柔光从左扫到右，2s 一次，只有正在跑的任务才亮（结束就停）；
 * - 填充自带自上而下的轻微受光，看起来像嵌在纸里的细金属条。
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
        backgroundImage: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.55), rgba(255,255,255,0))",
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
        class="relative h-full w-full origin-left overflow-hidden rounded-full bg-primary transition-transform duration-500"
        style={{
          scale: [percent() / 100, 1],
          transitionTimingFunction: `cubic-bezier(${SETTLE.join(", ")})`,
          backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.30), rgba(255,255,255,0) 62%)",
        }}
      >
        <If when={live()}>
          <Sheen />
        </If>
      </View>
    </View>
  );
}
