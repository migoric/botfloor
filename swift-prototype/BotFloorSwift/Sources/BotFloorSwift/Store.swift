import Foundation
import Observation

@MainActor
@Observable
final class Store {
    var tasks: [DisplayTask] = []
    var bots: [BotsResponse.Bot] = []
    var summary: Board.Summary? = nil
    var isLoading = false
    var draft = ""
    var selectedView: NavItem = .now
    var lastError: String? = nil

    // 蜂巢与治理（旁路端点，失败时为 nil，不拖垮整屏）
    var hive: HiveResponse? = nil
    var gatewayPolicy: GatewayPolicy? = nil
    var memory: MemoryData? = nil
    var audit: AuditData? = nil
    var selectedBotId: String? = nil

    private let base = "http://127.0.0.1:8788"

    enum NavItem: String, CaseIterable, Identifiable {
        case now = "此刻"
        case tasks = "任务"
        case hive = "蜂巢"
        case automate = "自动化"
        case governance = "治理"
        var id: String { rawValue }
    }

    var activeTasks: [DisplayTask] {
        tasks.filter { $0.state != .done }
            .sorted {
                let order: [TaskState: Int] = [.needsApproval: 0, .inFlight: 1, .queued: 2, .failed: 3, .done: 4]
                return order[$0.state, default: 9] < order[$1.state, default: 9]
            }
    }

    var recentDone: [DisplayTask] {
        tasks.filter { $0.state == .done }.sorted { $0.createdAt > $1.createdAt }.prefix(3).map { $0 }
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        // 主端点与旁路端点并行；旁路用 optional try 隔离，老服务缺端点也能显示主屏
        async let boardReq = fetch(Board.self, from: "/board")
        async let botsReq = fetch(BotsResponse.self, from: "/bots")
        async let hiveReq = fetchOptional(HiveResponse.self, from: "/hive")
        async let gatewayReq = fetchOptional(GatewayPolicy.self, from: "/gateway/policy")
        async let memoryReq = fetchOptional(MemoryData.self, from: "/memory")
        async let auditReq = fetchOptional(AuditData.self, from: "/audit")
        do {
            let (board, botsResp, hiveResp, gateway, mem, auditData) = try await (
                boardReq, botsReq, hiveReq, gatewayReq, memoryReq, auditReq
            )
            self.summary = board.summary
            self.bots = botsResp.bots
            // needsAction 与 recent 可能重叠（同一任务 suspended 后又在 recent），按 id 去重
            var seen = Set<String>()
            let merged = (board.needsAction + board.recent).filter { seen.insert($0.taskId).inserted }
            self.tasks = merged.map { DisplayTask.from($0, bots: botsResp.bots) }
            self.hive = hiveResp
            self.gatewayPolicy = gateway
            self.memory = mem
            self.audit = auditData
            self.lastError = nil
        } catch {
            self.lastError = "连接后端失败：\(error.localizedDescription)"
        }
    }

    /// 纯网络方法，不触碰 actor 状态 → nonisolated 避免跨隔离边界返回 non-Sendable
    private nonisolated func fetchOptional<T: Decodable>(_ type: T.Type, from path: String) async -> T? {
        try? await fetch(type, from: path)
    }

    func dispatch(_ text: String) async {
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        guard let url = URL(string: base + "/dispatch") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: [
            "task": text, "source": "botfloor-swift"
        ])
        _ = try? await URLSession.shared.data(for: req)
        draft = ""
        await load()
    }

    private nonisolated func fetch<T: Decodable>(_ type: T.Type, from path: String) async throws -> T {
        guard let url = URL(string: base + path) else { throw URLError(.badURL) }
        let (data, _) = try await URLSession.shared.data(from: url)
        return try JSONDecoder().decode(T.self, from: data)
    }
}
