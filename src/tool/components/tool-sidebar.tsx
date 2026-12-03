'use client';

import type { SchemaPreset } from '../types';
import { PRESETS } from '../schema-generator';
import type { SchemaStats } from '../schema-generator';

interface ToolSidebarProps {
  inputLength: number;
  schemaStats: SchemaStats;
  complexity: 'strict' | 'loose';
  includeId: boolean;
  onComplexityChange?: (value: 'strict' | 'loose') => void;
  onIncludeIdChange?: (value: boolean) => void;
  onPreset?: (json: string) => void;
}

export function ToolSidebar({
  inputLength,
  schemaStats,
  complexity,
  includeId,
  onComplexityChange,
  onIncludeIdChange,
  onPreset,
}: ToolSidebarProps) {
  const presets: SchemaPreset[] = PRESETS;
  return (
    <div className="schema-sidebar">
      <div className="sidebar-section">
        <h3>Schema Stats</h3>
        <dl className="stats-list">
          <div className="stat-row">
            <dt>Input characters</dt>
            <dd>{inputLength.toLocaleString()}</dd>
          </div>
          <div className="stat-row">
            <dt>Properties</dt>
            <dd>{schemaStats.properties.toLocaleString()}</dd>
          </div>
          <div className="stat-row">
            <dt>Max depth</dt>
            <dd>{schemaStats.depth}</dd>
          </div>
          <div className="stat-row">
            <dt>Enums detected</dt>
            <dd>{schemaStats.enums}</dd>
          </div>
          <div className="stat-row">
            <dt>Format hints</dt>
            <dd>{schemaStats.formats}</dd>
          </div>
        </dl>
      </div>

      <div className="sidebar-section">
        <h3>Options</h3>
        <div className="sidebar-option">
          <label htmlFor="complexity-select">Complexity</label>
          <select
            id="complexity-select"
            className="sidebar-select"
            value={complexity}
            onChange={(e) => onComplexityChange?.(e.target.value === 'loose' ? 'loose' : 'strict')}
            aria-label="Schema complexity"
            data-testid="complexity-select"
          >
            <option value="strict">Strict (constraints &amp; enums)</option>
            <option value="loose">Loose (types only)</option>
          </select>
        </div>
        <div className="sidebar-option">
          <label htmlFor="include-id-toggle" className="sidebar-checkbox-label">
            <input
              id="include-id-toggle"
              type="checkbox"
              className="sidebar-checkbox"
              checked={includeId}
              onChange={(e) => onIncludeIdChange?.(e.target.checked)}
              aria-label="Include $schema and $id header"
              data-testid="include-id-toggle"
            />
            Include $schema/$id header
          </label>
        </div>
      </div>

      <div className="sidebar-section">
        <h3>Samples</h3>
        <div className="preset-list">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="preset-btn"
              onClick={() => onPreset?.(preset.json)}
              aria-label={`Load sample: ${preset.label}`}
              title={preset.label}
              data-testid={`preset-${preset.id}`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
