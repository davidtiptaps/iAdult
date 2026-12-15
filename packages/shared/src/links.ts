export type LinkKind = 'related' | 'policy' | 'manual' | 'warranty';

export interface ItemLink {
  itemId: string;
  kind: LinkKind;
}

type Data = Record<string, unknown>;

/**
 * Links and attachments live inside an item's `data` (`data.links`, `data.fileIds`), so they sync
 * with the item and follow its visibility rules. These helpers return a new `data` object.
 */
export function listLinks(data: Data): ItemLink[] {
  const v = data.links;
  return Array.isArray(v) ? (v as ItemLink[]).filter((l) => l && typeof l.itemId === 'string') : [];
}

export function withLink(data: Data, other: string, kind: LinkKind): Data {
  const links = listLinks(data);
  if (links.some((l) => l.itemId === other && l.kind === kind)) return data;
  return { ...data, links: [...links, { itemId: other, kind }] };
}

export function withoutLink(data: Data, other: string): Data {
  return { ...data, links: listLinks(data).filter((l) => l.itemId !== other) };
}

export function listFileIds(data: Data): string[] {
  const v = data.fileIds;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export function withFile(data: Data, fileId: string): Data {
  const ids = listFileIds(data);
  return ids.includes(fileId) ? data : { ...data, fileIds: [...ids, fileId] };
}

export function withoutFile(data: Data, fileId: string): Data {
  return { ...data, fileIds: listFileIds(data).filter((f) => f !== fileId) };
}
