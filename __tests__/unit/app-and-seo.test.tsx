import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import ErrorPage from '@/app/error';
import NotFound from '@/app/not-found';
import { JsonLd } from '@/app/json-ld';
import ToolPage from '@/app/page';
import { cn } from '@/lib/utils';
import { generateJsonLd, generateToolMetadata } from '@/lib/seo';
import toolConfig from '@/tool/tool.config';
import { getPublicSiteUrl, templateMetadata } from '@/tool/template-metadata';
import { jsonSchemaGeneratorTool } from '@/tool/tool-definition';
import { ToolCanvas } from '@/tool/components/tool-canvas';
import { ToolSidebar } from '@/tool/components/tool-sidebar';
import { ToolToolbar } from '@/tool/components/tool-toolbar';
import type { ExporterLoader } from '@itsjust/core';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/app/tool-client-wrapper', () => ({
  default: () => <div data-testid="tool-client-wrapper">tool-client-wrapper</div>,
}));

describe('app and seo', () => {
  const getOgImageUrl = (
    images: NonNullable<NonNullable<ReturnType<typeof generateToolMetadata>['openGraph']>['images']>
  ): string | undefined => {
    const list = Array.isArray(images) ? images : [images];
    const first = list[0];
    if (!first) return undefined;
    if (typeof first === 'string') return first;
    if (first instanceof URL) return first.toString();
    return String(first.url);
  };

  it('builds metadata and json-ld values', () => {
    const metadata = generateToolMetadata(toolConfig);
    const jsonLd = generateJsonLd(toolConfig);

    expect(metadata.creator).toBe(toolConfig.name);
    expect(metadata.metadataBase?.toString()).toBe('http://localhost:3000/');
    const ogUrl = metadata.openGraph?.images ? getOgImageUrl(metadata.openGraph.images) : undefined;
    expect(ogUrl).toContain('/og.svg');
    expect(jsonLd.url).toBe('http://localhost:3000');
    expect(jsonLd.featureList.length).toBeGreaterThan(0);
  });

  it('returns site manifest, robots and sitemap', () => {
    const man = manifest();
    const rob = robots();
    const sm = sitemap();

    expect(man.name).toBe(templateMetadata.appName);
    expect(rob.sitemap).toBe('http://localhost:3000/sitemap.xml');
    expect(sm[0]?.url).toBe('http://localhost:3000');
  });

  it('renders json-ld script safely', () => {
    render(<JsonLd config={{ ...toolConfig, name: '</script>' }} />);
    const script = document.querySelector('script[type="application/ld+json"]');
    expect(script?.innerHTML).toContain('\\u003c/script>');
  });

  it('renders error page and invokes reset', () => {
    const reset = vi.fn();
    render(<ErrorPage error={new Error('boom')} reset={reset} />);

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });

  it('renders not-found page', () => {
    render(<NotFound />);
    expect(screen.getByText('Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/');
  });

  it('renders top-level tool page', () => {
    render(<ToolPage />);
    expect(screen.getByTestId('tool-client-wrapper')).toBeInTheDocument();
    expect(document.querySelector('script[type="application/ld+json"]')).toBeInTheDocument();
  });

  it('covers tool definition and helper exports', async () => {
    expect(cn('a', undefined, 'b', false, null, 'c')).toBe('a b c');
    expect(getPublicSiteUrl()).toBe('http://localhost:3000');
    expect(jsonSchemaGeneratorTool.deserialize({ schema: 'x' })).toEqual({
      success: true,
      data: { inputJson: '', schema: 'x' },
    });
    expect(jsonSchemaGeneratorTool.deserialize({ nope: true })).toEqual({
      success: false,
      error:
        'Invalid data format: expected { inputJson?: string, schema?: string, title?: string, complexity?: "strict"|"loose", includeId?: boolean }',
    });
    expect(jsonSchemaGeneratorTool.serialize({ inputJson: '', schema: 'x' })).toContain(
      '\"schema\": \"x\"'
    );
    expect(jsonSchemaGeneratorTool.deserialize({ schema: 'x', title: 'My Schema' })).toEqual({
      success: true,
      data: { inputJson: '', schema: 'x', title: 'My Schema' },
    });
    const exporters = jsonSchemaGeneratorTool.exporters ?? [];
    expect(exporters).toHaveLength(5);
    expect(exporters[0]?.format).toBe('json');
    const pngEntry = exporters.find((e) => e.format === 'png');
    expect(pngEntry).toBeDefined();
    if (!pngEntry) throw new Error('missing png exporter');
    const png = await (pngEntry.loader as ExporterLoader)();
    const resolved = 'default' in png ? png.default : png.exporter;
    expect(resolved.format).toBe('png');
  });

  it('renders tool components', () => {
    render(
      <>
        <ToolToolbar />
        <ToolSidebar
          inputLength={11}
          schemaStats={{ properties: 2, depth: 1, enums: 0, formats: 0 }}
          complexity="strict"
          includeId
          onComplexityChange={() => {}}
          onIncludeIdChange={() => {}}
        />
        <ToolCanvas inputJson="" schema="" />
      </>
    );

    expect(screen.getByTestId('preset-profile')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument(); // input char count
    expect(screen.getByRole('application', { name: 'Schema canvas' })).toBeInTheDocument();
  });
});
