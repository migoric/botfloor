import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { BotAvatar } from "../ui/avatar";
import { composerRef, dispatch, draft, routePreview, sending } from "./store";

/**
 * 派活行：列表上方的一行快速录入（Things 的快速新建 / Linear 的新建行），不是卡片。
 * 左侧 sparkles 图标，中间输入；有草稿时右侧安静地说出大概交给谁、要不要批准，
 * 空着时只留一个回车键帽。按回车或「派活」POST superdesk /dispatch。
 * 连不上时由上方离线横幅负责说明，这行不重复报错。
 */
export function Composer() {
  const route = () => routePreview();
  const hasDraft = () => draft().trim().length > 0;
  return (
    <View class="h-12 shrink-0 flex-row items-center gap-2.5 border-b border-border bg-background ps-4 pe-3">
      <Icon name="sparkles" class="size-4 tint-faint" />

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
        class="h-10 min-w-0 flex-1 bg-transparent px-0 text-[14px] text-foreground placeholder:text-faint"
      />

      <If when={route()}>
        {(bot) => (
          <View class="shrink-0 flex-row items-center gap-1.5">
            <BotAvatar hue={bot().hue} mood="idle" size="sm" />
            <Text class="text-xs text-muted-foreground">{`大概交给 ${bot().name}`}</Text>
            <If when={bot().acts === true}>
              <Text class="text-[11px] font-medium text-approval">需批准</Text>
            </If>
          </View>
        )}
      </If>

      <If
        when={hasDraft()}
        else={<Text class="rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium leading-none text-faint">⏎</Text>}
      >
        <Button
          label={sending() ? "派活中…" : "派活"}
          onPress={() => void dispatch()}
          disabled={sending()}
          size="xs"
        />
      </If>
    </View>
  );
}
