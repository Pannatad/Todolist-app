import SwiftUI

struct TodayChecklist: View {
    let tasks: [PlannerEntry]
    let day: Date
    let edit: (PlannerEntry) -> Void
    let toggle: (UUID) -> Void
    let add: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var feedbackCount = 0
    @State private var showCompleted = false

    var body: some View {
        let open = tasks.filter { !$0.isComplete }
        let completed = tasks.filter(\.isComplete)

        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 10) {
                SectionTitle(title: Calendar.current.isDateInToday(day) ? "Needs attention" : "To do")
                Spacer(minLength: 0)
                if !tasks.isEmpty {
                    ProgressView(value: Double(completed.count), total: Double(tasks.count))
                        .tint(PlannerStyle.accent)
                        .frame(maxWidth: 58)
                        .accessibilityLabel("Tasks completed")
                        .accessibilityValue(Text("\(completed.count) of \(tasks.count)"))
                }
                Button(action: add) {
                    Image(systemName: "plus")
                        .font(.subheadline.weight(.semibold))
                        .frame(width: 44, height: 44)
                        .background(PlannerStyle.selection, in: Circle())
                        .foregroundStyle(PlannerStyle.accent)
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Add task")
            }

            if open.isEmpty {
                Text(tasks.isEmpty ? "No tasks due" : "All tasks done")
                    .foregroundStyle(.secondary)
                    .padding(.vertical, 8)
            } else {
                rows(open)
            }

            if !completed.isEmpty {
                DisclosureGroup(isExpanded: $showCompleted) {
                    rows(completed)
                } label: {
                    Label("Completed (\(completed.count))", systemImage: "checkmark.circle")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.secondary)
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
            }
        }
        .sensoryFeedback(.success, trigger: feedbackCount)
    }

    private func rows(_ entries: [PlannerEntry]) -> some View {
        VStack(spacing: 0) {
            ForEach(entries) { task in
                Divider()
                TaskRow(task: task, showDate: !Calendar.current.isDate(task.start, inSameDayAs: day), showDetail: false, toggle: {
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.18)) {
                        toggle(task.id)
                    }
                    if !task.isComplete { feedbackCount += 1 }
                }, edit: { edit(task) })
            }
        }
    }
}
