import SwiftUI
import AppKit

@main
struct BotFloorSwiftApp: App {
    @State private var store = Store()
    // 验证用：命令行传 -dark 强制深色，便于确定性截图
    private var forceDark: Bool { CommandLine.arguments.contains("-dark") }
    // 验证用：-view=governance|hive|now|tasks 直接定位初始屏，省去点击侧栏
    private var initialView: Store.NavItem {
        let arg = CommandLine.arguments.first { $0.hasPrefix("-view=") }
        let raw: String
        if let arg = arg {
            raw = String(arg.dropFirst("-view=".count))
        } else {
            raw = ""
        }
        switch raw {
        case "tasks": return .tasks
        case "hive": return .hive
        case "automate": return .automate
        case "governance": return .governance
        default: return .now
        }
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
                .frame(minWidth: 900, minHeight: 620)
                .preferredColorScheme(forceDark ? .dark : nil)
                .onAppear { store.selectedView = initialView }
        }
        .windowStyle(.titleBar)
        .windowToolbarStyle(.unified)
        .defaultSize(width: 1180, height: 760)
        .commands {
            CommandGroup(replacing: .newItem) {}
        }
    }
}
