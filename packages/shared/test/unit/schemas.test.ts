import { describe, expect, it } from 'vitest';
import { FIELD_TYPES, FieldDefinition, FieldType, Item, ItemCreate } from '../../src/index.js';

const id = '0190a5c0-7b3e-7000-8000-000000000001';
const now = '2026-12-11T10:45:00.000Z';

const validItem = {
  id,
  householdId: id,
  userId: id,
  deviceId: id,
  type: 'vehicle',
  title: 'Honda Civic',
  notes: null,
  tags: ['car'],
  status: null,
  createdAt: now,
  updatedAt: '0001-0001',
  deletedAt: null,
  archivedAt: null,
  version: 1,
  pinned: false,
  data: { plate: 'ABC123' },
  custom: { colour: 'blue' },
  ownerId: id,
  visibility: 'household',
  sensitive: false,
  assigneeId: null,
  watcherIds: [],
  rotation: null,
  sharedWith: [],
  editedBy: null,
};

const validField = {
  id,
  householdId: id,
  entityType: 'vehicle',
  key: 'colour',
  label: 'Colour',
  type: 'select',
  required: false,
  options: [{ value: 'blue', label: 'Blue' }],
  showInList: true,
  searchable: true,
  order: 0,
};

describe('Item', () => {
  it('accepts a valid item', () => {
    expect(Item.safeParse(validItem).success).toBe(true);
  });

  it('rejects a non-UUIDv7 id and an empty title', () => {
    expect(Item.safeParse({ ...validItem, id: 'not-a-uuid' }).success).toBe(false);
    expect(Item.safeParse({ ...validItem, title: '' }).success).toBe(false);
  });

  it('applies defaults on ItemCreate', () => {
    const parsed = ItemCreate.parse({ type: 'chore', title: 'Mow lawn' });
    expect(parsed.tags).toEqual([]);
    expect(parsed.pinned).toBe(false);
    expect(parsed.data).toEqual({});
    expect(parsed.custom).toEqual({});
    expect(parsed.visibility).toBe('household');
    expect(parsed.sensitive).toBe(false);
    expect(parsed.watcherIds).toEqual([]);
  });

  it('accepts private and shared visibility, rejects unknown ones and one-person rotations', () => {
    expect(Item.safeParse({ ...validItem, visibility: 'private' }).success).toBe(true);
    expect(Item.safeParse({ ...validItem, visibility: 'shared', sharedWith: [{ userId: id, level: 'edit' }] }).success).toBe(true);
    expect(Item.safeParse({ ...validItem, visibility: 'public' }).success).toBe(false);
    expect(Item.safeParse({ ...validItem, rotation: { userIds: [id] } }).success).toBe(false);
  });
});

describe('FieldType', () => {
  it('contains all 19 spec types', () => {
    expect(FIELD_TYPES).toHaveLength(19);
    expect(FieldType.safeParse('secret').success).toBe(true);
    expect(FieldType.safeParse('bogus').success).toBe(false);
  });
});

describe('FieldDefinition', () => {
  it('accepts a valid definition', () => {
    expect(FieldDefinition.safeParse(validField).success).toBe(true);
  });

  it.each([
    'id',
    'householdId',
    'entityType',
    'key',
    'label',
    'type',
    'required',
    'showInList',
    'searchable',
    'order',
  ])('requires %s', (key) => {
    const copy: Record<string, unknown> = { ...validField };
    delete copy[key];
    expect(FieldDefinition.safeParse(copy).success).toBe(false);
  });
});
