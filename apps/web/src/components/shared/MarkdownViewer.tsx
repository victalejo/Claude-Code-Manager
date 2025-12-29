'use client';

interface MarkdownViewerProps {
  content: string;
  className?: string;
}

export function MarkdownViewer({ content, className }: MarkdownViewerProps) {
  // Renderizar markdown básico (sin dependencias externas por ahora)
  // En producción, usarías react-markdown + remark-gfm

  const renderMarkdown = (text: string) => {
    // Convertir headers
    let html = text
      .replace(/^### (.*$)/gim, '<h3 class="text-lg font-semibold mt-4 mb-2">$1</h3>')
      .replace(/^## (.*$)/gim, '<h2 class="text-xl font-bold mt-6 mb-3">$1</h2>')
      .replace(/^# (.*$)/gim, '<h1 class="text-2xl font-bold mt-8 mb-4">$1</h1>');

    // Convertir listas
    html = html
      .replace(/^\* (.*$)/gim, '<li class="ml-4">• $1</li>')
      .replace(/^- (.*$)/gim, '<li class="ml-4">• $1</li>');

    // Convertir checkboxes
    html = html
      .replace(/- \[ \] (.*$)/gim, '<li class="ml-4">☐ $1</li>')
      .replace(/- \[x\] (.*$)/gim, '<li class="ml-4">☑ $1</li>');

    // Convertir bold
    html = html.replace(/\*\*(.*?)\*\*/gim, '<strong class="font-semibold">$1</strong>');

    // Convertir code inline
    html = html.replace(/`(.*?)`/gim, '<code class="bg-muted px-1 py-0.5 rounded text-sm font-mono">$1</code>');

    // Convertir párrafos
    html = html.replace(/\n\n/g, '</p><p class="mb-2">');

    return `<p class="mb-2">${html}</p>`;
  };

  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
    />
  );
}
