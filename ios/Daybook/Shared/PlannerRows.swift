import SwiftUI

struct TaskRow: View {
    let task: PlannerEntry
    var showDate = true
    var showDetail = true
    let toggle: () -> Void
    let edit: () -> Void

    var body: some View {
        HStack(spacing: 4) {
            Button(action: toggle) {
                Image(systemName: task.isComplete ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(task.isComplete ? PlannerStyle.accent : Color.secondary)
                    .frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(task.isComplete ? "Mark \(task.title) incomplete" : "Complete \(task.title)")

            Button(action: edit) {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(task.title)
                            .font(.body.weight(.medium))
                            .strikethrough(task.isComplete)
                            .foregroundStyle(task.isComplete ? .secondary : .primary)
                        if showDate && task.hasDueDate {
                            Text(task.start, format: .dateTime.month(.abbreviated).day())
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        } else if showDetail && !task.detail.isEmpty {
                            Text(task.detail)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .accessibilityHidden(true)
                }
                .frame(minHeight: 44)
                .padding(.vertical, 7)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .combine)
            .accessibilityHint("Opens task editor")
        }
        .padding(.leading, 4)
        .padding(.trailing, 14)
    }
}

struct AgendaRows: View {
    let events: [PlannerEntry]
    let date: Date
    let now: Date
    let edit: (PlannerEntry) -> Void

    @Environment(\.calendar) private var calendar
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        if events.isEmpty {
            Text("No events scheduled.")
                .foregroundStyle(.secondary)
                .padding(.vertical, 8)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(events) { entry in
                    row(entry)
                }
            }
        }
    }

    private func row(_ entry: PlannerEntry) -> some View {
        let inProgress = calendar.isDate(now, inSameDayAs: date) && entry.start <= now && now < entry.end
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 5))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))

        return Button {
            edit(entry)
        } label: {
            layout {
                Text(entry.start, format: .dateTime.hour().minute())
                    .font(.caption.weight(.medium).monospacedDigit())
                    .foregroundStyle(.secondary)
                    .frame(minWidth: 63, alignment: .leading)
                    .padding(.top, typeSize.isAccessibilitySize ? 0 : 13)
                VStack(alignment: .leading, spacing: 4) {
                    Text(entry.title)
                        .font(.subheadline.weight(.semibold))
                    Text(entry.timeRange)
                        .font(.caption.monospacedDigit())
                    Text(inProgress ? "In progress · \(entry.energy.title)" : "\(entry.energy.title)")
                        .font(.caption)
                    if !entry.detail.isEmpty {
                        Text(entry.detail).font(.caption)
                    }
                }
                .foregroundStyle(PlannerStyle.ink(for: entry.energy))
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .background(PlannerStyle.fill(for: entry.energy), in: RoundedRectangle(cornerRadius: 10))
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Opens event editor")
    }
}
