import type { Tool } from '@itsjust/core';
import toolConfig from './tool.config';
import { generateSchema } from './schema-generator';
import { getPublicSiteUrl } from './template-metadata';
import type { JsonSchemaGeneratorState } from './types';

const COMPLEXITIES = ['strict', 'loose'] as const;

/** Default $id used when the "include $schema/$id header" option is enabled. */
export function defaultSchemaId(): string {
  return `${getPublicSiteUrl().replace(/\/$/, '')}/${toolConfig.id}.json`;
}

function isJsonSchemaState(value: unknown): value is Partial<JsonSchemaGeneratorState> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as { [key: string]: unknown };
  for (const key of Object.keys(v)) {
    if (!['schema', 'title', 'inputJson', 'complexity', 'includeId'].includes(key)) return false;
  }
  if (v.schema !== undefined && typeof v.schema !== 'string') return false;
  if (v.title !== undefined && typeof v.title !== 'string') return false;
  if (v.inputJson !== undefined && typeof v.inputJson !== 'string') return false;
  if (
    v.complexity !== undefined &&
    !(
      typeof v.complexity === 'string' && (COMPLEXITIES as readonly string[]).includes(v.complexity)
    )
  ) {
    return false;
  }
  if (v.includeId !== undefined && typeof v.includeId !== 'boolean') return false;
  return true;
}

export const jsonSchemaGeneratorTool: Tool<JsonSchemaGeneratorState> = {
  id: toolConfig.id,
  name: toolConfig.name,
  version: toolConfig.version,
  config: toolConfig,
  initialState: {
    inputJson: '',
    schema: '',
    complexity: 'strict',
    includeId: true,
  },
  serialize: (state) => JSON.stringify(state, null, 2),
  deserialize: (data) => {
    if (!isJsonSchemaState(data)) {
      return {
        success: false,
        error:
          'Invalid data format: expected { inputJson?: string, schema?: string, title?: string, complexity?: "strict"|"loose", includeId?: boolean }',
      };
    }
    const inputJson = data.inputJson ?? '';
    let schema = data.schema ?? '';
    // Regenerate from input when a shared/imported payload has no (or a stale) schema.
    if (!schema && inputJson) {
      try {
        schema = generateSchema(inputJson, {
          complexity: data.complexity ?? 'strict',
          schemaId: (data.includeId ?? true) ? defaultSchemaId() : undefined,
        });
      } catch {
        schema = '';
      }
    }
    const next: JsonSchemaGeneratorState = { inputJson, schema };
    if (typeof data.title === 'string' && data.title.trim()) next.title = data.title.trim();
    if (data.complexity) next.complexity = data.complexity;
    if (typeof data.includeId === 'boolean') next.includeId = data.includeId;
    return { success: true, data: next };
  },
  exporters: [
    { format: 'json', loader: () => import('./exporters/json') },
    { format: 'png', loader: () => import('./exporters/png') },
    { format: 'jpeg', loader: () => import('./exporters/jpeg') },
    { format: 'webp', loader: () => import('./exporters/webp') },
    { format: 'pdf', loader: () => import('./exporters/pdf') },
  ],
};
