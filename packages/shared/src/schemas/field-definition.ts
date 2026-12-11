import { z } from 'zod';
import { HouseholdId, Id, IsoTimestamp } from './common.js';

/** Supported custom field types (spec section 6). */
export const FIELD_TYPES = [
  'text',
  'longText',
  'number',
  'currency',
  'percent',
  'date',
  'dateTime',
  'boolean',
  'select',
  'multiSelect',
  'url',
  'phone',
  'email',
  'rating',
  'duration',
  'location',
  'file',
  'relation',
  'secret',
] as const;

export const FieldType = z.enum(FIELD_TYPES);
export type FieldType = z.infer<typeof FieldType>;

export const FieldOption = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
});
export type FieldOption = z.infer<typeof FieldOption>;

export const FieldValidation = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  regex: z.string().optional(),
  unit: z.string().optional(),
  precision: z.number().int().nonnegative().optional(),
});
export type FieldValidation = z.infer<typeof FieldValidation>;

export const FieldDefinition = z.object({
  id: Id,
  householdId: HouseholdId,
  entityType: z.string().min(1),
  templateId: Id.optional(),
  key: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/, 'key must be a stable slug'),
  label: z.string().min(1),
  helpText: z.string().optional(),
  type: FieldType,
  required: z.boolean(),
  defaultValue: z.json().optional(),
  options: z.array(FieldOption).optional(),
  validation: FieldValidation.optional(),
  showInList: z.boolean(),
  searchable: z.boolean(),
  order: z.number().int(),
  archivedAt: IsoTimestamp.optional(),
});
export type FieldDefinition = z.infer<typeof FieldDefinition>;
