import SwiftUI

struct PrioritySuggestions: View {
    private struct Result: Decodable {
        struct Pick: Decodable {
            let index: Int
            let title: String
            let reason: String
        }
        let picks: [Pick]
        let prompt: String?
        let ai: Bool?
    }

    let day: Date
    let entries: [PlannerEntry]
    let priorities: [Int: DayPriority]
    let accept: (String) -> Void
    @AppStorage("planner.webServer") private var server = PlannerAssistant.defaultServer
    @State private var result: Result?

    // Stable across clock ticks and typing. Refresh when a block ends or the plan changes.
    private var snapshot: Data {
        let now = Date.now
        let items: [[String: Any]] = entries.map { entry in
            let task = entry.kind == .task
            return ["title": entry.title, "task": task, "due": task, "time": entry.clock,
                    "category": entry.category ?? "", "minutes": task ? entry.estimate ?? 0 : entry.duration,
                    "completed": entry.isComplete, "ended": !task && entry.end <= now,
                    "shell": entry.shell == true, "must": entry.priority == 3, "optional": entry.priority == 1]
        }
        return (try? JSONSerialization.data(withJSONObject: items, options: .sortedKeys)) ?? Data()
    }

    var body: some View {
        let data = snapshot
        let picks = (result?.picks ?? []).filter { pick in
            !priorities.values.contains { $0.title.caseInsensitiveCompare(pick.title) == .orderedSame }
        }.prefix(max(0, 3 - priorities.count))
        VStack(alignment: .leading, spacing: 4) {
            if !picks.isEmpty {
                Text(result?.ai == true ? "AI suggestions" : "Suggested for this day")
                    .font(.caption.weight(.medium)).foregroundStyle(.secondary)
                ForEach(picks, id: \.index) { pick in
                    Button { accept(pick.title) } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(pick.title).font(.subheadline.weight(.medium))
                                Text(pick.reason).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "plus.circle").foregroundStyle(PlannerStyle.accent)
                        }
                        .frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Add priority " + pick.title)
                }
            }
        }
        .task(id: data) {
            guard let items = try? JSONSerialization.jsonObject(with: data) else { return }
            var args: [String: Any] = ["day": CloudDate.dayKey(day, timeZone: .current), "items": items]
            let local: Result? = try? TodayCommand.run("PrioritySuggestions", function: "prioritySuggestions", arguments: args)
            result = local
            guard let prompt = local?.prompt, !server.isEmpty else { return }
            do {
                try await Task.sleep(for: .milliseconds(600))
                args["reply"] = try await TodayCommand.ask(prompt, server: server)
                try Task.checkCancellation()
                result = try TodayCommand.run("PrioritySuggestions", function: "prioritySuggestions", arguments: args) as Result
            } catch { /* Keep the local ranking when the server is unavailable. */ }
        }
    }
}
