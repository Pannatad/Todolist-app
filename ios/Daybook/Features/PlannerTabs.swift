import SwiftUI

struct WeekNavigation: View {
    @Binding var date: Date
    @State private var picking = false
    @Environment(\.accessibilityReduceMotion) private var reduced
    var body: some View {
        HStack(spacing: 0) {
            Button { picking = true } label: {
                HStack(spacing: 6) {
                    Text(date.plannerWeek[0], format: .dateTime.month(.abbreviated).day())
                    Text("–")
                    Text(date.plannerWeek[6], format: .dateTime.month(.abbreviated).day())
                    Image(systemName: "chevron.down").font(.caption2.bold())
                }
                .font(.headline)
                .foregroundStyle(.primary)
                .frame(minHeight: 44)
            }
            Spacer()
            Button("Today") { date = .now }.font(.subheadline.weight(.medium))
            ForEach([-1, 1], id: \.self) { direction in
                Button {
                    withAnimation(reduced ? nil : .snappy) { date = date.shifted(days: direction * 7) }
                } label: {
                    Image(systemName: direction == 1 ? "chevron.right" : "chevron.left")
                        .frame(width: 40, height: 44)
                }
                .accessibilityLabel(direction == 1 ? "Next week" : "Previous week")
            }
        }
        .sheet(isPresented: $picking) {
            NavigationStack {
                DatePicker("Date", selection: $date, displayedComponents: .date)
                    .datePickerStyle(.graphical).padding()
                    .toolbar { Button("Done") { picking = false } }
            }
            .presentationDetents([.medium, .large])
        }
    }
}

struct CategoryFilter: View {
    let entries: [PlannerEntry]
    @Binding var category: String
    var body: some View {
        Picker("Category", selection: $category) {
            Text("All categories").tag("")
            ForEach(Set(entries.compactMap(\.category)).sorted(), id: \.self) { value in
                if !value.isEmpty { Text(value).tag(value) }
            }
        }
    }
}

struct TasksView: View {
    @ObservedObject var store: PlannerStore
    let account: AccountButton
    let edit: (PlannerEntry) -> Void
    let add: (PlannerEntry) -> Void
    @State private var week = false
    @State private var date = Date.now
    @State private var query = ""
    @State private var category = ""
    @State private var showDone = false
    @State private var focus: PlannerEntry?
    @State private var assistant: PlannerEntry?
    @State private var deleting: PlannerEntry?
    @AppStorage("tasks.relative") private var relative = false
    @AppStorage("tasks.order") private var order = "Due date"
    @Environment(\.accessibilityReduceMotion) private var reduced


    private var header: some View {
        HStack(spacing: 6) {
            Text("Tasks").font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 2)
            account
            Menu {
                CategoryFilter(entries: store.tasks, category: $category)
                if !week {
                    Picker("Sort", selection: $order) {
                        ForEach(["Due date", "Estimate", "Newest"], id: \.self) { Text($0) }
                    }
                }
                Toggle("Time left", isOn: $relative)
            } label: { Label("Filter and sort", systemImage: "line.3.horizontal.decrease.circle") }
            PlannerAddButton(title: "New task") { newTask(.now) }
        }
        .buttonStyle(PlannerIconStyle())
        .padding(.top, 8)
    }
    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                header.padding(.horizontal, 20)
                TimelineView(.everyMinute) { context in
                    let matched = store.tasks.filter { task in
                        (category.isEmpty || task.category == category) &&
                        (query.isEmpty || [task.title, task.detail, task.category ?? ""].contains { $0.localizedStandardContains(query) })
                    }
                    let open = matched.filter { !$0.isComplete }
                    let completed = matched.filter(\.isComplete)
                    List {
                        Section {
                            Picker("View", selection: $week) {
                                Text("All tasks").tag(false)
                                Text("Week").tag(true)
                            }
                            .pickerStyle(.segmented)
                            if week { WeekNavigation(date: $date) }
                            if !category.isEmpty {
                                Button { category = "" } label: { Label(category, systemImage: "xmark.circle.fill") }
                            }
                            HStack {
                                Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                                TextField("Search tasks", text: $query)
                                if !query.isEmpty {
                                    Button("Clear", systemImage: "xmark.circle.fill") { query = "" }.labelStyle(.iconOnly)
                                }
                            }
                            .padding(.horizontal, 14).frame(minHeight: 44)
                            .background(PlannerStyle.rule.opacity(0.5), in: Capsule())
                            QuickTask(store: store, category: category)
                        }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                        .listRowSeparator(.hidden)
                        if week {
                            let thisWeek = date.plannerWeek.contains { Calendar.current.isDateInToday($0) }
                            let today = Calendar.current.startOfDay(for: context.date)
                            if thisWeek {
                                group("Overdue", open.filter { $0.hasDueDate && $0.start < today })
                            }
                            ForEach(date.plannerWeek, id: \.self) { day in
                                if !thisWeek || day >= today {
                                    group(day.formatted(.dateTime.weekday(.wide).day()),
                                          open.filter { $0.hasDueDate && Calendar.current.isDate($0.start, inSameDayAs: day) },
                                          day: day)
                                }
                            }
                            group("No date", open.filter { !$0.hasDueDate })
                        } else if order == "Due date" {
                            let tomorrow = Calendar.current.startOfDay(for: context.date).shifted(days: 1)
                            group("Overdue", open.filter { $0.hasDueDate && $0.start < context.date })
                            group("Today", open.filter { $0.hasDueDate && $0.start >= context.date && $0.start < tomorrow })
                            group("Upcoming", open.filter { $0.hasDueDate && $0.start >= tomorrow })
                            group("No date", open.filter { !$0.hasDueDate })
                        } else {
                            group("Open", open.sorted { left, right in
                                if order == "Newest" { return (left.created ?? .distantPast) > (right.created ?? .distantPast) }
                                return (left.minutes == 0 ? Int.max : left.minutes) < (right.minutes == 0 ? Int.max : right.minutes)
                            })
                        }
                        if !week && open.isEmpty {
                            ContentUnavailableView(query.isEmpty ? "No open tasks" : "No matches", systemImage: "checkmark.circle")
                                .listRowBackground(Color.clear)
                        }
                        if !completed.isEmpty {
                            Section {
                                DisclosureGroup("Completed (\(completed.count))", isExpanded: $showDone) {
                                    ForEach(completed) { task in row(task) }
                                }
                            }
                        }
                    }
                    .listSectionSpacing(12)
                    .contentMargins(.top, 8, for: .scrollContent)
                    .scrollDismissesKeyboard(.interactively)
                    .scrollContentBackground(.hidden)
                    .background(PlannerStyle.canvas)
                    .animation(reduced ? nil : .snappy(duration: 0.26), value: open.map(\.id))
                    .animation(reduced ? nil : .easeInOut(duration: 0.2), value: week)
                    .refreshable { await store.refresh() }
                }
                .toolbar(.hidden, for: .navigationBar)
            }.background(PlannerStyle.canvas.ignoresSafeArea())

        }
        .sheet(item: $focus) { FocusView(store: store, task: $0) }
        .sheet(item: $assistant) { PlannerAssistant(store: store, date: .now, task: $0) }
        .confirmationDialog("Delete task?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
                            titleVisibility: .visible, presenting: deleting) { task in
            Button("Delete", role: .destructive) {
                let owner = store.account?.id
                Task { _ = await store.delete(task, accountID: owner) }
            }
        }
    }

    private func newTask(_ day: Date) {
        var draft = PlannerEntry.draft(.task, date: day)
        draft.category = category.isEmpty ? nil : category
        add(draft)
    }

    @ViewBuilder private func group(_ title: String, _ items: [PlannerEntry], day: Date? = nil) -> some View {
        if !items.isEmpty || day != nil {
            Section {
                ForEach(items) { row($0) }
            } header: {
                HStack {
                    Text(title).font(.headline).foregroundStyle(title == "Overdue" ? Color.red : Color.primary)
                    if !items.isEmpty { Text(items.count, format: .number).font(.caption.monospacedDigit()) }
                    Spacer()
                    if let day {
                        Button("Add task", systemImage: "plus") { newTask(day) }
                            .labelStyle(.iconOnly).frame(width: 44, height: 38)
                    }
                }.textCase(nil)
            }
        }
    }

    private func row(_ task: PlannerEntry) -> some View {
        HStack(spacing: 10) {
            TaskLine(task: task, relative: relative, store: store, edit: edit)
            Menu {
                Button("Edit", systemImage: "pencil") { edit(task) }
                if !task.isComplete {
                    Button("Focus", systemImage: "timer") { focus = task }
                    Button("Ask assistant", systemImage: "sparkles") { assistant = task }
                }
                Button("Delete", systemImage: "trash", role: .destructive) { deleting = task }
            } label: { Image(systemName: "ellipsis").frame(width: 32, height: 44) }
            .accessibilityLabel("Actions for \(task.title)")
        }
        .swipeActions {
            Button("Delete", systemImage: "trash", role: .destructive) { deleting = task }
            Button("Edit", systemImage: "pencil") { edit(task) }.tint(PlannerStyle.accent)
        }
    }
}

struct TaskLine: View {
    let task: PlannerEntry
    let relative: Bool
    @ObservedObject var store: PlannerStore
    let edit: (PlannerEntry) -> Void

    var body: some View {
        Button { store.toggle(task.id) } label: {
            Image(systemName: task.isComplete ? "checkmark.circle.fill" : "circle")
                .font(.title2).foregroundStyle(task.isComplete ? PlannerStyle.accent : .secondary)
                .contentTransition(.symbolEffect(.replace))
                .frame(width: 34, height: 44)
        }
        .buttonStyle(.plain).disabled(store.isWorking)
        .accessibilityLabel(task.isComplete ? "Restore \(task.title)" : "Complete \(task.title)")
        Button { edit(task) } label: {
            VStack(alignment: .leading, spacing: 5) {
                Text(task.title).strikethrough(task.isComplete).font(.body.weight(.medium)).lineLimit(3)
                HStack(spacing: 8) {
                    if task.hasDueDate {
                        Group {
                            if relative { Text(task.start.formatted(.relative(presentation: .numeric, unitsStyle: .abbreviated))) }
                            else { Text(task.start, format: .dateTime.month(.abbreviated).day().hour().minute()) }
                        }.foregroundStyle(task.start < .now && !task.isComplete ? Color.red : .secondary)
                    }
                    if let category = task.category { Text(category).foregroundStyle(PlannerStyle.accent) }
                }.font(.caption).lineLimit(1)
                if !task.steps.isEmpty || task.minutes > 0 {
                    HStack {
                        if !task.steps.isEmpty {
                            let count = task.steps.filter(\.completed).count
                            ProgressView(value: Double(count), total: Double(task.steps.count)).frame(width: 54)
                            Text("\(count)/\(task.steps.count)")
                        }
                        if task.minutes > 0 { Text("\(task.minutes) min") }
                    }.font(.caption).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }
}
