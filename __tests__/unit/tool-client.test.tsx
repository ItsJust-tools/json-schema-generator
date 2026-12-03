import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useReducer, useEffect } from 'react';
import { compressToEncodedURIComponent } from 'lz-string';
import ToolClient from '@/app/tool-client';

const listeners: Array<() => void> = [];

const mockToast = vi.fn();
const mockHandleExport = vi.fn();
const mockImport = vi.fn();

const stateRef: { data: Record<string, unknown> } = {
  data: { inputJson: '', schema: '', complexity: 'strict', includeId: true },
};

function flushSync() {
  listeners.forEach((l) => l());
}

const mockSetData = vi.fn((updater: unknown) => {
  const next =
    typeof updater === 'function'
      ? (updater as (p: typeof stateRef.data) => typeof stateRef.data)(stateRef.data)
      : (updater as typeof stateRef.data);
  stateRef.data = { ...next };
  flushSync();
});

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="dynamic-tool-client">dynamic-tool-client</div>,
}));

vi.mock('@itsjust/core', () => ({
  ToolShell: ({ toolbar, sidebar, canvas, statusBar }: Record<string, unknown>) => (
    <div>
      <div data-testid="toolbar-slot">{toolbar as React.ReactNode}</div>
      <div data-testid="sidebar-slot">{sidebar as React.ReactNode}</div>
      <div data-testid="canvas-slot">{canvas as React.ReactNode}</div>
      <div data-testid="statusbar-slot">{statusBar as React.ReactNode}</div>
    </div>
  ),
  ImportExport: ({ onShare }: { onShare?: () => void }) => (
    <button type="button" data-testid="share-btn" onClick={onShare}>
      trigger-share
    </button>
  ),
  useTool: () => {
    const [, force] = useReducer((x: number) => x + 1, 0);
    useEffect(() => {
      listeners.push(force);
      return () => {
        const i = listeners.indexOf(force);
        if (i >= 0) listeners.splice(i, 1);
      };
    }, []);
    return {
      state: {
        data: stateRef.data,
        setData: mockSetData,
        isDirty: false,
        lastSaved: null as string | null,
        canUndo: false,
        canRedo: false,
        undo: vi.fn(),
        redo: vi.fn(),
      },
      toast: mockToast,
      supportedFormats: ['json'],
      handleExport: mockHandleExport,
      importFromFile: mockImport,
      isImporting: false,
      toolbarActions: { canUndo: false, canRedo: false },
    };
  },
}));

vi.mock('@/tool', () => ({
  toolConfig: {
    id: 'json-schema-generator',
    name: 'JSON Schema Generator',
    description: 'Generate a JSON Schema from any JSON sample.',
    version: '1.0.0',
    features: { sidebar: true },
    theme: { brand: 'JSON Schema Generator' },
  },
  templateBaseVersion: '1.1.0',
  jsonSchemaGeneratorTool: {
    serialize: (state: unknown) => JSON.stringify(state),
    deserialize: (parsed: unknown) => {
      const p = parsed as Record<string, unknown>;
      if (typeof p !== 'object' || p === null)
        return { success: false, error: 'Invalid data format' };
      return {
        success: true,
        data: {
          inputJson: typeof p.inputJson === 'string' ? p.inputJson : '',
          schema: typeof p.schema === 'string' ? p.schema : '',
          complexity: p.complexity === 'loose' ? ('loose' as const) : ('strict' as const),
          includeId: typeof p.includeId === 'boolean' ? p.includeId : true,
        },
      };
    },
  },
  defaultSchemaId: () => 'http://localhost:3000/json-schema-generator.json',
  generateSchema: (text: string) => {
    const trimmed = (text ?? '').trim();
    if (!trimmed) throw new Error('Invalid JSON: unable to parse input');
    try {
      JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON: unable to parse input');
    }
    return JSON.stringify({ type: 'object' }, null, 2);
  },
  computeStats: () => ({ properties: 3, depth: 2, enums: 1, formats: 1 }),
  ToolCanvas: ({
    inputJson,
    schema,
    isError,
    onInputJsonChange,
  }: {
    inputJson: string;
    schema: string;
    isError?: boolean;
    onInputJsonChange?: (v: string) => void;
  }) => (
    <div>
      <textarea
        data-testid="json-input"
        value={inputJson}
        onChange={(e) => onInputJsonChange?.(e.target.value)}
      />
      <pre data-testid="schema-output" role={isError ? 'alert' : undefined}>
        {schema || 'Schema appears here as you paste JSON.'}
      </pre>
    </div>
  ),
  ToolToolbar: ({
    onGenerate,
    onCopy,
    onClear,
    canCopy,
  }: {
    onGenerate?: () => void;
    onCopy?: () => void;
    onClear?: () => void;
    canCopy?: boolean;
  }) => (
    <div>
      <button type="button" data-testid="generate-btn" onClick={onGenerate}>
        Generate
      </button>
      <button type="button" data-testid="copy-btn" disabled={!canCopy} onClick={onCopy}>
        Copy
      </button>
      <button type="button" data-testid="clear-btn" onClick={onClear}>
        Clear
      </button>
    </div>
  ),
  ToolSidebar: () => <div data-testid="sidebar-slot-content">sidebar</div>,
}));

function keyDown(target: Element | Window, init: KeyboardEventInit) {
  fireEvent.keyDown(target, init);
}

describe('JSON Schema Generator client behavior', () => {
  let writeTextMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockSetData.mockReset();
    mockToast.mockReset();
    listeners.length = 0;
    stateRef.data = { inputJson: '', schema: '', complexity: 'strict', includeId: true };
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      value: { writeText: writeTextMock },
    });
    Object.defineProperty(navigator, 'share', { writable: true, value: undefined });
    window.history.replaceState(null, '', 'http://localhost:3000/');
  });

  it('generates live while typing valid JSON', async () => {
    render(<ToolClient />);
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    expect(screen.getByTestId('schema-output')).toHaveTextContent('"type": "object"');
  });

  it('shows an error schema for invalid JSON input', async () => {
    render(<ToolClient />);
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{oops' } });
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid JSON');
  });

  it('clears the output when the input becomes empty', async () => {
    render(<ToolClient />);
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    expect(screen.getByTestId('schema-output')).toHaveTextContent('"type": "object"');
    await act(async () => {
      fireEvent.change(input, { target: { value: '' } });
    });
    expect(screen.getByTestId('schema-output')).toHaveTextContent('Schema appears here');
  });

  it('Ctrl+Enter generates the schema', async () => {
    render(<ToolClient />);
    await act(async () => {
      keyDown(window, { key: 'Enter', ctrlKey: true });
    });
    expect(mockToast).toHaveBeenCalledWith('Paste some JSON first', 'error');
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    await act(async () => {
      keyDown(window, { key: 'Enter', ctrlKey: true });
    });
    expect(mockToast).toHaveBeenCalledWith('Schema generated', 'success');
    expect(screen.getByTestId('schema-output')).toHaveTextContent('"type": "object"');
  });

  it('Generate button triggers generation with a toast', async () => {
    render(<ToolClient />);
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    mockToast.mockClear();
    await act(async () => {
      fireEvent.click(screen.getByTestId('generate-btn'));
    });
    expect(mockToast).toHaveBeenCalledWith('Schema generated', 'success');
  });

  it('Ctrl+Shift+C copies the generated schema to the clipboard', async () => {
    render(<ToolClient />);
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    expect(screen.getByTestId('copy-btn')).toBeEnabled();
    await act(async () => {
      keyDown(window, { key: 'C', ctrlKey: true, shiftKey: true });
    });
    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(writeTextMock.mock.calls[0]?.[0] as string)).toEqual({ type: 'object' });
    expect(mockToast).toHaveBeenCalledWith('Schema copied to clipboard', 'success');
  });

  it('Copy button is disabled while no schema exists', () => {
    render(<ToolClient />);
    expect(screen.getByTestId('copy-btn')).toBeDisabled();
  });

  it('Copy via Ctrl+Shift+C shows an error toast when no schema exists yet', async () => {
    render(<ToolClient />);
    await act(async () => {
      keyDown(window, { key: 'C', ctrlKey: true, shiftKey: true });
    });
    expect(mockToast).toHaveBeenCalledWith(
      'Nothing to copy yet — generate a schema first',
      'error'
    );
    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it('Ctrl+Shift+L clears the input and output', async () => {
    render(<ToolClient />);
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    await act(async () => {
      keyDown(window, { key: 'L', ctrlKey: true, shiftKey: true });
    });
    expect(input).toHaveValue('');
    expect(screen.getByTestId('schema-output')).toHaveTextContent('Schema appears here');
    expect(mockToast).toHaveBeenCalledWith('Input cleared', 'success');
  });

  it('Clear button is a no-op toast when input is already empty', async () => {
    render(<ToolClient />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('clear-btn'));
    });
    expect(mockToast).toHaveBeenCalledWith('Input is already empty', 'error');
  });

  it('status bar shows live stats once a schema exists', async () => {
    render(<ToolClient />);
    const statusbar = screen.getByTestId('statusbar-slot');
    expect(statusbar).toHaveTextContent('Paste JSON to begin');
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    expect(statusbar).toHaveTextContent('3 props · depth 2 · 1 enums · 1 formats');
  });

  it('loads state from a shared URL on mount', async () => {
    const payload = {
      inputJson: '{"b": 2}',
      schema: '{"type":"object"}',
      complexity: 'loose',
      includeId: false,
    };
    const encoded = compressToEncodedURIComponent(JSON.stringify(payload));
    window.history.replaceState(null, '', `http://localhost:3000/?state=${encoded}&tool=x`);
    render(<ToolClient />);
    expect(mockSetData).toHaveBeenCalledWith({
      inputJson: '{"b": 2}',
      schema: '{"type":"object"}',
      complexity: 'loose',
      includeId: false,
    });
    expect(mockToast).toHaveBeenCalledWith('Loaded state from shared URL', 'success');
  });

  it('shows an error toast for a malformed shared URL', () => {
    window.history.replaceState(null, '', 'http://localhost:3000/?state=!!!not-valid-base64!!!');
    render(<ToolClient />);
    expect(mockToast).toHaveBeenCalledWith(expect.any(String), 'error');
  });

  it('share flow writes the share URL to the clipboard', async () => {
    render(<ToolClient />);
    const input = screen.getByTestId('json-input');
    await act(async () => {
      fireEvent.change(input, { target: { value: '{"a": 1}' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-btn'));
    });
    expect(writeTextMock).toHaveBeenCalled();
    const url = new URL((writeTextMock.mock.calls[0]?.[0] as string) ?? 'http://localhost/');
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.get('tool')).toBe('json-schema-generator');
    expect(mockToast).toHaveBeenCalledWith('Share URL copied to clipboard', 'success');
  });
});
