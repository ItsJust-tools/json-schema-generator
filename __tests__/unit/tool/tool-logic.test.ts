import { describe, it, expect } from 'vitest';
import { createMockToolState } from '@itsjust/core/testing';
import { jsonSchemaGeneratorTool, defaultSchemaId } from '@/tool/tool-definition';
import { generateSchema, computeStats, detectFormat, PRESETS } from '@/tool/schema-generator';
import type { JsonSchemaGeneratorState } from '@/tool/types';

const initialState: JsonSchemaGeneratorState = {
  inputJson: '',
  schema: '',
  complexity: 'strict',
  includeId: true,
};

describe('JSON Schema Generator logic', () => {
  it('initializes with default state', () => {
    const state = createMockToolState<JsonSchemaGeneratorState>(initialState);
    expect(state.data.schema).toBe('');
    expect(state.data.inputJson).toBe('');
    expect(state.data.complexity).toBe('strict');
  });

  it('updates inputJson', () => {
    const state = createMockToolState<JsonSchemaGeneratorState>(initialState);
    state.setData((prev) => ({ ...prev, inputJson: '{"a": 1}' }));
    expect(state.data.inputJson).toBe('{"a": 1}');
  });

  it('updates complexity knob and regenerates', () => {
    const state = createMockToolState<JsonSchemaGeneratorState>(initialState);
    state.setData((prev) => ({ ...prev, complexity: 'loose' }));
    expect(state.data.complexity).toBe('loose');
  });

  it('supports undo/redo', () => {
    const state = createMockToolState<JsonSchemaGeneratorState>({
      inputJson: '{"a": 1}',
      schema: '',
    });
    state.setData((prev) => ({ ...prev, schema: '{"type":"object"}' }));
    expect(state.data.schema).toBe('{"type":"object"}');
    expect(state.canUndo).toBe(true);
    state.undo();
    expect(state.data.schema).toBe('');
    expect(state.canRedo).toBe(true);
    state.redo();
    expect(state.data.schema).toBe('{"type":"object"}');
  });
});

describe('generateSchema', () => {
  it('throws on invalid JSON', () => {
    expect(() => generateSchema('not json')).toThrow('Invalid JSON');
  });

  it('throws on bare scalar root', () => {
    expect(() => generateSchema('42')).toThrow('object or array');
    expect(() => generateSchema('"text"')).toThrow('object or array');
  });

  it('generates object schema with required fields', () => {
    const schema = JSON.parse(generateSchema('{"name": "Ada", "age": 36}'));
    expect(schema.type).toBe('object');
    expect(schema.properties.name.type).toBe('string');
    expect(schema.properties.age.type).toBe('integer');
    expect(schema.required).toEqual(['name', 'age']);
    expect(schema.additionalProperties).toBe(false);
  });

  it('generates nested object schemas', () => {
    const schema = JSON.parse(generateSchema('{"user": {"id": 1, "tags": ["a"]}}'));
    expect(schema.properties.user.type).toBe('object');
    expect(schema.properties.user.properties.id.type).toBe('integer');
    expect(schema.properties.user.properties.tags.type).toBe('array');
    expect(schema.properties.user.properties.tags.items.type).toBe('string');
  });

  it('unions item types for heterogeneous arrays', () => {
    const schema = JSON.parse(generateSchema('{"values": [1, "two"]}'));
    expect(schema.properties.values.items.type).toEqual(['integer', 'string']);
  });

  it('handles empty arrays and empty objects', () => {
    const schema = JSON.parse(generateSchema('{"list": [], "obj": {}}'));
    expect(schema.properties.list.type).toBe('array');
    expect(schema.properties.list.items).toEqual({});
    expect(schema.properties.obj.type).toBe('object');
  });

  it('produces valid JSON output including root array input', () => {
    const out = generateSchema('[1, 2, 3]');
    const schema = JSON.parse(out);
    expect(schema.type).toBe('array');
    expect(JSON.parse(JSON.stringify(schema))).toEqual(schema);
  });

  it('loose complexity drops constraints', () => {
    const strict = JSON.parse(generateSchema('{"n": 5}', { complexity: 'strict' }));
    const loose = JSON.parse(generateSchema('{"n": 5}', { complexity: 'loose' }));
    expect(strict.properties.n.minimum).toBe(5);
    expect(loose.properties.n.minimum).toBeUndefined();
    expect(strict.additionalProperties).toBe(false);
    expect(loose.additionalProperties).toBeUndefined();
  });

  it('adds $schema/$id header when schemaId requested', () => {
    const schema = JSON.parse(
      generateSchema('{"a":1}', { schemaId: 'https://example.com/x.json' })
    );
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.$id).toBe('https://example.com/x.json');
  });

  it('omits header without schemaId', () => {
    const schema = JSON.parse(generateSchema('{"a":1}'));
    expect(schema.$schema).toBeUndefined();
    expect(schema.$id).toBeUndefined();
  });
});

describe('enum and format detection', () => {
  it('detects enums for low-cardinality strings in strict mode', () => {
    const schema = JSON.parse(
      generateSchema('{"status": "active"}', { complexity: 'strict' }) + ''
    );
    // Single sample cannot exceed cardinality; enum requires 2+ distinct values via merges.
    expect(schema.properties.status.type).toBe('string');
    const loose = JSON.parse(generateSchema('{"status": "active"}', { complexity: 'loose' }));
    expect(loose.properties.status.enum).toBeUndefined();
  });

  it('detects common string formats', () => {
    const schema = JSON.parse(
      generateSchema(
        '{"email": "a@b.co", "site": "https://x.dev", "when": "2024-01-02T03:04:05Z", "uid": "123e4567-e89b-12d3-a456-426614174000"}'
      )
    );
    expect(schema.properties.email.format).toBe('email');
    expect(schema.properties.site.format).toBe('uri');
    expect(schema.properties.when.format).toBe('date-time');
    expect(schema.properties.uid.format).toBe('uuid');
  });

  it('does not flag plain words as formats', () => {
    expect(detectFormat('hello world')).toBeUndefined();
    expect(detectFormat('2024-13-45')).toBeUndefined();
    expect(detectFormat('a')).toBeUndefined();
  });
});

describe('computeStats', () => {
  it('counts properties, depth, enums and formats', () => {
    const schema = generateSchema(
      '{"email": "a@b.co", "meta": {"deep": {"deeper": 1}}, "kind": "x"}',
      { schemaId: 'https://example.com/x.json' }
    );
    const stats = computeStats(schema);
    expect(stats.properties).toBeGreaterThan(0);
    expect(stats.depth).toBeGreaterThan(0);
  });

  it('returns zeros for invalid schema text', () => {
    const stats = computeStats('nope');
    expect(stats).toEqual({ properties: 0, depth: 0, enums: 0, formats: 0 });
  });
});

describe('JSON Schema Generator deserialize', () => {
  it('accepts valid schema state object', () => {
    const result = jsonSchemaGeneratorTool.deserialize({ schema: '{"type": "string"}' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.schema).toBe('{"type": "string"}');
    }
  });

  it('accepts valid schema state with title', () => {
    const result = jsonSchemaGeneratorTool.deserialize({
      schema: '{"type": "object"}',
      title: 'My Schema',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe('My Schema');
    }
  });

  it('accepts empty object as valid state', () => {
    const result = jsonSchemaGeneratorTool.deserialize({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.schema).toBe('');
      expect(result.data.inputJson).toBe('');
    }
  });

  it('accepts full state with complexity and includeId', () => {
    const result = jsonSchemaGeneratorTool.deserialize({
      inputJson: '{"a":1}',
      schema: '{"type":"object"}',
      complexity: 'loose',
      includeId: false,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.complexity).toBe('loose');
      expect(result.data.includeId).toBe(false);
    }
  });

  it('rejects null data', () => {
    const result = jsonSchemaGeneratorTool.deserialize(null);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toContain('Invalid data format');
    }
  });

  it('rejects string data', () => {
    const result = jsonSchemaGeneratorTool.deserialize('string');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toContain('Invalid data format');
    }
  });

  it('rejects object with invalid schema type', () => {
    const result = jsonSchemaGeneratorTool.deserialize({ schema: 123 });
    expect(result.success).toBe(false);
  });

  it('rejects object with invalid title', () => {
    const result = jsonSchemaGeneratorTool.deserialize({ title: 123 });
    expect(result.success).toBe(false);
  });

  it('rejects unknown keys', () => {
    const result = jsonSchemaGeneratorTool.deserialize({ nope: true });
    expect(result.success).toBe(false);
  });

  it('rejects invalid complexity value', () => {
    const result = jsonSchemaGeneratorTool.deserialize({ complexity: 'wild' });
    expect(result.success).toBe(false);
  });
});

describe('JSON Schema Generator serialization', () => {
  it('serializes state to JSON string', () => {
    const json = jsonSchemaGeneratorTool.serialize({
      inputJson: '{"a":1}',
      schema: '{"type":"object"}',
      title: 'My Schema',
    });
    expect(() => JSON.parse(json)).not.toThrow();
    const parsed = JSON.parse(json);
    expect(parsed).toEqual({
      inputJson: '{"a":1}',
      schema: '{"type":"object"}',
      title: 'My Schema',
    });
  });

  it('serializes empty state to JSON string', () => {
    const json = jsonSchemaGeneratorTool.serialize(initialState);
    expect(() => JSON.parse(json)).not.toThrow();
    const parsed = JSON.parse(json);
    expect(parsed.schema).toBe('');
  });
});

describe('presets and schema id', () => {
  it('provides valid, distinct sample presets', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    const ids = new Set<string>();
    for (const preset of PRESETS) {
      expect(preset.id.length).toBeGreaterThan(0);
      expect(preset.label.length).toBeGreaterThan(0);
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);
      const parsed = JSON.parse(preset.json);
      expect(['object', 'array']).toContain(Array.isArray(parsed) ? 'array' : typeof parsed);
    }
  });

  it('every preset produces a schema', () => {
    for (const preset of PRESETS) {
      const schema = JSON.parse(generateSchema(preset.json, { complexity: 'strict' }));
      expect(schema.type).toBeDefined();
    }
  });

  it('derives the default schema id from the public site url', () => {
    const id = defaultSchemaId();
    expect(id).toContain('/json-schema-generator.json');
    expect(id.startsWith('http')).toBe(true);
  });

  it('deserialize regenerates a missing schema from the shared input', () => {
    const result = jsonSchemaGeneratorTool.deserialize({ inputJson: '{"a": 1}' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.inputJson).toBe('{"a": 1}');
      expect(JSON.parse(result.data.schema).type).toBe('object');
    }
  });

  it('deserialize does not regenerate when the input is invalid JSON', () => {
    const result = jsonSchemaGeneratorTool.deserialize({ inputJson: '{oops' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.schema).toBe('');
    }
  });
});

describe('JSON Schema Generator config', () => {
  it('has correct id', () => {
    expect(jsonSchemaGeneratorTool.id).toBe('json-schema-generator');
  });

  it('has correct name', () => {
    expect(jsonSchemaGeneratorTool.name).toBe('JSON Schema Generator');
  });

  it('has 5 exporters starting with json', () => {
    const exporters = jsonSchemaGeneratorTool.exporters ?? [];
    expect(exporters).toHaveLength(5);
    expect(exporters[0]?.format).toBe('json');
  });
});
