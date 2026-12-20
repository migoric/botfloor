import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { composerRef, dispatch, draft, routePreview, sending } from "./store";

/**
 * 派活卡：列表列里唯一长期抬起的白纸（负责「统一入口」）。
 * 平时只有一行：松绿 sparkles + 输入 + ⏎ 键帽；有草稿时键帽换成松绿「派活」，
 * 卡片底部展开一条细分隔线，安静地说出 Router 大概会交给谁、要不要批准。
 */

const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

export function Composer() {
  const route = () => routePreview();
  const hasDraft = () => draft().trim().length > 0;
  return (
    <View class="shrink-0 px-5 pb-3 pt-1">
      <View class="overflow-hidden rounded-[12px] border border-border bg-card shadow-sm transition-colors duration-150 focus-within:border-primary/60">
        <View class="h-11 flex-row items-center gap-2.5 ps-3 pe-2">
          <Icon name="sparkles" class="size-4 tint-primary" />

          <Input
            ref={composerRef}
            testID="dispatch"
            value={draft()}
            onChange={({ value }) => draft.set(value)}
            onSubmit={() => {
              void dispatch();
            }}
            submitBehavior="submit"
            returnKeyType="send"
            placeholder="派一个活…"
            class="h-10 min-w-0 flex-1 bg-transparent px-0 text-[13.5px] text-foreground placeholder:text-faint"
          />

          <If when={hasDraft()} else={<Kbd label="⏎" class="me-1" />}>
            <Button
              label={sending() ? "派活中…" : "派活"}
              onPress={() => void dispatch()}
              disabled={sending()}
              size="sm"
            />
          </If>
        </View>

        <If when={route()}>
          {(bot) => (
            <View class="flex-row items-center gap-1.5 border-t border-border/70 px-3 py-2">
              <View class={`size-2 shrink-0 rounded-full ${HUE_DOT[bot().hue] ?? HUE_DOT[1]}`} />
              <Text class="text-[11.5px] text-muted-foreground">{`大概交给 ${bot().name}`}</Text>
              <If when={bot().acts === true}>
                <Text class="ms-1 text-[11px] font-medium text-approval">需批准</Text>
              </If>
            </View>
          )}
        </If>
      </View>
    </View>
  );
}
