'use client';

interface ToolToolbarProps {
  onGenerate?: () => void;
  onCopy?: () => void;
  onClear?: () => void;
  canCopy?: boolean;
}

export function ToolToolbar({ onGenerate, onCopy, onClear, canCopy = false }: ToolToolbarProps) {
  return (
    <div className="schema-toolbar">
      <button
        type="button"
        className="toolbar-btn"
        onClick={onGenerate}
        aria-label="Generate schema (Ctrl+Enter)"
        title="Generate schema (Ctrl+Enter)"
        data-testid="generate-btn"
      >
        Generate
      </button>
      <button
        type="button"
        className="toolbar-btn"
        onClick={onCopy}
        disabled={!canCopy}
        aria-label="Copy schema (Ctrl+Shift+C)"
        title="Copy schema (Ctrl+Shift+C)"
        data-testid="copy-btn"
      >
        Copy
      </button>
      <button
        type="button"
        className="toolbar-btn"
        onClick={onClear}
        aria-label="Clear input (Ctrl+Shift+L)"
        title="Clear input (Ctrl+Shift+L)"
        data-testid="clear-btn"
      >
        Clear
      </button>
    </div>
  );
}
