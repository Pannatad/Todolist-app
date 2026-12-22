/** "Dec 21 to 27", "Dec 28 to Jan 3", with the year once it is not this one. */
export const formatWeekRange = (days, now = new Date()) => {
    const first = days[0];
    const last = days[days.length - 1];
    const short = (date) => date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const end = first.getMonth() === last.getMonth() ? last.getDate() : short(last);
    const year = last.getFullYear() === now.getFullYear() ? '' : `, ${last.getFullYear()}`;
    return `${short(first)} to ${end}${year}`;
};
