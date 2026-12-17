import SwiftUI

private enum Paper: String, Codable, CaseIterable {
    case iris, oat, sage, rose, sky, midnight

    var color: Color {
        switch self {
        case .iris: PlannerStyle.adaptive(light: 0xE6E0FA, dark: 0x352C52)
        case .oat: PlannerStyle.priorityFill
        case .sage: PlannerStyle.adaptive(light: 0xDAEAE0, dark: 0x233E35)
        case .rose: PlannerStyle.adaptive(light: 0xF8DEDC, dark: 0x482C35)
        case .sky: PlannerStyle.adaptive(light: 0xDBE9FA, dark: 0x213550)
        case .midnight: Color(red: 0.15, green: 0.14, blue: 0.25)
        }
    }
}

private enum Typeface: String, CaseIterable, Codable {
    case serif, modern, rounded, mono
    var design: Font.Design {
        switch self {
        case .serif: .serif
        case .modern: .default
        case .rounded: .rounded
        case .mono: .monospaced
        }
    }
}

private enum Motif: String, CaseIterable, Codable { case sunrise, orbit, stars, none }
private enum Widget: String, CaseIterable, Codable {
    case clock, tasks, events
    var icon: String {
        switch self {
        case .clock: "clock"
        case .tasks: "checkmark.circle"
        case .events: "calendar"
        }
    }
}

private struct BannerStyle: Codable, Equatable {
    var paper = Paper.iris
    var face = Typeface.serif
    var size = 30.0
    var bold = true
    var italic = false
    var motif = Motif.sunrise
    var widgets: Set<Widget> = []
}

struct TodayBanner: View {
    let day: Date
    let now: Date
    @ObservedObject var store: PlannerStore
    @Environment(\.calendar) private var calendar
    @AppStorage private var savedStyle: Data
    @AppStorage private var message: String
    @State private var editing = false

    init(day: Date, now: Date, store: PlannerStore) {
        self.day = day
        self.now = now
        self.store = store
        let key = "daybook.banner.v1." + (store.account?.id.uuidString ?? "guest")
        let dateKey = CloudDate.dayKey(day, timeZone: .current)
        _savedStyle = AppStorage(wrappedValue: Data(), key + ".style")
        _message = AppStorage(wrappedValue: "", key + "." + dateKey)
    }

    var body: some View {
        let pick = DayHighlight(day: day, now: now, events: store.events(on: day, calendar: calendar),
                                tasks: store.tasks, calendar: calendar)
        let style = (try? JSONDecoder().decode(BannerStyle.self, from: savedStyle)) ?? BannerStyle()
        Button { editing = true } label: {
            BannerCard(pick: pick, now: now, style: style, message: message)
        }
        .buttonStyle(.plain)
        .accessibilityHint("Customize this banner")
        .sheet(isPresented: $editing) {
            BannerEditor(day: day, now: now, pick: pick, style: style, message: message) { draft, text in
                if let data = try? JSONEncoder().encode(draft) { savedStyle = data }
                message = text
                editing = false
            }
        }
    }
}

private struct BannerCard: View {
    let pick: DayHighlight
    let now: Date
    let style: BannerStyle
    let message: String
    @ScaledMetric(relativeTo: .title) private var scale = 1.0
    @Environment(\.accessibilityReduceMotion) private var reduce
    private var ink: Color { style.paper == .midnight ? .white : .primary }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(message.isEmpty ? pick.label : "Daily note")
                    .textCase(.uppercase).tracking(1.3)
                Spacer()
                Image(systemName: "pencil").accessibilityHidden(true)
            }
            .font(.system(.caption, design: .default, weight: .semibold))
            .foregroundStyle(ink.opacity(0.75))

            Text(message.isEmpty ? pick.title : message)
                .font(.system(size: style.size * scale, weight: style.bold ? .bold : .regular, design: style.face.design))
                .italic(style.italic)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
                .contentTransition(.opacity)

            if message.isEmpty, let detail = pick.detail {
                Text(detail).font(.system(.subheadline, design: .rounded, weight: .medium))
            }
            if !style.widgets.isEmpty {
                ViewThatFits(in: .horizontal) {
                    HStack { widgets }.fixedSize()
                    VStack(alignment: .leading) { widgets }
                }
                .font(.system(.caption, design: .rounded, weight: .semibold))
            }
        }
        .foregroundStyle(ink)
        .padding(20)
        .frame(maxWidth: .infinity, minHeight: 144, alignment: .leading)
        .background(alignment: .bottomTrailing) {
            artwork.foregroundStyle(ink).opacity(0.12).allowsHitTesting(false).accessibilityHidden(true)
        }
        .background(style.paper.color)
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .animation(reduce ? nil : .easeInOut(duration: 0.22), value: style)
        .animation(reduce ? nil : .easeInOut(duration: 0.22), value: pick.title)
    }

    @ViewBuilder private var artwork: some View {
        switch style.motif {
        case .sunrise:
            ZStack {
                Circle().frame(width: 98, height: 98)
                ForEach(0..<36, id: \.self) { index in
                    Capsule().frame(width: 2, height: index.isMultiple(of: 2) ? 42 : 26)
                        .offset(y: -79).rotationEffect(.degrees(Double(index) * 10))
                }
            }.offset(x: 10, y: 36)
        case .orbit:
            ZStack {
                ForEach(0..<6, id: \.self) { index in
                    Ellipse().stroke(lineWidth: 1.6).frame(width: 160, height: 64)
                        .rotationEffect(.degrees(Double(index) * 16 - 80))
                }
            }.offset(x: 35, y: -10)
        case .stars:
            Image(systemName: "sparkles").font(.system(size: 96)).offset(x: 6, y: 10)
        case .none: EmptyView()
        }
    }

    private var widgets: some View {
        ForEach(Widget.allCases.filter(style.widgets.contains), id: \.self) { widget in
            Label {
                switch widget {
                case .clock: Text(now, format: .dateTime.hour().minute()).monospacedDigit()
                case .tasks: Text("\(pick.openTasks) left")
                case .events: Text(pick.eventCount == 1 ? "1 event" : "\(pick.eventCount) events")
                }
            } icon: { Image(systemName: widget.icon) }
            .padding(.horizontal, 9).padding(.vertical, 6)
            .background(ink.opacity(0.08), in: Capsule())
        }
    }
}

private struct BannerEditor: View {
    let day: Date
    let now: Date
    let pick: DayHighlight
    @State var style: BannerStyle
    @State var message: String
    let save: (BannerStyle, String) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize
    @FocusState private var typing: Bool

    private var trimmed: String { message.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    BannerCard(pick: pick, now: now, style: style, message: trimmed)
                        .onTapGesture { typing = false }
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(day, format: .dateTime.month(.wide).day())
                            Spacer()
                            Button("Use automatic") { message = ""; typing = false }.disabled(message.isEmpty)
                        }
                        TextField("Automatic · \(pick.title)", text: $message, axis: .vertical)
                            .focused($typing).lineLimit(1...4)
                            .font(.body).padding(14)
                            .background(PlannerStyle.surface, in: RoundedRectangle(cornerRadius: 16))
                    }
                    VStack(alignment: .leading, spacing: 14) {
                        Text("Style for all days").foregroundStyle(.secondary)
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 6)) {
                            ForEach(Paper.allCases, id: \.self) { paper in
                                Button { style.paper = paper } label: {
                                    Circle().fill(paper.color).frame(width: 36, height: 36)
                                        .overlay {
                                            if style.paper == paper {
                                                Image(systemName: "checkmark").foregroundStyle(paper == .midnight ? Color.white : .primary)
                                            }
                                        }
                                        .frame(maxWidth: .infinity, minHeight: 44)
                                        .contentShape(Rectangle())
                                }
                                .accessibilityLabel(paper.rawValue.capitalized)
                                .accessibilityAddTraits(style.paper == paper ? .isSelected : [])
                            }
                        }
                        HStack {
                            Picker("Font", selection: $style.face) {
                                ForEach(Typeface.allCases, id: \.self) { Text($0.rawValue.capitalized).tag($0) }
                            }.labelsHidden()
                            Spacer()
                            Toggle("Bold", systemImage: "bold", isOn: $style.bold).labelStyle(.iconOnly)
                            Toggle("Italic", systemImage: "italic", isOn: $style.italic).labelStyle(.iconOnly)
                        }.toggleStyle(.button).controlSize(.large)
                        HStack {
                            Image(systemName: "textformat.size")
                            Slider(value: $style.size, in: 18...44, step: 1).accessibilityLabel("Text size")
                            Text("\(Int(style.size))").monospacedDigit()
                        }
                        Divider()
                        HStack {
                            Text("Decoration")
                            Spacer()
                            Picker("Decoration", selection: $style.motif) {
                                ForEach(Motif.allCases, id: \.self) { Text($0.rawValue.capitalized).tag($0) }
                            }.labelsHidden()
                        }
                        Text("Widgets")
                        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout())
                        layout {
                            ForEach(Widget.allCases, id: \.self) { widget in
                                Toggle(isOn: Binding(get: { style.widgets.contains(widget) }, set: { enabled in
                                    if enabled { style.widgets.insert(widget) } else { style.widgets.remove(widget) }
                                })) {
                                    Text(widget.rawValue.capitalized).frame(maxWidth: .infinity)
                                }
                            }
                        }.toggleStyle(.button).controlSize(.large)
                        Button("Reset style") { style = BannerStyle() }
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                }
                .font(.system(.subheadline, design: .default, weight: .medium))
                .padding(20).frame(maxWidth: 590)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(PlannerStyle.canvas)
            .navigationTitle("Daily banner")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save(style, trimmed) }.bold()
                }
            }
        }.tint(PlannerStyle.accent)
    }
}
