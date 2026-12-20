import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { BotAvatar } from "../ui/avatar";
import { composerRef, dispatch, draft, routePreview, sending } from "./store";

/**
 * 派活框：内容区里第一件抬起的白色卡片（Things 的快速新建 / Raycast 的输入条），不是一条边框线。
 * 左边一颗钴蓝 sparkles，中间 14pt 输入；有草稿时右侧安静地说出大概交给谁、要不要批准，
 * 再交出钴蓝的「派活」；空着时只留一个 ⏎ 键帽。按回车或点按钮都 POST superdesk /dispatch。
 */
export function Composer() {
  const route = () => routePreview();
  const hasDraft = () => draft().trim().length > 0;
  return (
    <View class="shrink-0 px-5 pb-3 pt-4">
      <View class="h-12 flex-row items-center gap-2.5 rounded-xl border border-border bg-card ps-3.5 pe-2 shadow-sm transition-colors duration-100 focus-within:border-ring">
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
          class="h-10 min-w-0 flex-1 bg-transparent px-0 text-[14px] text-foreground placeholder:text-faint"
        />

        <If when={route()}>
          {(bot) => (
            <View class="shrink-0 flex-row items-center gap-1.5">
              <BotAvatar hue={bot().hue} mood="idle" size="sm" />
              <Text class="text-xs text-muted-foreground">{`大概交给 ${bot().name}`}</Text>
              <If when={bot().acts === true}>
                <Text class="h-5 rounded-full bg-approval/10 px-2 text-[10px] font-semibold leading-5 text-approval">
                  需批准
                </Text>
              </If>
            </View>
          )}
        </If>

        <If when={hasDraft()} else={<Kbd label="⏎" class="me-1" />}>
          <Button
            label={sending() ? "派活中…" : "派活"}
            onPress={() => void dispatch()}
            disabled={sending()}
            size="md"
          />
        </If>
      </View>
    </View>
  );
}
