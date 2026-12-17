import SwiftUI

struct ScheduleView: View {
    @Binding var date: Date
    @ObservedObject var store: PlannerStore
    let account: AccountButton
    let edit: (PlannerEntry) -> Void
    let add: (PlannerEntry) -> Void
    @State private var list = false
    @State private var filter = "Everything"
    @State private var category = ""
    @State private var tools: String?
    @State private var previous: PlannerEntry?
    @State private var confirmUndo = false
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.calendar) private var calendar


    private var header: some View {
        HStack(spacing: 6) {
            Text("Schedule").font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 2)
            account
            if let previous {
                Button("Undo move", systemImage: "arrow.uturn.backward") {
                    let latest = store.editableEntry(previous)
                    var restored = latest
                    restored.start = previous.start
                    restored.end = previous.end
                    move(restored, original: latest, undo: true)
                }.disabled(store.isWorking)
            }
            Menu {
                if list {
                    Picker("Show", selection: $filter) {
                        ForEach(["Everything","Tasks","Events","Learning"], id: \.self) { Text($0) }
                    }
                    CategoryFilter(entries: store.entries, category: $category)
                }
                if store.lastApplication != nil {
                    Button("Undo day plan", systemImage: "arrow.uturn.backward") { confirmUndo = true }
                }
                Button("Craft a day", systemImage: "calendar.badge.plus") { tools = "Craft a day" }
                Button("Templates", systemImage: "square.stack") { tools = "Templates" }
                Button("Flexible block", systemImage: "rectangle.dashed") {
                    var draft = PlannerEntry.draft(.event, date: date)
                    draft.shell = true
                    draft.end = draft.start.addingTimeInterval(10800)
                    add(draft)
                }
                Button("Assistant & photo import", systemImage: "sparkles") { tools = "Assistant" }
            } label: { Label("Schedule tools", systemImage: "ellipsis.circle") }
            PlannerAddButton(title: "New event") { add(.draft(.event, date: date)) }
        }
        .buttonStyle(PlannerIconStyle())
        .padding(.top, 8)
    }
    var body: some View {
        NavigationStack {
            VStack(spacing: 6) {
                header
                Picker("View", selection: $list) {
                    Text("Calendar").tag(false)
                    Text("List").tag(true)
                }.pickerStyle(.segmented)
                WeekNavigation(date: $date)
                if list { agenda }
                else {
                    days
                    calendarView
                }
            }
            .padding(.horizontal, 18)
            .background(PlannerStyle.surface.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .animation(reduced ? nil : .snappy(duration: 0.25), value: list)

            .confirmationDialog("Remove the last day plan and its repeats?", isPresented: $confirmUndo, titleVisibility: .visible) {
                Button("Undo day plan", role: .destructive) { Task { await store.undoDay() } }
            }
            .sheet(isPresented: Binding(get: { tools != nil }, set: { if !$0 { tools = nil } })) {
                if tools == "Assistant" { PlannerAssistant(store: store, date: date, task: nil) }
                else { DayBuilder(store: store, date: date, crafting: tools == "Craft a day") }
            }
        }
    }

    private var days: some View {
        HStack(spacing: 4) {
            ForEach(date.plannerWeek, id: \.self) { day in
                let chosen = calendar.isDate(day, inSameDayAs: date)
                Button {
                    withAnimation(reduced ? nil : .snappy) { date = day }
                } label: {
                    VStack(spacing: 6) {
                        Text(day, format: .dateTime.weekday(.narrow)).font(.caption)
                        Text(day, format: .dateTime.day()).font(.headline)
                        Circle().frame(width: 4, height: 4).opacity(store.events(on: day).isEmpty ? 0 : 1)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                    .foregroundStyle(chosen ? PlannerStyle.surface : calendar.isDateInToday(day) ? PlannerStyle.accent : .primary)
                    .background(chosen ? PlannerStyle.accent : Color.clear, in: Capsule())
                }.buttonStyle(.plain)
                .accessibilityLabel(day.formatted(.dateTime.weekday(.wide).day().month()))
                .accessibilityAddTraits(chosen ? .isSelected : [])
            }
        }
    }

    private var calendarView: some View {
        let day = calendar.startOfDay(for: date)
        let events = store.events(on: day)
        let due = dueTasks(day)
        return ScrollViewReader { proxy in
            ScrollView {
                if !due.isEmpty {
                    DisclosureGroup("Tasks due · \(due.count)") {
                        ForEach(due) { task in
                            HStack { TaskLine(task: task, relative: false, store: store, edit: edit) }
                        }
                    }.font(.subheadline).padding(12).background(PlannerStyle.selection, in: RoundedRectangle(cornerRadius: 16))
                }
                if let layout = TimelineLayout(events: events, day: day, calendar: calendar, fullDay: true) {
                    TimelineView(.everyMinute) { tick in
                        DayTimelineGrid(layout: layout, now: calendar.isDateInToday(day) ? tick.date : nil,
                                        edit: edit, create: create, moveEvent: drop, nest: nest)
                    }
                    .padding(.top, 10)
                    .onAppear { scroll(proxy, layout) }
                    .onChange(of: day) { scroll(proxy, layout) }
                }
            }
            .scrollIndicators(.hidden)
            .refreshable { await store.refresh() }
            .simultaneousGesture(DragGesture(minimumDistance: 40).onEnded { gesture in
                let delta = gesture.translation
                if abs(delta.width) > max(70, abs(delta.height) * 2) {
                    date = day.shifted(days: delta.width < 0 ? 1 : -1)
                }
            })
        }
    }

    private func scroll(_ proxy: ScrollViewProxy, _ layout: TimelineLayout) {
        let target = calendar.isDateInToday(date) ? Date.now : layout.blocks.first?.start ?? date.at("09:00") ?? date
        let hour = layout.hours.last { $0 <= target.addingTimeInterval(-3600) } ?? layout.start
        proxy.scrollTo(hour, anchor: UnitPoint(x: 0, y: 0.045))
    }

    private func create(_ start: Date) {
        add(PlannerEntry(kind: .event, start: start, end: start.addingTimeInterval(3600)))
    }

    private func nest(_ shell: PlannerEntry) {
        add(PlannerEntry(kind: .event, start: shell.start, end: min(shell.end, shell.start.addingTimeInterval(1800)),
                         parent: store.identifier(for: shell)))
    }

    private func drop(_ id: String, _ start: Date) -> Bool {
        guard !store.isWorking, let original = store.entries.first(where: { $0.id.uuidString == id && $0.kind == .event }),
              original.recurrence == nil, original.parent == nil, original.shell != true else { return false }
        var updated = original
        updated.start = start
        updated.end = start.addingTimeInterval(original.end.timeIntervalSince(original.start))
        move(updated, original: original, undo: false)
        return true
    }

    private func move(_ updated: PlannerEntry, original: PlannerEntry, undo: Bool) {
        let owner = store.account?.id
        Task {
            if await store.save(updated, original: original, accountID: owner) {
                previous = undo ? nil : original
            }
        }
    }

    private func dueTasks(_ day: Date) -> [PlannerEntry] {
        store.tasks.filter { !$0.isComplete && $0.hasDueDate && calendar.isDate($0.start, inSameDayAs: day) }
    }

    private func agendaItems(_ day: Date) -> [PlannerEntry] {
        var items: [PlannerEntry] = []
        if filter == "Everything" || filter == "Tasks" { items += dueTasks(day) }
        if filter == "Everything" || filter == "Events" { items += store.events(on: day) }
        if filter == "Everything" || filter == "Learning" { items += store.learning.flatMap { $0.events(day) } }
        return items.filter { category.isEmpty || $0.category == category }.sorted { $0.start < $1.start }
    }

    private var agenda: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                if filter != "Everything" || !category.isEmpty {
                    Button([filter, category].filter { !$0.isEmpty }.joined(separator: " · "), systemImage: "xmark.circle.fill") {
                        filter = "Everything"
                        category = ""
                    }
                }
                ForEach(date.plannerWeek, id: \.self) { day in
                    let items = agendaItems(day)
                    HStack {
                        Text(day, format: .dateTime.weekday(.wide).month(.abbreviated).day())
                            .font(.headline).foregroundStyle(calendar.isDateInToday(day) ? PlannerStyle.accent : .primary)
                        Spacer()
                        Button("Add event", systemImage: "plus") { add(.draft(.event, date: day)) }
                            .labelStyle(.iconOnly).frame(width: 44, height: 44)
                    }
                    ForEach(items) { item in
                        if item.kind == .task {
                            HStack { TaskLine(task: item, relative: false, store: store, edit: edit) }
                        } else {
                            Button { edit(item) } label: {
                                HStack {
                                    RoundedRectangle(cornerRadius: 2).fill(PlannerStyle.ink(for: item.energy)).frame(width: 3)
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(item.title).font(.headline)
                                        Text(item.timeRange).font(.caption.monospacedDigit())
                                    }
                                    Spacer()
                                    if item.isLearning == true { Image(systemName: "book") }
                                    else if item.recurrence != nil { Image(systemName: "repeat") }
                                    if item.priority == 3 { Image(systemName: "flag.fill") }
                                }
                                .foregroundStyle(PlannerStyle.ink(for: item.energy)).padding(12)
                                .background(PlannerStyle.fill(for: item.energy), in: RoundedRectangle(cornerRadius: 16))
                            }.buttonStyle(.plain).disabled(item.isLearning == true)
                        }
                    }
                    Divider()
                }
            }
        }.refreshable { await store.refresh() }
    }
}
