import SwiftUI

struct TodayPriorities: View {
    let priorities: [Int: DayPriority]
    let day: Date
    let candidates: [PlannerEntry]
    let update: (Int, DayPriority?) -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var editor: PriorityDraft?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionTitle(title: "Top 3 priorities")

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
            if let rank = (1...3).first(where: { priorities[$0] == nil }) {
                PrioritySuggestions(day: day, entries: candidates, priorities: priorities) { title in
                    update(rank, DayPriority(title: title))
                }
            }
        }
        .sheet(item: $editor) { draft in
            PriorityEditor(draft: draft, day: day) { update(draft.rank, $0) }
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
        editor = PriorityDraft(rank: rank, current: priorities[rank])
    }
}

struct PriorityDraft: Identifiable {
    let id = UUID()
    let rank: Int
    let current: DayPriority?
    var suggested: String?
}

struct PriorityEditor: View {
    let draft: PriorityDraft
    let day: Date
    let update: (DayPriority?) -> Void
    @State private var text: String
    @FocusState private var focused: Bool
    @Environment(\.dismiss) private var dismiss

    init(draft: PriorityDraft, day: Date, update: @escaping (DayPriority?) -> Void) {
        self.draft = draft
        self.day = day
        self.update = update
        _text = State(initialValue: draft.suggested ?? draft.current?.title ?? "")
    }

    var body: some View {
        let title = text.trimmingCharacters(in: .whitespacesAndNewlines)
        NavigationStack {
            Form {
                Section(day.formatted(.dateTime.weekday(.wide).month().day())) {
                    TextField("What matters most?", text: $text, axis: .vertical)
                        .lineLimit(2...5).focused($focused).accessibilityLabel("Priority")
                    if let current = draft.current {
                        if draft.suggested != nil && draft.suggested != current.title {
                            Text("Replacing " + current.title).font(.caption).foregroundStyle(.secondary)
                        }
                        Button("Clear priority", role: .destructive) { update(nil); dismiss() }
                    }
                }
            }
            .navigationTitle("Priority \(draft.rank)").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let done = draft.current?.title == title && draft.current?.isComplete == true
                        update(DayPriority(title: title, isComplete: done))
                        dismiss()
                    }.disabled(title.isEmpty)
                }
            }
            .onAppear { focused = true }
        }
        .presentationDetents([.medium, .large])
        .tint(PlannerStyle.accent)
    }
}
