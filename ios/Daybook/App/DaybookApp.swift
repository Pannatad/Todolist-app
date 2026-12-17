import SwiftUI

@main
struct DaybookApp: App {
    @StateObject private var store = PlannerStore.shared

    var body: some Scene {
        WindowGroup {
            PlannerRoot(store: store)
                .fontDesign(.serif)
                .tint(PlannerStyle.accent)
        }
    }
}

struct PlannerRoot: View {
    private enum Destination { case today, tasks, schedule }
    private struct Editor: Identifiable {
        let id = UUID()
        let entry: PlannerEntry
        let isNew: Bool
        let accountID: UUID?
    }

    @ObservedObject var store: PlannerStore
    @State private var tab: Destination = .today
    @State private var date = Date.now
    @State private var editor: Editor?
    @State private var showingAccount = false
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        TabView(selection: $tab) {
            TodayView(date: $date, store: store, account: accountButton, edit: edit, add: add) {
                tab = .schedule
            }
            .tabItem { Label("Today", systemImage: "sun.max") }
            .tag(Destination.today)

            TasksView(store: store, account: accountButton, edit: edit, add: create)
                .tabItem { Label("Tasks", systemImage: "checklist") }
                .tag(Destination.tasks)

            ScheduleView(date: $date, store: store, account: accountButton, edit: edit, add: create)
                .tabItem { Label("Schedule", systemImage: "calendar") }
                .tag(Destination.schedule)
        }
        .id(store.account?.id)
        .sheet(item: $editor) { editor in
            EntryEditor(entry: editor.entry, occurrence: editor.entry, isNew: editor.isNew, store: store) { updated in
                await store.save(updated, original: editor.isNew ? nil : store.editableEntry(editor.entry), accountID: editor.accountID)
            } delete: {
                await store.delete(editor.entry, accountID: editor.accountID)
            }
        }
        .sheet(isPresented: $showingAccount) { PlannerAccount(store: store) }
        .onChange(of: store.account?.id) { _, _ in editor = nil }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            store.publishOverview()
            while !Task.isCancelled {
                if editor == nil && !showingAccount { await store.refresh() }
                do { try await Task.sleep(for: .seconds(30)) }
                catch { return }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if store.loadFailed && store.account == nil {
                Text("Your saved planner could not be opened.").font(.footnote)
            }
        }
    }

    private var accountButton: AccountButton {
        AccountButton(title: accountLabel, icon: accountIcon, busy: store.isWorking) { showingAccount = true }
    }

    private var accountLabel: String {
        if store.syncError != nil { return "Sync issue" }
        return store.account == nil && store.cloudAvailable ? "Sign in" : "Account"
    }

    private var accountIcon: String {
        if store.syncError != nil { return "exclamationmark.icloud" }
        return store.account == nil ? "person.crop.circle" : "person.crop.circle.fill"
    }

    private func edit(_ entry: PlannerEntry) {
        guard !store.loadFailed || store.account != nil else { return }
        editor = Editor(entry: entry, isNew: false, accountID: store.account?.id)
    }

    private func add(_ kind: EntryKind) {
        guard !store.loadFailed || store.account != nil else { return }
        let targetDate = tab == .tasks ? Date.now : date
        create(.draft(kind, date: targetDate))
    }

    private func create(_ draft: PlannerEntry) {
        editor = Editor(entry: draft, isNew: true, accountID: store.account?.id)
    }
}

struct AccountButton: View {
    let title: String
    let icon: String
    let busy: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Group {
                if busy { ProgressView() }
                else { Image(systemName: icon).font(.title2) }
            }.frame(width: 40, height: 44)
        }
        .accessibilityLabel(title)
    }
}
