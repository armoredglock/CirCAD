import React, { useMemo, useRef } from 'react';

interface CodeEditorProps {
  value: string;
  onChange: (next: string) => void;
}

const TOKEN_RE =
  /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|\b(?:void|int|long|float|double|bool|boolean|char|byte|uint8_t|const|unsigned|if|else|for|while|return|switch|case|break)\b|#define|\b(?:HIGH|LOW|OUTPUT|INPUT|INPUT_PULLUP|LED_BUILTIN|A0|A1|A2|A3|A4|A5|true|false)\b|\b(?:Serial|pinMode|digitalWrite|digitalRead|analogRead|analogWrite|tone|noTone|map|constrain|delay|millis|lcd)\b|\b\d+(?:\.\d+)?\b)/g;

const KEYWORDS = new Set([
  'void',
  'int',
  'long',
  'float',
  'double',
  'bool',
  'boolean',
  'char',
  'byte',
  'uint8_t',
  'const',
  'unsigned',
  'if',
  'else',
  'for',
  'while',
  'return',
  'switch',
  'case',
  'break',
  '#define',
]);

const CONSTANTS = new Set([
  'HIGH',
  'LOW',
  'OUTPUT',
  'INPUT',
  'INPUT_PULLUP',
  'LED_BUILTIN',
  'A0',
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'true',
  'false',
]);
const BUILTINS = new Set([
  'Serial',
  'pinMode',
  'digitalWrite',
  'digitalRead',
  'analogRead',
  'analogWrite',
  'tone',
  'noTone',
  'map',
  'constrain',
  'delay',
  'millis',
  'lcd',
]);

const QUICK_SNIPPETS: { label: string; code: string }[] = [
  {
    label: 'Blink',
    code: 'digitalWrite(LED_BUILTIN, HIGH);\ndelay(500);\ndigitalWrite(LED_BUILTIN, LOW);\ndelay(500);',
  },
  {
    label: 'Button Read',
    code: 'if (digitalRead(2) == HIGH) {\n  digitalWrite(13, HIGH);\n} else {\n  digitalWrite(13, LOW);\n}',
  },
  {
    label: 'PWM Write',
    code: 'analogWrite(9, 128);\ndelay(300);',
  },
  {
    label: 'Serial Log',
    code: 'Serial.println("Hello CirCAD");',
  },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightCode(src: string): string {
  let out = '';
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(src)) !== null) {
    if (m.index > last) {
      out += escapeHtml(src.slice(last, m.index));
    }
    const tok = m[0];
    const escaped = escapeHtml(tok);
    if (tok.startsWith('//')) {
      out += `<span class="tok-cmt">${escaped}</span>`;
    } else if (tok.startsWith('"')) {
      out += `<span class="tok-str">${escaped}</span>`;
    } else if (KEYWORDS.has(tok)) {
      out += `<span class="tok-kw">${escaped}</span>`;
    } else if (CONSTANTS.has(tok)) {
      out += `<span class="tok-const">${escaped}</span>`;
    } else if (BUILTINS.has(tok)) {
      out += `<span class="tok-fn">${escaped}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="tok-num">${escaped}</span>`;
    } else {
      out += escaped;
    }
    last = TOKEN_RE.lastIndex;
  }
  if (last < src.length) {
    out += escapeHtml(src.slice(last));
  }
  if (src.endsWith('\n')) out += ' ';
  return out;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ value, onChange }) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lineCount = useMemo(() => Math.max(1, value.split('\n').length), [value]);
  const highlightedHtml = useMemo(() => highlightCode(value), [value]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const setSelectionAfterUpdate = (start: number, end: number) => {
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.selectionStart = start;
        ta.selectionEnd = end;
      }
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;

    if (e.key === 'Tab') {
      e.preventDefault();
      if (start === end && !e.shiftKey) {
        const next = value.slice(0, start) + '  ' + value.slice(end);
        onChange(next);
        setSelectionAfterUpdate(start + 2, start + 2);
      } else {
        // Multi-line indent / unindent
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const lineEndIdx = value.indexOf('\n', end);
        const blockEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
        const block = value.slice(lineStart, blockEnd);
        const lines = block.split('\n');
        let deltaStart = 0;
        let deltaTotal = 0;

        const transformed = lines.map((line, idx) => {
          if (e.shiftKey) {
            const removed = line.startsWith('  ') ? 2 : line.startsWith(' ') ? 1 : 0;
            if (idx === 0) deltaStart = -removed;
            deltaTotal -= removed;
            return line.slice(removed);
          } else {
            if (idx === 0) deltaStart = 2;
            deltaTotal += 2;
            return '  ' + line;
          }
        });

        const next = value.slice(0, lineStart) + transformed.join('\n') + value.slice(blockEnd);
        onChange(next);
        setSelectionAfterUpdate(
          Math.max(lineStart, start + deltaStart),
          Math.max(lineStart, end + deltaTotal)
        );
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const currentLine = value.slice(lineStart, start);
      const indentMatch = /^(\s*)/.exec(currentLine);
      let indent = indentMatch ? indentMatch[1] : '';
      if (currentLine.trimEnd().endsWith('{')) {
        indent += '  ';
      }
      const next = value.slice(0, start) + '\n' + indent + value.slice(end);
      onChange(next);
      const pos = start + 1 + indent.length;
      setSelectionAfterUpdate(pos, pos);
      return;
    }

    if (e.key === '}' && start === end) {
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const beforeCursor = value.slice(lineStart, start);
      if (/^\s{2,}$/.test(beforeCursor)) {
        e.preventDefault();
        const dedented = beforeCursor.slice(2) + '}';
        const next = value.slice(0, lineStart) + dedented + value.slice(end);
        onChange(next);
        const pos = lineStart + dedented.length;
        setSelectionAfterUpdate(pos, pos);
      }
    }
  };

  const insertSnippet = (snippet: string) => {
    const ta = textareaRef.current;
    if (!ta) {
      onChange(`${value.trimEnd()}\n\n${snippet}\n`);
      return;
    }
    const start = ta.selectionStart ?? value.length;
    const end = ta.selectionEnd ?? value.length;
    const next = value.slice(0, start) + snippet + value.slice(end);
    onChange(next);
    setSelectionAfterUpdate(start + snippet.length, start + snippet.length);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-dock)',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginRight: 2 }}>
          Insert:
        </span>
        {QUICK_SNIPPETS.map((s) => (
          <button
            key={s.label}
            type="button"
            className="cad-tbtn"
            style={{
              height: 22,
              padding: '0 7px',
              fontSize: 'calc(11px * var(--ui-font-scale, 1))',
              borderColor: 'var(--border)',
            }}
            onClick={() => insertSnippet(s.code)}
            title={`Insert ${s.label} snippet at cursor`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="code-editor-container" style={{ flex: 1, minHeight: 0 }}>
        <div ref={gutterRef} className="code-gutter">
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i + 1}>{i + 1}</div>
          ))}
        </div>
        <div className="code-stage">
          <pre
            ref={preRef}
            className="code-highlight-layer"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
          <textarea
            ref={textareaRef}
            className="adobe-code-editor"
            spellCheck={false}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onScroll={syncScroll}
          />
        </div>
      </div>
    </div>
  );
};
