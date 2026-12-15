import type { Item } from './schemas/item.js';

export interface SearchFilters {
  /** Only these item types. Empty or missing means all. */
  types?: string[];
}
export interface SearchHit<T> {
  item: T;
  score: number;
}
type Searchable = Pick<Item, 'type' | 'title' | 'notes' | 'tags' | 'data'> & { deletedAt?: string | null };

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const tokens = (s: string) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Text fields worth searching: top-level string values in data (custom fields and secrets are skipped). */
function dataText(data: Record<string, unknown>): string {
  return Object.values(data).filter((v): v is string => typeof v === 'string').join(' ');
}

/**
 * Local search used on the device (offline) and by the server over rows the caller can already see.
 * Every query word must match the start of a word in the title, tags, notes, type or data text.
 * Title matches rank above tag matches above the rest. Visibility is NOT checked here: callers pass only visible items.
 */
export function searchAll<T extends Searchable>(items: T[], query: string, filters: SearchFilters = {}): SearchHit<T>[] {
  const q = tokens(query);
  if (!q.length) return [];
  const types = filters.types?.length ? new Set(filters.types) : null;
  const hits: SearchHit<T>[] = [];
  for (const item of items) {
    if (item.deletedAt || item.type === 'fielddef') continue;
    if (types && !types.has(item.type)) continue;
    const title = tokens(item.title);
    const tags = tokens((item.tags ?? []).join(' '));
    const rest = tokens(`${item.notes ?? ''} ${item.type} ${dataText(item.data ?? {})}`);
    let score = 0;
    let all = true;
    for (const w of q) {
      const inTitle = title.some((t) => t.startsWith(w));
      const inTags = tags.some((t) => t.startsWith(w));
      const inRest = rest.some((t) => t.startsWith(w));
      if (inTitle) score += 10 + (title.includes(w) ? 2 : 0);
      else if (inTags) score += 5;
      else if (inRest) score += 2;
      else { all = false; break; }
    }
    if (all) hits.push({ item, score });
  }
  return hits.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
}
