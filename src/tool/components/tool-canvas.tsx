'use client';

interface ToolCanvasProps {
  inputJson: string;
  schema: string;
  isError?: boolean;
  canvasRef?: React.RefObject<HTMLDivElement | null>;
  onInputJsonChange?: (text: string) => void;
}

export function ToolCanvas({
  inputJson,
  schema,
  isError = false,
  canvasRef,
  onInputJsonChange,
}: ToolCanvasProps) {
  return (
    <div ref={canvasRef} className="schema-canvas" role="application" aria-label="Schema canvas">
      <div className="schema-pane schema-pane-input">
        <label className="schema-pane-label" htmlFor="json-input">
          Sample JSON
        </label>
        <textarea
          id="json-input"
          className="schema-textarea"
          value={inputJson}
          onChange={(e) => onInputJsonChange?.(e.target.value)}
          placeholder={'Paste JSON, e.g. {"name": "Ada"}'}
          aria-label="Sample JSON input"
          spellCheck={false}
          data-testid="json-input"
        />
      </div>
      <div className="schema-pane schema-pane-output">
        <span className="schema-pane-label" data-testid="schema-label">
          Generated Schema
        </span>
        <pre
          className={`schema-output${isError ? ' schema-output-error' : ''}`}
          data-testid="schema-output"
          aria-label="Generated JSON Schema"
          role={isError ? 'alert' : undefined}
        >
          {schema || 'Schema appears here as you paste JSON.'}
        </pre>
      </div>
    </div>
  );
}
