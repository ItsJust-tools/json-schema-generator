'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolShell, useTool, ImportExport } from '@itsjust/core';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import {
  toolConfig,
  templateBaseVersion,
  jsonSchemaGeneratorTool,
  generateSchema,
  computeStats,
  defaultSchemaId,
  ToolCanvas,
  ToolToolbar,
  ToolSidebar,
} from '@/tool';
import type { SchemaStats } from '@/tool';

const EMPTY_STATS: SchemaStats = { properties: 0, depth: 0, enums: 0, formats: 0 };

function errorSchema(message: string): string {
  return JSON.stringify({ error: message }, null, 2);
}

function isErrorSchema(schemaText: string): boolean {
  try {
    const parsed = JSON.parse(schemaText) as { error?: unknown };
    return typeof parsed?.error === 'string';
  } catch {
    return false;
  }
}

export default function ToolClient() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const tool = useTool(jsonSchemaGeneratorTool, canvasRef);
  const setToolData = tool.state.setData;
  const showToast = tool.toast;
  const [isSharing, setIsSharing] = useState(false);
  const hasLoadedSharedState = useRef(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(
    () => typeof window === 'undefined' || window.innerWidth > 768
  );

  const inputJson = tool.state.data.inputJson ?? '';
  const schema = tool.state.data.schema ?? '';
  const complexity = tool.state.data.complexity ?? 'strict';
  const includeId = tool.state.data.includeId ?? true;
  const hasSchema = schema.length > 0 && !isErrorSchema(schema);

  const title = tool.state.data.title?.trim() || toolConfig.name;
  const [isEditingBrand, setIsEditingBrand] = useState(false);
  const [editValue, setEditValue] = useState(title);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    if (hasLoadedSharedState.current) return;
    hasLoadedSharedState.current = true;
    const params = new URLSearchParams(window.location.search);
    const encodedState = params.get('state');
    if (!encodedState) return;
    try {
      const serialized = decompressFromEncodedURIComponent(encodedState);
      if (!serialized) throw new Error('Invalid shared URL');
      const parsed: unknown = JSON.parse(serialized);
      const deserialized = jsonSchemaGeneratorTool.deserialize(parsed);
      if (!deserialized.success) throw new Error(deserialized.error);
      setToolData(deserialized.data);
      showToast('Loaded state from shared URL', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load shared URL';
      showToast(message, 'error');
    }
  }, [setToolData, showToast]);

  const handleInputJsonChange = useCallback(
    (text: string) => {
      setToolData((prev) => ({ ...prev, inputJson: text }));
    },
    [setToolData]
  );

  // Live generation: re-generate whenever the input or options change.
  const lastInputRef = useRef('');
  const regenerate = useCallback(() => {
    const current = inputJson;
    if (!current.trim()) {
      if (lastInputRef.current !== '') setToolData((prev) => ({ ...prev, schema: '' }));
      lastInputRef.current = '';
      return;
    }
    try {
      const generated = generateSchema(current, {
        complexity,
        schemaId: includeId ? defaultSchemaId() : undefined,
      });
      if (generated !== schema) setToolData((prev) => ({ ...prev, schema: generated }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate schema';
      const rendered = errorSchema(message);
      if (rendered !== schema) setToolData((prev) => ({ ...prev, schema: rendered }));
    }
    lastInputRef.current = current;
  }, [inputJson, complexity, includeId, schema, setToolData]);

  useEffect(() => {
    regenerate();
  }, [regenerate]);

  const handleGenerate = useCallback(() => {
    if (!inputJson.trim()) {
      showToast('Paste some JSON first', 'error');
      return;
    }
    regenerate();
    if (!isErrorSchema(schema)) showToast('Schema generated', 'success');
  }, [inputJson, regenerate, schema, showToast]);

  const handleCopySchema = useCallback(async () => {
    if (!hasSchema) {
      showToast('Nothing to copy yet — generate a schema first', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(schema);
      showToast('Schema copied to clipboard', 'success');
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = schema;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const success = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (success) showToast('Schema copied to clipboard', 'success');
        else throw new Error('Clipboard denied');
      } catch {
        showToast('Copy failed — clipboard access denied', 'error');
      }
    }
  }, [hasSchema, schema, showToast]);

  const handleClear = useCallback(() => {
    if (!inputJson) {
      showToast('Input is already empty', 'error');
      return;
    }
    setToolData((prev) => ({ ...prev, inputJson: '', schema: '' }));
    lastInputRef.current = '';
    showToast('Input cleared', 'success');
  }, [inputJson, setToolData, showToast]);

  const handlePreset = useCallback(
    (json: string) => {
      setToolData((prev) => ({ ...prev, inputJson: json }));
    },
    [setToolData]
  );

  const handleComplexityChange = useCallback(
    (value: 'strict' | 'loose') => {
      setToolData((prev) => ({ ...prev, complexity: value }));
    },
    [setToolData]
  );

  const handleIncludeIdChange = useCallback(
    (value: boolean) => {
      setToolData((prev) => ({ ...prev, includeId: value }));
    },
    [setToolData]
  );

  const schemaStats = useMemo<SchemaStats>(
    () => (hasSchema ? computeStats(schema) : EMPTY_STATS),
    [hasSchema, schema]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleGenerate();
      } else if (e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void handleCopySchema();
      } else if (e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleGenerate, handleCopySchema, handleClear]);

  const handleShare = useCallback(async () => {
    setIsSharing(true);
    try {
      const serialized = jsonSchemaGeneratorTool.serialize(tool.state.data);
      const encodedState = compressToEncodedURIComponent(serialized);
      if (!encodedState) throw new Error('Failed to encode state for URL');
      const url = new URL(window.location.href);
      url.searchParams.set('state', encodedState);
      url.searchParams.set('tool', toolConfig.id);
      window.history.replaceState(null, '', url.toString());

      const shareUrl = url.toString();
      if (navigator.share) {
        try {
          await navigator.share({ title, url: shareUrl });
          showToast('Shared URL ready', 'success');
          return;
        } catch (error) {
          // AbortError means the user cancelled the native share sheet — expected
          // user action, suppress it.
          const isAbort =
            typeof error === 'object' &&
            error !== null &&
            'name' in error &&
            (error as { name?: unknown }).name === 'AbortError';
          if (isAbort) return;
        }
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Share URL copied to clipboard', 'success');
      } catch {
        throw new Error('Clipboard access denied or not supported');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create share URL';
      showToast(message, 'error');
    } finally {
      setIsSharing(false);
    }
  }, [showToast, tool.state.data, title]);

  const toolbarActions = useMemo(
    () => ({
      ...tool.toolbarActions,
      onGenerate: handleGenerate,
      onBrandClick: () => {
        setEditValue(title);
        setIsEditingBrand(true);
      },
      isBrandEditing: isEditingBrand,
      brandValue: isEditingBrand ? editValue : title,
      onBrandChange: (value: string) => setEditValue(value),
      onBrandCommit: () => {
        const trimmed = editValue.trim();
        setToolData((prev) => ({ ...prev, title: trimmed || undefined }));
        setIsEditingBrand(false);
      },
      onBrandCancel: () => {
        setEditValue(title);
        setIsEditingBrand(false);
      },
    }),
    [tool.toolbarActions, isEditingBrand, editValue, title, setToolData, handleGenerate]
  );

  const toolbarContent = (
    <>
      <ToolToolbar
        onGenerate={handleGenerate}
        onCopy={handleCopySchema}
        onClear={handleClear}
        canCopy={hasSchema}
      />
      <ImportExport
        formats={tool.supportedFormats}
        onExport={tool.handleExport}
        onImport={tool.importFromFile}
        isImporting={tool.isImporting}
        onShare={handleShare}
        isSharing={isSharing}
      />
    </>
  );

  const sidebarContent = (
    <ToolSidebar
      inputLength={inputJson.length}
      schemaStats={schemaStats}
      complexity={complexity}
      includeId={includeId}
      onComplexityChange={handleComplexityChange}
      onIncludeIdChange={handleIncludeIdChange}
      onPreset={handlePreset}
    />
  );

  const canvasContent = (
    <ToolCanvas
      canvasRef={canvasRef}
      inputJson={inputJson}
      schema={schema}
      isError={isErrorSchema(schema)}
      onInputJsonChange={handleInputJsonChange}
    />
  );

  const statusBarContent = (
    <>
      <span
        className={`status-slot status-slot-state ${tool.state.isDirty ? 'status-unsaved' : 'status-saved'}`}
      >
        {tool.state.isDirty ? (
          <>
            <span className="status-saving-dot" />
            Unsaved
          </>
        ) : tool.state.lastSaved ? (
          <>Saved {tool.state.lastSaved}</>
        ) : (
          'Ready'
        )}
      </span>
      <span className="status-slot status-slot-stats">
        {hasSchema
          ? `${schemaStats.properties} props · depth ${schemaStats.depth} · ${schemaStats.enums} enums · ${schemaStats.formats} formats`
          : 'Paste JSON to begin'}
      </span>
      <span className="status-slot status-slot-tool-version">Tool v{toolConfig.version}</span>
      <span className="status-slot status-slot-template-version">
        Template v{templateBaseVersion}
      </span>
    </>
  );

  return (
    <ToolShell
      config={toolConfig}
      actions={toolbarActions}
      sidebarOpen={sidebarOpen}
      onSidebarChange={setSidebarOpen}
      toolbar={toolbarContent}
      sidebar={sidebarContent}
      canvas={canvasContent}
      statusBar={statusBarContent}
    />
  );
}
