/**
 * JSON Schema Generator tool state.
 * @property inputJson - The sample JSON text provided by the user
 * @property schema - The generated JSON Schema (pretty-printed); '' until the first valid input
 * @property title - Human-readable title for the schema (optional, editable in the toolbar)
 * @property complexity - Schema complexity knob (strict adds constraints, loose keeps it simple)
 * @property includeId - Whether a $schema/$id header is included in the output
 */
export interface JsonSchemaGeneratorState {
  inputJson: string;
  schema: string;
  title?: string;
  complexity?: 'strict' | 'loose';
  includeId?: boolean;
}

/** Built-in sample presets shown in the sidebar. */
export interface SchemaPreset {
  id: string;
  label: string;
  json: string;
}
