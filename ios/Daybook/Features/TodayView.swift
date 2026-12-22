import SwiftUI

struct TodayView: View {
    private enum Section: Hashable {
        case plan, schedule
    }

    @Binding var date: Date
    @ObservedObject var store: PlannerStore
    let account: AccountButton
    let edit: (PlannerEntry) -> Void
    let add: (EntryKind) -> Void
    let openSchedule: () -> Void

    @Environment(\.calendar) private var calendar
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .largeTitle) private var daySize = 72
    @ScaledMetric(relativeTo: .title) private var clockSize = 36
    @State private var section: Section = .plan
    @State private var showingAssistant = false
    @State private var showingCalendar = false

    var body: some View {
        NavigationStack {
            TimelineView(.everyMinute) { context in
                let now = context.date
                let isToday = calendar.isDate(date, inSameDayAs: now)
                let day = calendar.startOfDay(for: date)
                TabView(selection: $section) {
                    todayPage(now: now, isToday: isToday) {
                        TodayTimeline(events: store.events(on: day, calendar: calendar),
                                      day: day, now: now, isToday: isToday,
                                      openSchedule: openSchedule, edit: edit) { add(.event) }
                            .id(day)
                    }
                    .tag(Section.schedule)

                    todayPage(now: now, isToday: isToday) {
                        plan(for: day, isToday: isToday)
                            .id(day)
                    }
                    .tag(Section.plan)
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .background(Color(uiColor: .systemBackground).ignoresSafeArea())
                .sheet(isPresented: $showingAssistant) {
                    TodayAssistant(store: store, day: date)
                }
                .sheet(isPresented: $showingCalendar) {
                    calendarSheet(now: now)
                }
            }
            .toolbar(.hidden, for: .navigationBar)
        }
        .tint(.primary)
    }

    private func todayPage<Content: View>(now: Date, isToday: Bool, @ViewBuilder content: () -> Content) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                dayHeader(now: now, isToday: isToday)
                content()
            }
            .frame(maxWidth: 590)
            .padding(.horizontal, 24)
            .padding(.top, 8)
            .padding(.bottom, 24)
            .frame(maxWidth: .infinity)
        }
    }

    private func plan(for day: Date, isToday: Bool) -> some View {
        let tasks = isToday && store.account != nil ? store.attentionTasks(on: day) : store.tasks.filter { task in
            guard task.hasDueDate else { return false }
            return calendar.isDate(task.start, inSameDayAs: day) || (isToday && !task.isComplete && task.start < day)
        }

        return VStack(alignment: .leading, spacing: 24) {
            TodayPriorities(priorities: store.priorities(on: day), day: day,
                            candidates: store.tasks.filter { $0.hasDueDate && calendar.isDate($0.start, inSameDayAs: day) }
                                + store.events(on: day, calendar: calendar)) { rank, priority in
                store.setPriority(priority, at: rank, on: day)
            }
            TodayChecklist(tasks: tasks, day: day, edit: edit, toggle: store.toggle) {
                add(.task)
            }
        }
    }

    private func dayHeader(now: Date, isToday: Bool) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 3) {
                Button {
                    showingCalendar = true
                } label: {
                    Label(isToday ? "Today" : "Jump to date", systemImage: "calendar")
                        .font(.subheadline.weight(.semibold))
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Choose date")

                Spacer()

                Button { showingAssistant = true } label: {
                    Image(systemName: "bubble.left.fill")
                        .font(.system(size: 26))
                        .foregroundStyle(.white)
                        .overlay {
                            HStack(spacing: 5) {
                                Capsule().frame(width: 4, height: 8)
                                Capsule().frame(width: 4, height: 8)
                            }
                            .foregroundStyle(PlannerStyle.accent)
                            .offset(y: -2)
                        }
                        .frame(width: 48, height: 48)
                        .background(PlannerStyle.accent, in: Circle())
                }
                .accessibilityLabel("AI assistant")
                account
                moveDayButton(offset: -1, symbol: "chevron.backward", label: "Previous day")
                moveDayButton(offset: 1, symbol: "chevron.forward", label: "Next day")

                Menu {
                    Button("New task", systemImage: "checklist") { add(.task) }
                    Button("New event", systemImage: "calendar.badge.plus") { add(.event) }
                } label: {
                    Image(systemName: "plus")
                        .font(.body.weight(.semibold))
                        .frame(width: 44, height: 44)
                        .foregroundStyle(Color(uiColor: .systemBackground))
                        .background(Color.primary, in: Circle())
                }
                .accessibilityLabel("Add")
            }

            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 12) {
                    dayNumber
                    dateLabels.fixedSize(horizontal: true, vertical: false)
                    Spacer(minLength: 0)
                    clock(now)
                }
                VStack(alignment: .leading, spacing: 6) {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 12) { dayNumber; dateLabels.fixedSize() }
                        VStack(alignment: .leading, spacing: 6) { dayNumber; dateLabels }
                    }
                    clock(now)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(date.formatted(.dateTime.weekday(.wide).day().month(.wide).year()))
            .accessibilityValue(Text("Current time \(now.formatted(.dateTime.hour().minute()))"))
            .accessibilityAddTraits(.isHeader)
            .accessibilityAction(named: Text(section == .plan ? "Show schedule" : "Show plan")) {
                withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.18)) {
                    section = section == .plan ? .schedule : .plan
                }
            }

            if !isToday {
                Button("Back to today") { select(now) }
                    .font(.subheadline.weight(.semibold))
                    .frame(minHeight: 44)
                    .buttonStyle(.plain)
            }
            TodayBanner(day: date, now: now, store: store)
                .id(calendar.startOfDay(for: date))
            if isToday { DayActivityControl(store: store) }
        }
    }

    private var dayNumber: some View {
        Text(date, format: .dateTime.day())
            .font(.system(size: daySize, weight: .regular, design: .serif).monospacedDigit())
            .tracking(-daySize * 0.025)
            .contentTransition(.numericText())
            .fixedSize()
    }

    private var dateLabels: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(date, format: .dateTime.weekday(.wide))
                .font(.title2.weight(.semibold))
            Text(date, format: .dateTime.month(.wide).year())
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }

    private func clock(_ now: Date) -> some View {
        Text(now, format: .dateTime.hour().minute())
            .font(.system(size: clockSize, weight: .regular, design: .serif).monospacedDigit())
            .tracking(-clockSize * 0.025)
            .fixedSize()
    }

    private func moveDayButton(offset: Int, symbol: String, label: String) -> some View {
        Button {
            if let day = calendar.date(byAdding: .day, value: offset, to: date) {
                select(day)
            }
        } label: {
            Image(systemName: symbol)
                .font(.subheadline.weight(.semibold))
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    private func calendarSheet(now: Date) -> some View {
        NavigationStack {
            ScrollView {
                DatePicker("Date", selection: Binding(get: { date }, set: select),
                           displayedComponents: .date)
                    .datePickerStyle(.graphical)
                    .padding()
            }
            .navigationTitle("Jump to date")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Today") {
                        select(now)
                        showingCalendar = false
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { showingCalendar = false }
                        .fontWeight(.semibold)
                }
            }
        }
    }

    private func select(_ day: Date) {
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) {
            date = day
        }
    }
}
