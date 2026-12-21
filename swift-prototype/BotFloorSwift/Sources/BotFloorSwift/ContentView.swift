import SwiftUI
import AppKit

// MARK: - 根容器：NavigationSplitView 是 macOS 原生的双栏骨架
struct ContentView: View {
    @Environment(Store.self) private var store

    var body: some View {
        NavigationSplitView(columnVisibility: .constant(.all)) {
            Sidebar()
                .navigationSplitViewColumnWidth(min: 220, ideal: 240, max: 280)
        } detail: {
            Group {
                switch store.selectedView {
                case .now: NowView()
                case .tasks: TasksView()
                case .hive: PlaceholderView(icon: "hexagon", title: "蜂巢", subtitle: "团队与协作")
                case .automate: PlaceholderView(icon: "clock", title: "自动化", subtitle: "定时与触发")
                case .governance: PlaceholderView(icon: "shield.checkered", title: "治理与可观测", subtitle: "工具网关 · 记忆 · 审计")
                }
            }
            .frame(minWidth: 620)
        }
        .navigationSplitViewStyle(.balanced)
        .task { await store.load() }
    }
}

// MARK: - 侧栏：Liquid Glass 只用在导航层（HIG 正确用法）
struct Sidebar: View {
    @Environment(Store.self) private var store

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // 品牌区
            HStack(spacing: 10) {
                Image(systemName: "sparkles.rectangle.stack.fill")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(.primary)
                Text("BotFloor")
                    .font(.system(size: 15, weight: .semibold, design: .rounded))
                Spacer()
            }
            .padding(.horizontal, 16)
            .frame(height: 56)

            // 导航项
            VStack(spacing: 2) {
                ForEach(Store.NavItem.allCases) { item in
                    NavRow(item: item)
                }
            }
            .padding(.horizontal, 12)
            .padding(.top, 8)

            Spacer()

            // 底部状态
            HStack(spacing: 8) {
                Circle()
                    .fill(.green)
                    .frame(width: 7, height: 7)
                VStack(alignment: .leading, spacing: 1) {
                    Text("本机服务")
                        .font(.system(size: 12, weight: .medium))
                    Text("127.0.0.1:8788")
                        .font(.system(size: 10))
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }
            .padding(16)
        }
        // 玻璃材质：系统原生，按下时 interactive 发光
        .glassEffect(.regular.interactive(), in: RoundedRectangle(cornerRadius: 0))
        .frame(maxHeight: .infinity)
    }
}

struct NavRow: View {
    @Environment(Store.self) private var store
    let item: Store.NavItem
    @State private var hovered = false

    private var isSelected: Bool { store.selectedView == item }

    private var icon: String {
        switch item {
        case .now: return "waveform.path.ecg"
        case .tasks: return "checklist"
        case .hive: return "hexagon"
        case .automate: return "clock"
        case .governance: return "shield.checkered"
        }
    }

    private var badge: Int? {
        switch item {
        case .now: return store.summary?.needsAction
        case .tasks: return store.summary?.inFlight
        default: return nil
        }
    }

    var body: some View {
        Button {
            withAnimation(.spring(response: 0.35, dampingFraction: 0.82)) {
                store.selectedView = item
            }
        } label: {
            HStack(spacing: 10) {
                Image(systemName: icon)
                    .font(.system(size: 15, weight: .medium))
                    .frame(width: 20)
                Text(item.rawValue)
                    .font(.system(size: 13, weight: isSelected ? .semibold : .regular))
                Spacer()
                if let badge, badge > 0 {
                    Text("\(badge)")
                        .font(.system(size: 11, weight: .semibold))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(.orange.gradient, in: Capsule())
                }
            }
            .padding(.horizontal, 10)
            .frame(height: 34)
            .background {
                if isSelected {
                    RoundedRectangle(cornerRadius: 8)
                        .fill(Color(accentForNSColor: .controlAccentColor).opacity(0.14))
                } else if hovered {
                    RoundedRectangle(cornerRadius: 8)
                        .fill(.quaternary)
                }
            }
            .contentShape(RoundedRectangle(cornerRadius: 8))
        }
        .buttonStyle(.plain)
        .onHover { hovered = $0 }
    }
}

// MARK: - 此刻工作台
struct NowView: View {
    @Environment(Store.self) private var store

    var body: some View {
        VStack(spacing: 0) {
            // 顶部标题栏
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("此刻")
                        .font(.system(size: 26, weight: .bold, design: .rounded))
                    Text(store.summary.map { "\($0.inFlight) 件在推进 · \($0.needsAction) 件等你拍板" } ?? "正在连接…")
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                }
                Spacer()
                if store.isLoading {
                    ProgressView().controlSize(.small)
                }
            }
            .padding(.horizontal, 28)
            .padding(.vertical, 20)

            Divider()

            // 时间线
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if store.activeTasks.isEmpty {
                        EmptyNow()
                    } else {
                        ForEach(store.activeTasks) { task in
                            HeartbeatCard(task: task)
                                .transition(.asymmetric(
                                    insertion: .scale(scale: 0.97).combined(with: .opacity).combined(with: .move(edge: .top)),
                                    removal: .opacity
                                ))
                        }
                    }

                    if !store.recentDone.isEmpty {
                        RecentDoneSection(tasks: store.recentDone)
                            .padding(.top, 8)
                    }
                }
                .padding(28)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .animation(.spring(response: 0.45, dampingFraction: 0.8), value: store.activeTasks.count)

            Divider()

            // 常驻输入：玻璃材质
            ComposerBar()
                .padding(.horizontal, 28)
                .padding(.vertical, 16)
        }
        .background(Color(nsColor: .windowBackgroundColor))
    }
}

// MARK: - 活跃任务心跳卡
struct HeartbeatCard: View {
    @Environment(Store.self) private var store
    let task: DisplayTask
    @State private var appeared = false

    private var stateColor: Color {
        switch task.state {
        case .needsApproval: return .orange
        case .inFlight: return .blue
        case .queued: return .secondary
        case .failed: return .red
        default: return .secondary
        }
    }

    private var stateLabel: String {
        switch task.state {
        case .needsApproval: return "等你拍板"
        case .inFlight: return "进行中"
        case .queued: return "排队中"
        case .failed: return "失败"
        default: return ""
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: 12) {
                // 状态点
                ZStack {
                    Circle().fill(stateColor.opacity(0.15)).frame(width: 12, height: 12)
                    Circle().fill(stateColor).frame(width: 6, height: 6)
                }
                .padding(.top, 4)

                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 8) {
                        Text(task.title)
                            .font(.system(size: 14, weight: .medium))
                            .lineLimit(2)
                        Spacer()
                        Text(stateLabel)
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(stateColor)
                    }
                    HStack(spacing: 6) {
                        Text(task.botName)
                            .font(.system(size: 12))
                            .foregroundStyle(.secondary)
                        Text("·")
                            .foregroundStyle(.tertiary)
                        Text(task.source)
                            .font(.system(size: 12))
                            .foregroundStyle(.tertiary)
                    }

                    // 审批卡：从心跳里 materialize 浮现
                    if task.state == .needsApproval {
                        ApprovalCard(task: task)
                            .padding(.top, 6)
                            .opacity(appeared ? 1 : 0)
                            .offset(y: appeared ? 0 : 8)
                            .scaleEffect(appeared ? 1 : 0.98)
                    }
                }
            }
            .padding(16)
        }
        .background {
            RoundedRectangle(cornerRadius: 12)
                .fill(Color(nsColor: .controlBackgroundColor))
        }
        .overlay {
            RoundedRectangle(cornerRadius: 12)
                .strokeBorder(.quaternary, lineWidth: 0.5)
        }
        .onAppear {
            withAnimation(.spring(response: 0.5, dampingFraction: 0.78).delay(0.05)) {
                appeared = true
            }
        }
    }
}

struct ApprovalCard: View {
    let task: DisplayTask

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Image(systemName: "hand.raised.fill")
                    .font(.system(size: 11))
                Text("需要你批准")
                    .font(.system(size: 12, weight: .semibold))
            }
            .foregroundStyle(.orange)

            Text(task.approvalWhy ?? "有一项操作等你拍板")
                .font(.system(size: 13, weight: .medium))

            HStack(spacing: 8) {
                Button("批准") {}
                    .buttonStyle(.glassProminent)
                    .tint(.accentColor)
                Button("拒绝") {}
                    .buttonStyle(.glass)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 10)
                .fill(Color.orange.opacity(0.08))
        }
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(Color.orange.opacity(0.25), lineWidth: 0.5)
        }
    }
}

// MARK: - 刚刚完成
struct RecentDoneSection: View {
    let tasks: [DisplayTask]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("刚刚完成")
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(.secondary)
                .padding(.bottom, 6)
            ForEach(tasks) { t in
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill")
                        .font(.system(size: 12))
                        .foregroundStyle(.green)
                    Text(t.title)
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                    Spacer()
                }
                .padding(.vertical, 5)
            }
        }
    }
}

// MARK: - 空态
struct EmptyNow: View {
    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: "sparkles")
                .font(.system(size: 34, weight: .light))
                .foregroundStyle(.tertiary)
            Text("此刻没有在跑的活")
                .font(.system(size: 17, weight: .semibold))
            Text("说一句话派个活，团队开工后这里会显示每一步进展。")
                .font(.system(size: 12))
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 80)
    }
}

// MARK: - 常驻输入
struct ComposerBar: View {
    @Environment(Store.self) private var store

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "sparkles")
                .foregroundStyle(.secondary)
            TextField("说一句话，交给你的团队…", text: Bindable(store).draft)
                .textFieldStyle(.plain)
                .font(.system(size: 14))
                .onSubmit { Task { await store.dispatch(store.draft) } }
            Button {
                Task { await store.dispatch(store.draft) }
            } label: {
                Image(systemName: "arrow.up.circle.fill")
                    .font(.system(size: 20))
            }
            .buttonStyle(.plain)
            .disabled(store.draft.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .padding(12)
        .glassEffect(.regular.interactive(), in: RoundedRectangle(cornerRadius: 12))
    }
}

// MARK: - 任务视图（占位，保留入口）
struct TasksView: View {
    @Environment(Store.self) private var store
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("任务")
                .font(.system(size: 26, weight: .bold, design: .rounded))
                .padding(.horizontal, 28).padding(.vertical, 20)
            Divider()
            List(store.tasks) { t in
                VStack(alignment: .leading, spacing: 4) {
                    Text(t.title).font(.system(size: 13, weight: .medium))
                    Text(t.state.rawValue).font(.system(size: 11)).foregroundStyle(.secondary)
                }
            }
            .listStyle(.inset)
        }
        .background(Color(nsColor: .windowBackgroundColor))
    }
}

struct PlaceholderView: View {
    let icon: String
    let title: String
    let subtitle: String
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 40)).foregroundStyle(.tertiary)
            Text(title).font(.system(size: 22, weight: .semibold))
            Text(subtitle).font(.system(size: 12)).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(nsColor: .windowBackgroundColor))
    }
}

// MARK: - NSColor 适配
extension Color {
    init(accentForNSColor color: NSColor) {
        self.init(nsColor: color)
    }
}
