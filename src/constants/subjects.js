// Color palette for auto-assigning to subjects. `tone` names the matching soft
// hue in sundial.css.
export const SUBJECT_COLORS = [
    { color: '#3B82F6', bgColor: '#DBEAFE', tone: 'blue' }, // Blue
    { color: '#8B5CF6', bgColor: '#EDE9FE', tone: 'purple' }, // Purple
    { color: '#10B981', bgColor: '#D1FAE5', tone: 'emerald' }, // Green
    { color: '#F59E0B', bgColor: '#FEF3C7', tone: 'amber' }, // Amber
    { color: '#EC4899', bgColor: '#FCE7F3', tone: 'pink' }, // Pink
    { color: '#6366F1', bgColor: '#E0E7FF', tone: 'indigo' }, // Indigo
    { color: '#F97316', bgColor: '#FFEDD5', tone: 'orange' }, // Orange
    { color: '#14B8A6', bgColor: '#CCFBF1', tone: 'teal' }, // Teal
    { color: '#EF4444', bgColor: '#FEE2E2', tone: 'red' }, // Red
    { color: '#84CC16', bgColor: '#ECFCCB', tone: 'lime' }, // Lime
    { color: '#06B6D4', bgColor: '#CFFAFE', tone: 'cyan' }, // Cyan
    { color: '#F43F5E', bgColor: '#FFE4E6', tone: 'rose' }, // Rose
    { color: '#D946EF', bgColor: '#FAE8FF', tone: 'fuchsia' }, // Fuchsia
    { color: '#0EA5E9', bgColor: '#E0F2FE', tone: 'sky' }, // Sky
];

const DEFAULT_GRAY = { color: '#6B7280', bgColor: '#F3F4F6', tone: 'slate' };

// Get color for a subject based on its name (consistent hash)
export const getColorForSubject = (subjectName) => {
    if (!subjectName) return DEFAULT_GRAY;

    // Simple hash function to consistently assign colors
    let hash = 0;
    for (let i = 0; i < subjectName.length; i++) {
        hash = subjectName.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % SUBJECT_COLORS.length;
    return SUBJECT_COLORS[index];
};
