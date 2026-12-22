import ActivityKit
import SwiftUI

private typealias Session = Activity<DayActivity>

extension PlannerStore {
    private func dayContent(now: Date) -> ActivityContent<DayActivity.ContentState>? {
        guard let snapshot = Overview.read(), snapshot.owner == overviewOwner,
              let day = snapshot.day(at: now) else { return nil }
        let state = DayActivity.ContentState(day: day, now: now)
        return ActivityContent(state: state, staleDate: state.expiry)
    }

    func startDayActivity() throws {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            throw DayError.disabled
        }
        publishOverview()
        let now = Date.now
        guard let content = dayContent(now: now) else { throw DayError.unavailable }
        let attributes = DayActivity(owner: overviewOwner, day: Calendar.current.startOfDay(for: now))
        _ = try Session.request(attributes: attributes, content: content, pushType: nil)
    }

    func refreshDayActivity() async {
        for activity in Session.activities {
            let now = Date.now
            guard activity.attributes.owner == overviewOwner,
                  Calendar.current.isDate(activity.attributes.day, inSameDayAs: now) else {
                await activity.end(nil, dismissalPolicy: .immediate)
                continue
            }
            if let content = dayContent(now: now), activity.content.state != content.state {
                await activity.update(content)
            }
        }
    }
}

private enum DayError: LocalizedError {
    case disabled, unavailable
    var errorDescription: String? {
        switch self {
        case .disabled: "Allow Live Activities for Daybook in Settings, then try again."
        case .unavailable: "Today’s schedule isn’t ready yet. Try again after syncing."
        }
    }
}

struct DayActivityControl: View {
    @ObservedObject var store: PlannerStore
    @Environment(\.scenePhase) private var phase
    @State private var running = false
    @State private var busy = false
    @State private var failure: String?

    var body: some View {
        Button {
            busy = true
            Task {
                defer { busy = false }
                if running {
                    for activity in Session.activities {
                        await activity.end(nil, dismissalPolicy: .immediate)
                    }
                    running = false
                } else {
                    do {
                        if store.account != nil { await store.refresh() }
                        try store.startDayActivity()
                        running = true
                    } catch { failure = error.localizedDescription }
                }
            }
        } label: {
            HStack {
                Image(systemName: running ? "stop.circle" : "sunrise.fill")
                Text(running ? "End Live Activity" : "Start My Day").fontWeight(.semibold)
                Spacer()
                Label("Lock Screen", systemImage: "lock").font(.caption)
            }
            .font(.subheadline)
            .padding(.horizontal, 16).frame(minHeight: 46)
            .foregroundStyle(PlannerStyle.accent)
            .background(PlannerStyle.selection, in: RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
        .disabled(busy)
        .task(id: phase) {
            guard phase == .active else { return }
            while !Task.isCancelled {
                running = Session.activities.contains { $0.activityState == .active || $0.activityState == .stale }
                await store.refreshDayActivity()
                do { try await Task.sleep(for: .seconds(15)) } catch { return }
            }
        }
        .alert("Couldn’t start Live Activity", isPresented: Binding(
            get: { failure != nil }, set: { if !$0 { failure = nil } }
        )) { Button("OK") {} } message: { Text(failure ?? "") }
    }
}
