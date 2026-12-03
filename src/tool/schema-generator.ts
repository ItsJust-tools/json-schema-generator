/**
 * JSON Schema (draft 2020-12) generation from sample JSON documents.
 * Pure functions, no DOM access — fully unit-testable.
 */

export type SchemaComplexity = 'strict' | 'loose';

export interface GenerateOptions {
  complexity?: SchemaComplexity;
  schemaId?: string;
}

/** Low-cardinality strings (up to this many distinct values) become enums in strict mode. */
export const ENUM_CARDINALITY_LIMIT = 5;
/** Strings up to this length may be treated as format-detected candidates. */
export const FORMAT_SAMPLE_LIMIT = 254;

export interface SchemaStats {
  properties: number;
  depth: number;
  enums: number;
  formats: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const URI_RE = /^https?:\/\/\S+$/;
const HOSTNAME_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

function isValidIsoDate(value: string): boolean {
  const parts = value.split('-').map(Number);
  const y = parts[0] ?? 0;
  const m = parts[1] ?? 0;
  const d = parts[2] ?? 0;
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const max = m === 2 && leap ? 29 : (daysInMonth[m - 1] ?? 0);
  return d <= max;
}

import type { SchemaPreset } from './types';

/** Built-in sample presets for quick demos and testing. */
export const PRESETS: SchemaPreset[] = [
  {
    id: 'profile',
    label: 'User profile',
    json: JSON.stringify(
      {
        id: 42,
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        active: true,
        created_at: '2026-01-15T09:30:00Z',
        tags: ['admin', 'beta'],
        address: { street: '1 Analytical Ave', city: 'London', zip: 'SW1A 1AA' },
      },
      null,
      2
    ),
  },
  {
    id: 'order',
    label: 'E-commerce order',
    json: JSON.stringify(
      {
        orderId: '9f86d081-884c-4b7a-b3e8-1d5a2c6f4e91',
        total: 59.99,
        currency: 'EUR',
        status: 'shipped',
        items: [
          { sku: 'SKU-001', quantity: 2, unitPrice: 19.99 },
          { sku: 'SKU-002', quantity: 1, unitPrice: 20.01 },
        ],
        shipping: { provider: 'DHL', tracking: 'JD014600003RR', eta: '2026-12-10' },
      },
      null,
      2
    ),
  },
  {
    id: 'config',
    label: 'App config',
    json: JSON.stringify(
      {
        appName: 'example-app',
        version: '2.3.1',
        debug: false,
        features: { darkMode: true, notifications: true, beta: false },
        endpoints: {
          api: 'https://api.example.com',
          cdn: 'https://cdn.example.com',
        },
        retry: { attempts: 3, backoffMs: 500 },
      },
      null,
      2
    ),
  },
];

export function detectFormat(value: string): string | undefined {
  if (value.length > FORMAT_SAMPLE_LIMIT) return undefined;
  if (ISO_DATETIME_RE.test(value)) return 'date-time';
  if (ISO_DATE_RE.test(value) && isValidIsoDate(value)) return 'date';
  if (EMAIL_RE.test(value)) return 'email';
  if (UUID_RE.test(value)) return 'uuid';
  if (URI_RE.test(value)) return 'uri';
  if (HOSTNAME_RE.test(value)) return 'hostname';
  return undefined;
}

function propertyNameToTitle(name: string): string {
  const spaced = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!spaced) return name;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function mergeSchemas(
  a: Record<string, unknown>,
  b: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...a };
  for (const key of Object.keys(b)) {
    const av = a[key];
    const bv = b[key];
    if (key === 'type') {
      if (av === bv) out[key] = av;
      else out[key] = Array.isArray(av) ? av : [av, bv];
      continue;
    }
    if (key === 'enum' && Array.isArray(av) && Array.isArray(bv)) {
      const merged = Array.from(new Set([...av, ...bv]));
      out[key] = merged.length > ENUM_CARDINALITY_LIMIT ? [...merged].sort() : merged;
      if (merged.length > 20) delete out[key];
      continue;
    }
    if (
      (key === 'minimum' || key === 'exclusiveMinimum') &&
      typeof av === 'number' &&
      typeof bv === 'number'
    ) {
      out[key] = Math.min(av, bv);
      continue;
    }
    if (
      (key === 'maximum' || key === 'exclusiveMaximum') &&
      typeof av === 'number' &&
      typeof bv === 'number'
    ) {
      out[key] = Math.max(av, bv);
      continue;
    }
    if (key === 'minLength' && typeof av === 'number' && typeof bv === 'number') {
      out[key] = Math.min(av, bv);
      continue;
    }
    if (key === 'maxLength' && typeof av === 'number' && typeof bv === 'number') {
      out[key] = Math.max(av, bv);
      continue;
    }
    if (key === 'properties' && av && bv && typeof av === 'object' && typeof bv === 'object') {
      const am = av as Record<string, unknown>;
      const bm = bv as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...am };
      for (const pk of Object.keys(bm)) {
        const pv = am[pk];
        const nv = bm[pk];
        if (
          pv &&
          nv &&
          typeof pv === 'object' &&
          typeof nv === 'object' &&
          typeof (pv as Record<string, unknown>).type === 'object' &&
          typeof (nv as Record<string, unknown>).type === 'object'
        ) {
          merged[pk] = mergeSchemas(pv as Record<string, unknown>, nv as Record<string, unknown>);
        } else {
          merged[pk] = nv;
        }
      }
      out[key] = merged;
      continue;
    }
    if (key === 'required' && Array.isArray(av) && Array.isArray(bv)) {
      out[key] = Array.from(new Set([...av, ...bv]));
      continue;
    }
    out[key] = bv;
  }
  // Union types with a single member collapse back to a string
  if (Array.isArray(out.type) && out.type.length === 1) out.type = out.type[0];
  return out;
}

function scalarSchema(value: unknown, options: GenerateOptions): Record<string, unknown> {
  const complexity = options.complexity ?? 'strict';
  if (value === null) return { type: 'null' };
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) return { type: 'number' };
    if (complexity === 'strict') return { type: 'integer', minimum: value, maximum: value };
    return { type: 'integer' };
  }
  if (typeof value === 'boolean') return { type: 'boolean' };
  if (typeof value === 'string') {
    const schema: Record<string, unknown> = { type: 'string' };
    const format = detectFormat(value);
    if (format) schema.format = format;
    if (complexity === 'strict') {
      schema.minLength = value.length;
      schema.maxLength = value.length;
    }
    return schema;
  }
  return {};
}

function unionType(types: Set<string>): unknown {
  const list = Array.from(types);
  if (list.length === 1) return list[0];
  return list;
}

function infer(
  value: unknown,
  options: GenerateOptions,
  depth: number,
  stats: SchemaStats
): Record<string, unknown> {
  const complexity = options.complexity ?? 'strict';
  if (value === null || typeof value !== 'object') {
    return scalarSchema(value, options);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return { type: 'array', items: {} };
    const itemTypes = new Set<string>();
    let mergedItems: Record<string, unknown> | undefined;
    for (const item of value) {
      const itemSchema = infer(item, options, depth + 1, stats);
      const t = (itemSchema as { type?: unknown }).type;
      if (typeof t === 'string') itemTypes.add(t);
      else if (Array.isArray(t)) t.forEach((x) => itemTypes.add(String(x)));
      else itemTypes.add('null');
      if (mergedItems) mergedItems = mergeSchemas(mergedItems, itemSchema);
      else mergedItems = itemSchema;
      if (itemTypes.size > 1) {
        // heterogeneous array: keep the union type, drop merged constraints
        mergedItems = { type: unionType(itemTypes) };
      }
    }
    stats.depth = Math.max(stats.depth, depth);
    return { type: 'array', items: mergedItems ?? {} };
  }
  // object
  stats.depth = Math.max(stats.depth, depth);
  const obj = value as Record<string, unknown>;
  const entries = Object.keys(obj);
  stats.properties = Math.max(stats.properties, entries.length);
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const key of entries) {
    const child = obj[key];
    if (child !== undefined) {
      properties[key] = infer(child, options, depth + 1, stats);
      if (complexity === 'strict') required.push(key);
    }
  }
  const schema: Record<string, unknown> = { type: 'object', properties };
  if (required.length > 0) schema.required = required;
  if (complexity === 'strict') {
    schema.additionalProperties = false;
  }
  return schema;
}

function applyEnumDetection(
  value: unknown,
  options: GenerateOptions,
  stats: SchemaStats,
  seen: Map<string, string[]>
): void {
  const complexity = options.complexity ?? 'strict';
  if (complexity !== 'strict' || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) applyEnumDetection(item, options, stats, seen);
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const [key, child] of Object.entries(obj)) {
    if (typeof child === 'string') {
      const list = seen.get(key) ?? [];
      list.push(child);
      seen.set(key, list);
    } else {
      applyEnumDetection(child, options, stats, seen);
    }
  }
}

/**
 * Generate a JSON Schema (draft 2020-12) for the given sample JSON value.
 * Throws Error with a readable message when the input is not valid JSON or
 * is not an object/array at the root (a bare scalar cannot describe a document).
 */
export function generateSchema(jsonText: string, options: GenerateOptions = {}): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON: unable to parse input');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed) === false) {
    // allow arrays and objects only
    if (parsed === null || typeof parsed !== 'object') {
      throw new Error('Input must be a JSON object or array at the root');
    }
  }
  const complexity = options.complexity ?? 'strict';
  const stats: SchemaStats = { properties: 0, depth: 0, enums: 0, formats: 0 };
  const body = infer(parsed, options, 0, stats);

  // enum detection pass (strict mode only): rewrite string leaf schemas
  if (complexity === 'strict') {
    const seen = new Map<string, string[]>();
    applyEnumDetection(parsed, options, stats, seen);
    const enums: Record<string, string[]> = {};
    for (const [key, values] of seen) {
      const unique = Array.from(new Set(values));
      if (unique.length >= 2 && unique.length <= ENUM_CARDINALITY_LIMIT) {
        enums[key] = unique;
        stats.enums += 1;
      }
    }
    applyEnums(body, enums);
  }

  countFormats(body, stats);
  const pretty = JSON.stringify(body, null, 2);
  // Prepend $schema / $id when a schemaId was requested
  if (options.schemaId) {
    const withId = { $id: options.schemaId, ...JSON.parse(pretty) };
    withId.$schema = 'https://json-schema.org/draft/2020-12/schema';
    return JSON.stringify(withId, null, 2);
  }
  return pretty;
}

function applyEnums(node: unknown, enums: Record<string, string[]>): void {
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  if (Array.isArray(obj)) {
    for (const item of obj) applyEnums(item, enums);
    return;
  }
  for (const [key, child] of Object.entries(enums)) {
    const prop = (obj.properties as Record<string, unknown> | undefined)?.[key];
    if (prop && typeof prop === 'object') {
      const p = prop as Record<string, unknown>;
      if (p.type === 'string') {
        p.enum = [...child].sort();
      }
    }
  }
  const props = obj.properties;
  if (props && typeof props === 'object') {
    for (const child of Object.values(props as Record<string, unknown>)) applyEnums(child, enums);
  }
  if (obj.items) applyEnums(obj.items, enums);
  if (Array.isArray(obj.prefixItems)) {
    for (const item of obj.prefixItems as unknown[]) applyEnums(item, enums);
  }
}

function countFormats(node: unknown, stats: SchemaStats): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) countFormats(item, stats);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj.format === 'string') stats.formats += 1;
  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') countFormats(value, stats);
  }
}

export function computeStats(schemaText: string): SchemaStats {
  const stats: SchemaStats = { properties: 0, depth: 0, enums: 0, formats: 0 };
  let parsed: unknown;
  try {
    parsed = JSON.parse(schemaText);
  } catch {
    return stats;
  }
  countProperties(parsed, stats, 0);
  countEnums(parsed, stats);
  countFormats(parsed, stats);
  return stats;
}

function countProperties(node: unknown, stats: SchemaStats, depth: number): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) countProperties(item, stats, depth);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.properties && typeof obj.properties === 'object') {
    const keys = Object.keys(obj.properties as Record<string, unknown>);
    stats.properties += keys.length;
    stats.depth = Math.max(stats.depth, depth);
    for (const value of Object.values(obj.properties as Record<string, unknown>)) {
      countProperties(value, stats, depth + 1);
    }
  }
  if (obj.items) countProperties(obj.items, stats, depth + 1);
}

function countEnums(node: unknown, stats: SchemaStats): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) countEnums(item, stats);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (Array.isArray(obj.enum)) stats.enums += 1;
  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') countEnums(value, stats);
  }
}

export { propertyNameToTitle };
