import SwiftUI

struct TodayPriorities: View {
    let priorities: [Int: DayPriority]
    let update: (Int, DayPriority?) -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var editingRank = 1
    @State private var draft = ""
    @State private var showingEditor = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionTitle(title: "Priorities")

            goal(1)
                .padding(14)
                .foregroundStyle(.white)
                .background {
                    RoundedRectangle(cornerRadius: 19)
                        .fill(.linearGradient(
                            colors: [Color(red: 0.32, green: 0.25, blue: 0.67),
                                     Color(red: 0.23, green: 0.17, blue: 0.54)],
                            startPoint: .topLeading, endPoint: .bottomTrailing
                        ))
                }

            let layout = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(spacing: 8))
                : AnyLayout(HStackLayout(alignment: .top, spacing: 8))
            layout {
                ForEach(2...3, id: \.self) { rank in
                    goal(rank)
                        .padding(8)
                        .background(PlannerStyle.selection, in: RoundedRectangle(cornerRadius: 14))
                }
            }
        }
        .alert("Goal \(editingRank)", isPresented: $showingEditor) {
            TextField("Priority", text: $draft)
            Button("Save") {
                let title = draft.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !title.isEmpty else { return }
                let existing = priorities[editingRank]
                update(editingRank, DayPriority(title: title,
                    isComplete: existing?.title == title && existing?.isComplete == true))
            }
            .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            if priorities[editingRank] != nil {
                Button("Clear goal", role: .destructive) { update(editingRank, nil) }
            }
            Button("Cancel", role: .cancel) {}
        }
    }

    private func goal(_ rank: Int) -> some View {
        let isPrimary = rank == 1
        let priority = priorities[rank]
        let isComplete = priority?.isComplete == true
        let badgeFill = isPrimary ? Color.white.opacity(0.18) : PlannerStyle.surface
        let iconInk = isPrimary ? Color.white : PlannerStyle.accent

        return HStack(spacing: 4) {
            Button {
                edit(rank)
            } label: {
                HStack(spacing: 7) {
                    Text(rank, format: .number)
                        .font(.caption.weight(.semibold).monospacedDigit())
                        .frame(width: 24, height: 24)
                        .background(badgeFill, in: Circle())
                        .accessibilityHidden(true)

                    Text(priority?.title ?? (isPrimary ? "Set main goal" : "Add"))
                        .font(isPrimary ? .title3.weight(.semibold) : .subheadline.weight(.semibold))
                        .strikethrough(isComplete)
                        .fixedSize(horizontal: false, vertical: true)
                        .multilineTextAlignment(.leading)

                    Spacer(minLength: 0)
                    if priority == nil || isPrimary {
                        Image(systemName: priority == nil ? "plus" : "pencil")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(isPrimary ? Color(red: 0.23, green: 0.17, blue: 0.54) : iconInk)
                            .frame(width: isPrimary ? 36 : 20, height: isPrimary ? 36 : 20)
                            .background(isPrimary ? Color.white : Color.clear, in: Circle())
                            .accessibilityHidden(true)
                    }
                }
                .frame(minHeight: isPrimary ? 52 : 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(priority.map { "Edit goal \(rank), \($0.title)" } ?? "Add goal \(rank)")

            if let priority {
                Button {
                    var changed = priority
                    changed.isComplete.toggle()
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.18)) {
                        update(rank, changed)
                    }
                } label: {
                    Image(systemName: isComplete ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(iconInk)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(isComplete ? "Reopen goal \(rank)" : "Complete goal \(rank)")
            }
        }
        .fontDesign(.default)
    }

    private func edit(_ rank: Int) {
        editingRank = rank
        draft = priorities[rank]?.title ?? ""
        showingEditor = true
    }
}
