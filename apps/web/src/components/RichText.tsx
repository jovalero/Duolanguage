import React from 'react';

function renderInlineSegments(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="italic text-slate-800">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-emerald-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function parseTableCells(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  return inner.split('|').map((c) => c.trim());
}

function isMarkdownTableSeparator(line: string): boolean {
  const cells = parseTableCells(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function RichText({
  markdown,
  className = '',
}: {
  markdown: string;
  className?: string;
}) {
  const lines = markdown.split('\n').filter((l) => l.trim().length > 0);
  const blocks: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i]!.trim();

    // Markdown pipe table block
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1]!.trim())
    ) {
      const headers = parseTableCells(trimmed);
      const bodyRows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.trim().startsWith('|')) {
        const candidate = lines[i]!.trim();
        if (!isMarkdownTableSeparator(candidate)) {
          bodyRows.push(parseTableCells(candidate));
        }
        i += 1;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-slate-200 bg-white"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-slate-800">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-2.5 py-2 font-bold">
                    {renderInlineSegments(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-slate-700">
                      {renderInlineSegments(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (trimmed.startsWith('- ')) {
      blocks.push(
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
          <span>{renderInlineSegments(trimmed.slice(2))}</span>
        </div>
      );
      i += 1;
      continue;
    }

    blocks.push(<p key={i}>{renderInlineSegments(trimmed)}</p>);
    i += 1;
  }

  return (
    <div
      className={`space-y-1.5 text-sm leading-relaxed text-slate-700 ${className}`}
    >
      {blocks}
    </div>
  );
}
