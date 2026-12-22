import ActivityKit
import SwiftUI
import WidgetKit

private let dayPaper = Color(red: 0.902, green: 0.878, blue: 0.98)
private let eventPaper = Color(red: 0.19, green: 0.13, blue: 0.31)
private let eventTimeInk = Color(red: 0.89, green: 0.84, blue: 1)

struct DayLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: DayActivity.self) { context in
            DayCard(context: context)
                .activityBackgroundTint(dayPaper)
                .activitySystemActionForegroundColor(.black)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    DayCard(context: context, island: true)
                }
            } compactLeading: {
                Image(systemName: "sunrise.fill").foregroundStyle(.purple)
            } compactTrailing: {
                ScheduleSequence(events: context.isStale ? [] : context.state.events, paper: .black) { event, _ in
                    if let event {
                        Text(event.start, style: .time).font(.caption).minimumScaleFactor(0.7)
                    } else {
                        Image(systemName: "calendar")
                    }
                }
                .frame(width: 58, height: 24)
            } minimal: {
                Image(systemName: "sunrise.fill")
            }
        }
    }
}

private struct DayCard: View {
    let context: ActivityViewContext<DayActivity>
    var island = false
    private var ink: Color { island ? .white : Color(red: 0.09, green: 0.06, blue: 0.16) }
    private var state: DayActivity.ContentState { context.state }

    var body: some View {
        let ended = context.isStale
        VStack(alignment: .leading, spacing: island ? 5 : 4) {
            ScheduleSequence(events: ended ? [] : state.events, paper: island ? .black : dayPaper) { event, next in
                if let event, !island {
                    NotificationSchedule(event: event, next: next, ink: ink)
                } else {
                    VStack(alignment: .leading, spacing: 4) {
                        if let event {
                            HStack(spacing: 6) {
                                Text(event.start, style: .time)
                                Text("–")
                                Text(event.end, style: .time)
                            }
                            .font(.system(size: 17, weight: .bold, design: .rounded)).monospacedDigit()
                            Text(event.title)
                                .font(.system(size: 27, weight: .bold, design: .serif))
                                .minimumScaleFactor(0.62)
                            if let next {
                                HStack(spacing: 6) {
                                    Text("NEXT").tracking(0.8).font(.caption2.bold())
                                    Text(next.start, style: .time).bold()
                                    Text(next.title)
                                }
                                .font(.subheadline).foregroundStyle(ink.opacity(0.8))
                            }
                        } else {
                            Text(ended ? "Day complete" : state.hasMore == true ? "More in Daybook" : "Clear day")
                                .font(.system(size: 27, weight: .bold, design: .serif))
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .frame(height: scheduleHeight(ended: ended))
            if !ended {
                Rectangle().fill(ink.opacity(0.15)).frame(height: 1)
                if let title = state.priority, let token = state.token {
                    Button(intent: CompleteOverviewPriority(owner: context.attributes.owner, token: token)) {
                        HStack(spacing: 9) {
                            Image(systemName: "circle").font(.title2)
                            Text(title).font(.system(size: 16, weight: .semibold, design: .serif))
                        }
                        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Complete priority: \(title)")
                } else {
                    Label(state.done ? "Priorities done" : "No priority set",
                          systemImage: state.done ? "checkmark.circle" : "flag")
                        .font(.subheadline).frame(minHeight: 36)
                }
            }
        }
        .lineLimit(1).minimumScaleFactor(0.8)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .foregroundStyle(ink)
        .padding(.horizontal, island ? 4 : 14).padding(.vertical, island ? 0 : 6)
        .background(island ? Color.black : dayPaper)
        .overlay(alignment: .bottomTrailing) {
            DaySunrise().foregroundStyle(ink.opacity(0.12)).offset(x: 14, y: 25)
                .allowsHitTesting(false).accessibilityHidden(true)
        }
        .clipped()
        .privacySensitive()
    }

    private func scheduleHeight(ended: Bool) -> CGFloat {
        if island { return state.events.count > 1 ? 82 : 60 }
        if ended || state.events.isEmpty { return 60 }
        // Leave room for priority completion inside the 160-point activity.
        return state.events.count > 1 ? 96 : 74
    }
}

private struct NotificationSchedule: View {
    let event: Overview.Event
    let next: Overview.Event?
    let ink: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(event.start, style: .time)
                        .font(.system(size: 21, weight: .bold, design: .rounded))
                    Text("to \(Text(event.end, style: .time))")
                        .font(.caption.weight(.semibold))
                }
                .monospacedDigit()
                .foregroundStyle(eventTimeInk)
                .lineLimit(1)
                .minimumScaleFactor(0.76)
                .frame(width: 96, alignment: .leading)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(
                    Text("\(event.start.formatted(date: .omitted, time: .shortened)) to \(event.end.formatted(date: .omitted, time: .shortened))")
                )
                Rectangle()
                    .fill(eventTimeInk.opacity(0.35))
                    .frame(width: 1)
                    .padding(.vertical, 5)
                    .accessibilityHidden(true)
                Text(event.title)
                    .font(.system(size: 25, weight: .bold, design: .serif))
                    .foregroundStyle(.white)
                    .lineLimit(2)
                    .minimumScaleFactor(0.78)
                    .layoutPriority(1)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .padding(.horizontal, 12)
            .padding(.top, 4)
            .padding(.bottom, 12)
            .background(eventPaper, in: .rect(cornerRadius: 13))
            .overlay(alignment: .bottom) {
                if event.end > event.start {
                    ProgressView(timerInterval: event.start...event.end, countsDown: false,
                                 label: { EmptyView() }, currentValueLabel: { EmptyView() })
                        .progressViewStyle(.linear)
                        .tint(eventTimeInk)
                        .environment(\.colorScheme, .dark)
                        .padding(.horizontal, 12)
                        .padding(.bottom, 5)
                        .accessibilityLabel("Event progress")
                }
            }

            if let next {
                HStack(spacing: 7) {
                    Text("Next").font(.caption.weight(.semibold))
                    Text(next.start, style: .time)
                        .font(.subheadline.weight(.bold))
                        .monospacedDigit()
                        .layoutPriority(1)
                    Text(next.title)
                        .font(.subheadline.weight(.medium))
                        .truncationMode(.tail)
                }
                .lineLimit(1)
                .frame(height: 22)
                .frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(ink)
                .padding(.horizontal, 4)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

// WidgetKit runs system date-based progress views even while Daybook is suspended.
// Each opaque panel replaces the previous panel at its end time. Keep controls
// outside the stack so no invisible panel can intercept a priority tap.
private struct ScheduleSequence<Panel: View>: View {
    let events: [Overview.Event]
    let paper: Color
    @ViewBuilder let panel: (Overview.Event?, Overview.Event?) -> Panel

    var body: some View {
        ZStack {
            page(0)
            ForEach(events.indices, id: \.self) { index in
                let date = events[index].end
                // The unfilled system track is translucent. Compound its alpha
                // to hide future text, while the filled track stays opaque.
                page(index + 1)
                    .mask { reveal(date) }
                    .mask { reveal(date) }
                    .mask { reveal(date) }
                    .mask { reveal(date) }
                    .mask { reveal(date) }
                    .accessibilityHidden(true)
            }
        }
        .clipped()
    }

    private func page(_ index: Int) -> some View {
        let remaining = events.dropFirst(index)
        return panel(remaining.first, remaining.dropFirst().first)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(paper)
    }

    private func reveal(_ date: Date) -> some View {
        ProgressView(timerInterval: (date - 1)...date, countsDown: false,
                     label: { EmptyView() }, currentValueLabel: { EmptyView() })
            .tint(.white).environment(\.colorScheme, .light)
            .scaleEffect(x: 2, y: 60)
    }
}
