/** ISO week number (1-53) of a date, used to alternate rotations weekly. */
export function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
}

/** Who is responsible right now: the rotation's person this week, otherwise the fixed assignee. */
export function effectiveAssignee(
  assigneeId: string | null,
  rotation: { userIds: string[] } | null | undefined,
  now: Date,
  isActive: (userId: string) => boolean = () => true,
): string | null {
  if (rotation && rotation.userIds.length >= 2) {
    const people = rotation.userIds.filter(isActive);
    if (people.length) return people[(isoWeek(now) + now.getUTCFullYear() * 53) % people.length]!;
  }
  return assigneeId;
}
