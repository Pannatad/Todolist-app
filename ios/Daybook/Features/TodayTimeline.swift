import SwiftUI

struct TodayTimeline: View {
    let events: [PlannerEntry]
    let day: Date
    let now: Date
    let isToday: Bool
    let openSchedule: () -> Void
    let edit: (PlannerEntry) -> Void
    let add: () -> Void

    @Environment(\.calendar) private var calendar
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var showEarlier = false

    var body: some View {
        let remaining = isToday ? events.filter { $0.end > now } : events
        let canShowEarlier = !remaining.isEmpty && remaining.count < events.count
        let visible = showEarlier || remaining.isEmpty ? events : remaining

        VStack(alignment: .leading, spacing: 8) {
            HStack {
                SectionTitle(title: "Timeline")
                Spacer()
                Button(action: openSchedule) {
                    Image(systemName: "arrow.up.right")
                        .font(.subheadline.weight(.semibold))
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Open calendar")
            }

            if canShowEarlier {
                Button {
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) {
                        showEarlier.toggle()
                    }
                } label: {
                    Label(showEarlier ? "Hide earlier events" : "Show earlier events (\(events.count - remaining.count))",
                          systemImage: showEarlier ? "chevron.up" : "chevron.down")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }

            if events.isEmpty {
                Text("No events scheduled").foregroundStyle(.secondary)
                Button("Add event", systemImage: "plus", action: add)
                    .font(.subheadline.weight(.semibold))
                    .frame(minHeight: 44)
            } else if typeSize.isAccessibilitySize {
                AgendaRows(events: visible, date: day, now: now, edit: edit)
            } else if let layout = TimelineLayout(events: visible, day: day,
                                                   referenceTime: isToday && !remaining.isEmpty ? now : nil,
                                                   calendar: calendar) {
                DayTimelineGrid(layout: layout, now: isToday ? now : nil, edit: edit)
            }
        }
    }

}

struct DayTimelineGrid: View {
    let layout: TimelineLayout
    let now: Date?
    let edit: (PlannerEntry) -> Void

    var create: ((Date) -> Void)? = nil
    var moveEvent: ((String, Date) -> Bool)? = nil
    var nest: ((PlannerEntry) -> Void)? = nil

    @ScaledMetric(relativeTo: .caption) private var hourHeight: CGFloat = 68
    @ScaledMetric(relativeTo: .caption) private var gutter: CGFloat = 58

    var body: some View {
        GeometryReader { proxy in
            let gridWidth = max(1, proxy.size.width - gutter)

            ZStack(alignment: .topLeading) {
                if let create {
                    Color.clear.contentShape(Rectangle())
                        .onTapGesture { location in create(slot(location.y)) }
                        .dropDestination(for: String.self) { values, point in
                            guard let id = values.first else { return false }
                            return moveEvent?(id, slot(point.y)) ?? false
                        }
                }
                VStack(spacing: 0) {
                    ForEach(layout.hours, id: \.self) { hour in
                        ZStack(alignment: .topLeading) {
                            Rectangle()
                                .fill(PlannerStyle.rule)
                                .frame(width: gridWidth, height: 1)
                                .padding(.leading, gutter)
                            if now.map({ abs(hour.timeIntervalSince($0)) >= 900 }) ?? true {
                                timeLabel(hour).offset(y: -9)
                            }
                        }
                        .frame(height: min(hourHeight, offset(layout.end, from: hour)), alignment: .topLeading)
                        .id(hour)
                    }
                }
                .accessibilityHidden(true).allowsHitTesting(false)

                ForEach(layout.blocks, id: \.event.id) { block in
                    let width = gridWidth / CGFloat(block.columns)
                    let height = offset(block.end, from: block.start)
                    let card = eventBlock(block.event, width: max(1, width - 3), height: height)
                    Group {
                        if block.event.shell == true, let nest {
                            card.contextMenu { Button("Add nested event", systemImage: "plus") { nest(block.event) } }
                        } else if moveEvent != nil && block.event.recurrence == nil && block.event.parent == nil {
                            card.draggable(block.event.id.uuidString)
                        } else { card }
                    }
                        .offset(x: gutter + CGFloat(block.column) * width,
                                y: offset(block.start, from: layout.start))
                }

                if let now, now >= layout.start, now < layout.end {
                    nowMarker(at: now, width: gridWidth)
                        .offset(y: offset(now, from: layout.start) - 9)
                        .allowsHitTesting(false)
                }
            }
        }
        .frame(height: offset(layout.end, from: layout.start))
        .padding(.vertical, 10)
    }

    private func slot(_ y: CGFloat) -> Date {
        let quarters = (y / hourHeight * 4).rounded()
        return min(layout.end.addingTimeInterval(-900), layout.start.addingTimeInterval(max(0, quarters) * 900))
    }

    private func timeLabel(_ time: Date) -> some View {
        Text(time, format: .dateTime.hour().minute())
            .font(.caption.monospacedDigit())
            .lineLimit(1)
            .minimumScaleFactor(0.65)
            .frame(width: max(1, gutter - 8), height: 18, alignment: .trailing)
            .foregroundStyle(.secondary)
    }

    private func nowMarker(at now: Date, width: CGFloat) -> some View {
        HStack(spacing: 0) {
            timeLabel(now)
                .fontWeight(.semibold)
                .padding(.trailing, 4)
            Circle().fill(PlannerStyle.accent).frame(width: 8, height: 8)
            Rectangle().fill(PlannerStyle.accent).frame(width: max(1, width - 4), height: 2)
        }
        .accessibilityLabel("Current time \(now.formatted(.dateTime.hour().minute()))")
    }

    private func eventBlock(_ event: PlannerEntry, width: CGFloat, height: CGFloat) -> some View {
        Button {
            edit(event)
        } label: {
            ViewThatFits(in: .vertical) {
                VStack(alignment: .leading, spacing: 3) {
                    blockTitle(event)
                    Text(event.timeRange).font(.caption.monospacedDigit()).lineLimit(1)
                    if !event.detail.isEmpty {
                        Text(event.detail).font(.caption).lineLimit(1)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                .padding(8)
                VStack(alignment: .leading, spacing: 3) {
                    blockTitle(event)
                    Text(event.timeRange).font(.caption.monospacedDigit()).lineLimit(1)
                }
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 8)
                .padding(.vertical, 5)
                blockTitle(event)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 8)
                Color.clear
            }
            .frame(width: width, height: max(1, height), alignment: .topLeading)
            .foregroundStyle(PlannerStyle.ink(for: event.energy))
            .background(PlannerStyle.fill(for: event.energy), in: RoundedRectangle(cornerRadius: min(8, height / 2)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(event.title), \(event.timeRange), \(event.energy.title)")
        .accessibilityHint("Opens event editor")
    }

    private func blockTitle(_ event: PlannerEntry) -> some View {
        HStack(spacing: 4) {
            if event.priority == 3 { Image(systemName: "flag.fill") }
            if event.shell == true { Image(systemName: "rectangle.dashed") }
            if event.parent != nil { Image(systemName: "arrow.turn.down.right") }
            Text(event.title)
        }
            .font(.subheadline.weight(.semibold))
            .lineLimit(1)
    }

    private func offset(_ time: Date, from start: Date) -> CGFloat {
        time.timeIntervalSince(start) / 3600 * hourHeight
    }
}

struct TimelineLayout {
    struct Block {
        let event: PlannerEntry
        let start: Date
        let end: Date
        var column = 0
        var columns = 1
    }

    let start: Date
    let end: Date
    let hours: [Date]
    let blocks: [Block]

    init?(events: [PlannerEntry], day: Date, referenceTime: Date? = nil,
          calendar: Calendar, fullDay: Bool = false) {
        guard let bounds = calendar.dateInterval(of: .day, for: day) else { return nil }
        let clipped = events.compactMap { event -> Block? in
            let start = max(bounds.start, event.start)
            let end = min(bounds.end, event.end)
            guard end > start else { return nil }
            return Block(event: event, start: start, end: end)
        }.sorted { $0.start < $1.start }

        if fullDay {
            start = bounds.start
            end = bounds.end
        } else {
            guard let first = clipped.first, let last = clipped.map(\.end).max() else { return nil }
            let leading = min(first.start, referenceTime ?? first.start)
            let firstHour = calendar.dateInterval(of: .hour, for: leading)?.start ?? leading
            let trailing = calendar.dateInterval(of: .hour, for: last)
            let lastHour = trailing?.start == last ? last : trailing?.end ?? last
            start = max(bounds.start, firstHour)
            end = min(bounds.end, max(lastHour, start.addingTimeInterval(7200)))
        }
        let hourCount = Int(end.timeIntervalSince(start) / 3600)
        hours = (0...hourCount).map { [start] in start.addingTimeInterval(Double($0) * 3600) }
        blocks = Self.place(clipped)
    }

    private static func place(_ blocks: [Block]) -> [Block] {
        var placed: [Block] = []
        var groupStart = 0
        var laneEnds: [Date] = []

        for var block in blocks {
            if laneEnds.allSatisfy({ $0 <= block.start }) {
                for index in groupStart..<placed.count { placed[index].columns = laneEnds.count }
                groupStart = placed.count
                laneEnds.removeAll()
            }
            if let lane = laneEnds.firstIndex(where: { $0 <= block.start }) {
                block.column = lane
                laneEnds[lane] = block.end
            } else {
                block.column = laneEnds.count
                laneEnds.append(block.end)
            }
            placed.append(block)
        }
        for index in groupStart..<placed.count { placed[index].columns = laneEnds.count }
        return placed
    }
}
