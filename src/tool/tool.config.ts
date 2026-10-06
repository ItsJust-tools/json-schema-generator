import type { ToolConfig } from '@itsjust/core';
import packageJson from '../../package.json';

/** The version of the template package this tool was built from. */
export const templateBaseVersion = packageJson.version;

/**
 * Configuration for the JSON Schema Generator tool.
 */
const toolConfig = {
  id: 'json-schema-generator',
  name: 'JSON Schema Generator',
  description: 'Generate JSON Schema from sample JSON objects instantly.',
  version: '1.0.0',
  exportFormats: ['json'],
  features: {
    export: true,
    autoSave: true,
    undoRedo: true,
    sidebar: true,
    statusBar: true,
    darkMode: true,
  },
  theme: {
    accent: '#3b82f6',
    accentHover: '#2563eb',
    accentSubtle: 'rgba(59, 130, 246, 0.08)',
    brand: 'JSON Schema Generator',
    icon: '\u{1F4C4}' /* 📄 */,
  },
  shortcuts: [
    {
      title: 'JSON Schema Generator',
      shortcuts: [
        {
          keys: 'Ctrl+Enter',
          label: 'Generate Schema',
          description: 'generate JSON schema from input',
        },
        {
          keys: 'Ctrl+Shift+C',
          label: 'Copy Schema',
          description: 'copy generated schema to clipboard',
        },
        { keys: 'Ctrl+Shift+L', label: 'Clear Input', description: 'clear input field' },
        { keys: 'Ctrl+Shift+S', label: 'Swap Panes', description: 'swap input and output panes' },
        { keys: 'Ctrl+Z', label: 'Undo', description: 'undo the last change' },
        {
          keys: 'Ctrl+Shift+Z',
          label: 'Redo',
          description: 'redo a previously undone change',
        },
      ],
    },
  ],
} satisfies ToolConfig;

export default toolConfig;