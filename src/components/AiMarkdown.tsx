"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { WebCitation } from "@/lib/ai/webSearch";

interface AiMarkdownProps {
  content: string;
  citations?: WebCitation[];
}

function renderInline(
  text: string,
  keyPrefix: string,
  citations?: WebCitation[]
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches **bold**, *italic*, ~~strike~~, `code`, [label](https://...), or [1] citation markers
  const pattern =
    /(\*\*[^*]+\*\*|\*[^*\n]+\*|~~[^~]+~~|`[^`\n]+`|\[[^\]]+\]\((https?:\/\/[^\s)]+)\)|\[(\d+)\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${i++}`;

    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-bold text-[#14121d]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={key} className="line-through opacity-80">
          {token.slice(2, -2)}
        </del>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded-[6px] bg-[#F4F0FE] px-1.5 py-0.5 text-[15px] font-mono text-[#5B32D4]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (match[3]) {
      const citNum = Number(match[3]);
      const found = citations?.find((c) => c.id === citNum);
      if (found) {
        nodes.push(
          <a
            key={key}
            href={found.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${found.title} (${found.domain})`}
            className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 mx-0.5 rounded-full bg-[#F4F0FE] border border-[#DDD3FC] text-[11px] font-bold text-[#5B32D4] align-super hover:bg-[#7547F5] hover:text-white transition-colors"
          >
            {citNum}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("[")) {
      const labelEnd = token.indexOf("]");
      const label = token.slice(1, labelEnd);
      const url = match[2];
      nodes.push(
        <a
          key={key}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline text-[#7547F5] font-semibold break-words"
        >
          {label}
        </a>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="my-2.5 rounded-[14px] border border-[#EAE7F2] bg-[#FAF9FE] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#EAE7F2] bg-white">
        <span className="text-[13px] font-bold uppercase tracking-wide text-[#656077]">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[13px] font-bold text-[#656077] hover:text-[#14121d] cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#568808]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[14px] leading-relaxed font-mono text-[#14121d]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Lightweight XSS-safe Markdown renderer (zero `dangerouslySetInnerHTML`).
 * Supports headings, paragraphs, bold/italic/strikethrough, inline code,
 * fenced code blocks, tables, lists, blockquotes, horizontal rules, and safe links.
 */
export function AiMarkdown({ content, citations }: AiMarkdownProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      elements.push(
        <CodeBlock key={`code-${i}`} language={lang} code={codeLines.join("\n")} />
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\1\1+\s*$/.test(line)) {
      elements.push(<hr key={`hr-${i}`} className="my-3 border-[#EAE7F2]" />);
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? "text-[26px] font-extrabold text-[#14121d] mt-3 mb-1.5 leading-tight"
          : level === 2
            ? "text-[23px] font-extrabold text-[#14121d] mt-3 mb-1 leading-tight"
            : "text-[20px] font-bold text-[#14121d] mt-2.5 mb-1 leading-tight";
      elements.push(
        <h3 key={`h-${i}`} className={cls}>
          {renderInline(text, `h-${i}`, citations)}
        </h3>
      );
      i += 1;
      continue;
    }

    // Table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }

      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-2.5 overflow-x-auto rounded-[12px] border border-[#EAE7F2]"
        >
          <table className="w-full text-left border-collapse text-[16px]">
            <thead className="bg-[#FAF9FE] border-b border-[#EAE7F2]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-bold text-[#14121d]">
                    {renderInline(h, `th-${i}-${hIdx}`, citations)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-[#F4F2F8] last:border-b-0"
                >
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-[#14121d] align-top">
                      {renderInline(r[cIdx] ?? "", `td-${i}-${rIdx}-${cIdx}`, citations)}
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

    // Blockquote
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      elements.push(
        <blockquote
          key={`q-${i}`}
          className="my-2 border-l-4 border-[#DDD3FC] bg-[#FAF9FE] rounded-r-[10px] px-3.5 py-2 text-[#656077]"
        >
          {renderInline(quoteLines.join(" "), `q-${i}`, citations)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ""));
        i += 1;
      }
      elements.push(
        <ul key={`ul-${i}`} className="my-1.5 list-disc pl-6 space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="text-[#14121d] leading-relaxed">
              {renderInline(item, `ul-${i}-${idx}`, citations)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ""));
        i += 1;
      }
      elements.push(
        <ol key={`ol-${i}`} className="my-1.5 list-decimal pl-6 space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="text-[#14121d] leading-relaxed">
              {renderInline(item, `ol-${i}-${idx}`, citations)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith(">") &&
      !/^\s*([-*_])\1\1+\s*$/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }

    elements.push(
      <p key={`p-${i}`} className="my-1.5 text-[#14121d] leading-relaxed whitespace-pre-wrap">
        {renderInline(paraLines.join("\n"), `p-${i}`, citations)}
      </p>
    );
  }

  return <div className="space-y-0.5 text-[18px] break-words">{elements}</div>;
}
