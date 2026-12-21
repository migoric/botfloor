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
        async let boardReq = fetch(Board.self, from: "/board")
        async let botsReq = fetch(BotsResponse.self, from: "/bots")
        do {
            let (board, botsResp) = try await (boardReq, botsReq)
            self.summary = board.summary
            self.bots = botsResp.bots
            // needsAction 与 recent 可能重叠（同一任务 suspended 后又在 recent），按 id 去重
            var seen = Set<String>()
            let merged = (board.needsAction + board.recent).filter { seen.insert($0.taskId).inserted }
            self.tasks = merged.map { DisplayTask.from($0, bots: botsResp.bots) }
            self.lastError = nil
        } catch {
            self.lastError = "连接后端失败：\(error.localizedDescription)"
        }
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

    private func fetch<T: Decodable>(_ type: T.Type, from path: String) async throws -> T {
        guard let url = URL(string: base + path) else { throw URLError(.badURL) }
        let (data, _) = try await URLSession.shared.data(from: url)
        return try JSONDecoder().decode(T.self, from: data)
    }
}
