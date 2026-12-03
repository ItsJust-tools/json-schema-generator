import type { ExportOptions, ExportResult } from '@itsjust/core';
import { sanitizeFilename } from '@itsjust/core';
import { formatExportError, throwIfAborted } from './utils';

/**
 * JSON exporter: exports the generated schema text (the `.schema-output` pane)
 * so a shareable, valid JSON file is produced.
 */
const jsonExporter = {
  format: 'json' as const,
  export: async (element: HTMLElement, options: ExportOptions): Promise<ExportResult> => {
    try {
      throwIfAborted(options.signal);
      const schemaEl = element.querySelector<HTMLElement>('.schema-output');
      const raw = (schemaEl?.textContent ?? '').trim();
      let data = raw;
      try {
        data = JSON.stringify(JSON.parse(raw), null, 2) + '\n';
      } catch {
        // Keep raw text as-is when the pane does not contain valid JSON
        // (e.g. the error message shown for invalid input).
        data = raw;
      }
      return {
        success: true,
        data,
        filename: sanitizeFilename(options.filename ?? 'schema.json'),
        format: 'json' as const,
      };
    } catch (error) {
      return {
        success: false,
        data: null,
        filename: sanitizeFilename(options.filename ?? 'schema.json'),
        format: 'json' as const,
        error: formatExportError(error, 'json'),
      };
    }
  },
};

export default jsonExporter;
