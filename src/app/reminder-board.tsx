'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Bold,
  Check,
  Code2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Download,
  FileUp,
  Italic,
  List,
  ListOrdered,
  Pencil,
  Pause,
  Play,
  Plus,
  Strikethrough,
  Trash2,
} from 'lucide-react';

type ReminderMode = 'after' | 'clock';
type PendingReminderAction = { id: string; action: 'complete' | 'delete'; expiresAt: number; pausedRemainingMs: number | null };

function sanitizeDescriptionHtml(value: string) {
  const withoutActiveContent = value.replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/```(python|py|sql|text)?[ \t]*\r?\n([\s\S]*?)```/gi, (_match, language: string | undefined, source: string) => `<pre data-language="${normalizeCodeLanguage(language)}"><code>${escapeCode(source)}</code></pre>`);
  const codeBlocks: string[] = [];
  const withCodePlaceholders = withoutActiveContent.replace(/<pre\b([^>]*)>([\s\S]*?)<\/pre\s*>/gi, (_match, attributes: string, content: string) => {
    const language = /data-language=["']?(python|sql|text)["']?/i.exec(attributes)?.[1]?.toLowerCase() ?? 'text';
    const source = content.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:div|p)>/gi, '\n').replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
    const marker = `KROMIQCODEBLOCK${codeBlocks.length}END`;
    codeBlocks.push(`<pre data-language="${language}"><code>${highlightCode(source, language)}</code></pre>`);
    return marker;
  });
  const allowed = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ul', 'ol', 'li', 'p', 'div', 'br', 'span', 'font']);
  const sanitized = withCodePlaceholders.replace(/<\/?([a-z][\w-]*)\b([^>]*)>/gi, (tag, rawName: string, attributes: string) => {
    const name = rawName.toLowerCase();
    if (!allowed.has(name)) return '';
    if (tag.startsWith('</')) return `</${name}>`;
    if (name === 'font') {
      const size = /\bsize=["']?([1-7])["']?/i.exec(attributes)?.[1];
      return size ? `<font size="${size}">` : '<span>';
    }
    if (name === 'span' && /text-decoration\s*:\s*line-through/i.test(attributes)) return '<span style="text-decoration: line-through;">';
    return name === 'br' ? '<br>' : `<${name}>`;
  }).replace(/(?:<br>\s*){3,}/g, '<br><br>');
  return sanitized.replace(/KROMIQCODEBLOCK(\d+)END/g, (_marker, index: string) => codeBlocks[Number(index)] ?? '');
}

function escapeCode(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function normalizeCodeLanguage(language?: string) {
  const normalized = language?.toLowerCase();
  return normalized === 'python' || normalized === 'py' ? 'python' : normalized === 'sql' ? 'sql' : 'text';
}

function highlightCode(source: string, language: string) {
  if (language === 'text') return escapeCode(source);
  const pythonKeywords = 'and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield';
  const sqlKeywords = 'add|all|alter|and|as|asc|between|by|case|cast|check|column|constraint|count|create|cross|database|date|default|delete|desc|distinct|drop|else|end|exists|false|fetch|foreign|from|full|group|having|in|index|inner|insert|into|is|join|key|left|like|limit|not|null|offset|on|or|order|outer|primary|references|right|select|set|table|then|true|union|unique|update|values|varchar|when|where|with';
  const keywordPattern = language === 'python' ? pythonKeywords : sqlKeywords;
  const builtinPattern = language === 'python' ? 'abs|bool|dict|enumerate|float|int|len|list|map|max|min|open|print|range|set|sorted|str|sum|tuple|type|zip' : 'avg|coalesce|concat|lower|max|min|now|round|sum|upper';
  const tokenPattern = language === 'python'
    ? /(#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g
    : /(--[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;
  let result = '';
  let lastIndex = 0;
  for (const match of source.matchAll(tokenPattern)) {
    const token = match[0];
    const index = match.index ?? 0;
    result += escapeCode(source.slice(lastIndex, index));
    let className = '';
    if ((language === 'python' && token.startsWith('#')) || (language === 'sql' && (token.startsWith('--') || token.startsWith('/*')))) className = 'code-comment';
    else if (/^["']/.test(token)) className = 'code-string';
    else if (/^\d/.test(token)) className = 'code-number';
    else if (new RegExp(`^(?:${keywordPattern})$`, 'i').test(token)) className = 'code-keyword';
    else if (new RegExp(`^(?:${builtinPattern})$`, 'i').test(token) || (/[A-Za-z_]\w*/.test(token) && source.slice(index + token.length).match(/^\s*\(/))) className = 'code-function';
    result += className ? `<span class="${className}">${escapeCode(token)}</span>` : escapeCode(token);
    lastIndex = index + token.length;
  }
  return result + escapeCode(source.slice(lastIndex));
}

function markdownInline(value: string) {
  return escapeCode(value)
    .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
    .replace(/\[\[size=(small|normal|large)\]\]([\s\S]*?)\[\[\/size\]\]/gi, (_match, size: string, text: string) => `<span class="text-size-${size.toLowerCase()}">${text}</span>`)
    .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([\s\S]+?)~~/g, '<s>$1</s>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
}

function renderDescriptionMarkup(value: string) {
  if (/<(?:p|div|strong|b|em|i|ul|ol|li|pre|font|span)\b/i.test(value)) return sanitizeDescriptionHtml(value);
  const lines = value.replace(/\r/g, '').split('\n');
  const output: string[] = [];
  for (let index = 0; index < lines.length;) {
    const fence = /^\s*```\s*([a-z]+)?\s*$/i.exec(lines[index]);
    if (fence || /^\s*```/.test(lines[index])) {
      const language = normalizeCodeLanguage(fence?.[1]);
      let end = index + 1;
      while (end < lines.length && lines[end].trim() !== '```') end += 1;
      const hasClosingFence = end < lines.length;
      const codeEnd = hasClosingFence ? end : lines.length;
      output.push(`<pre data-language="${language}"><code>${highlightCode(lines.slice(index + 1, codeEnd).join('\n'), language)}</code></pre>`);
      index = hasClosingFence ? end + 1 : lines.length;
      continue;
    }
    const unordered = /^\s*[-*+]\s+/.test(lines[index]);
    const ordered = /^\s*\d+[.)]\s+/.test(lines[index]);
    if (unordered || ordered) {
      const items: string[] = [];
      while (index < lines.length && (unordered ? /^\s*[-*+]\s+/.test(lines[index]) : /^\s*\d+[.)]\s+/.test(lines[index]))) {
        items.push(`<li>${markdownInline(lines[index].replace(unordered ? /^\s*[-*+]\s+/ : /^\s*\d+[.)]\s+/, ''))}</li>`);
        index += 1;
      }
      output.push(`<${unordered ? 'ul' : 'ol'}>${items.join('')}</${unordered ? 'ul' : 'ol'}>`);
      continue;
    }
    if (!lines[index].trim()) { index += 1; continue; }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !/^```/.test(lines[index]) && !/^\s*[-*+]\s+/.test(lines[index]) && !/^\s*\d+[.)]\s+/.test(lines[index])) {
      paragraph.push(markdownInline(lines[index]));
      index += 1;
    }
    output.push(`<p>${paragraph.join('<br>')}</p>`);
  }
  return output.join('');
}

function htmlDescriptionToMarkdown(value: string) {
  if (!/<[a-z][\s\S]*>/i.test(value)) return value;
  const safe = sanitizeDescriptionHtml(value);
  return safe
    .replace(/<pre data-language="(python|sql|text)"><code>([\s\S]*?)<\/code><\/pre>/gi, (_match, language: string, code: string) => `\n\`\`\`${language === 'text' ? '' : language}\n${code.replace(/<span class="[^"]+">([\s\S]*?)<\/span>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")}\n\`\`\`\n`)
    .replace(/<(?:strong|b)>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**')
    .replace(/<(?:em|i)>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*')
    .replace(/<(?:s|strike|del)>([\s\S]*?)<\/(?:s|strike|del)>/gi, '~~$1~~')
    .replace(/<li>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:p|div|ul|ol)>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
}

function RichDescriptionView({ value, allowCopy = false }: { value: string; allowCopy?: boolean }) {
  const [copyFeedback, setCopyFeedback] = useState<{ index: number; copied: boolean } | null>(null);
  const blocks = renderDescriptionMarkup(value).split(/(<pre data-language="(?:python|sql|text)"><code>[\s\S]*?<\/code><\/pre>)/g).filter(Boolean);
  const decodeCode = (html: string) => html.replace(/<span class="[^"]+">([\s\S]*?)<\/span>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  async function copyCode(index: number, html: string) {
    const code = decodeCode(html);
    try {
      await navigator.clipboard.writeText(code);
      setCopyFeedback({ index, copied: true });
    } catch {
      const fallback = document.createElement('textarea');
      fallback.value = code;
      fallback.style.position = 'fixed';
      fallback.style.opacity = '0';
      document.body.append(fallback);
      fallback.select();
      const copied = document.execCommand('copy');
      fallback.remove();
      setCopyFeedback({ index, copied });
    }
    window.setTimeout(() => setCopyFeedback((current) => current?.index === index ? null : current), 1800);
  }
  return <div className="reminder-rich-content">{blocks.map((block, index) => {
    const codeMatch = /^<pre data-language="(python|sql|text)"><code>([\s\S]*?)<\/code><\/pre>$/.exec(block);
    if (!codeMatch) return <div key={index} dangerouslySetInnerHTML={{ __html: block }} />;
    const [, language, html] = codeMatch;
    const languageLabel = language === 'text' ? 'CODE' : language;
    if (!allowCopy) return <section className="reminder-code-block preview-code-block" key={index}>
      <div className="reminder-code-head"><span>{languageLabel}</span></div>
      <pre data-language={language}><code dangerouslySetInnerHTML={{ __html: html }} /></pre>
    </section>;
    return <section className="reminder-code-block" key={index}>
      <div className="reminder-code-head"><span>{languageLabel}</span><button className={copyFeedback?.index === index ? copyFeedback.copied ? 'copied' : 'copy-failed' : ''} type="button" aria-live="polite" onClick={() => { void copyCode(index, html); }}>{copyFeedback?.index === index ? copyFeedback.copied ? 'Copied' : 'Copy failed' : 'Copy code'}</button></div>
      <pre data-language={language}><code dangerouslySetInnerHTML={{ __html: html }} /></pre>
    </section>;
  })}</div>;
}

function RichDescriptionEditor({ value, onChange, editorRef }: { value: string; onChange: (value: string) => void; editorRef: React.RefObject<HTMLTextAreaElement | null> }) {
  function replaceSelection(before: string, after = before, placeholder = 'text') {
    const editor = editorRef.current;
    if (!editor) return;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const selected = value.slice(start, end) || placeholder;
    const replacement = `${before}${selected}${after}`;
    onChange(value.slice(0, start) + replacement + value.slice(end));
    window.requestAnimationFrame(() => {
      editor.focus();
      editor.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  }

  function prefixLines(prefix: string, placeholder: string) {
    const editor = editorRef.current;
    if (!editor) return;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const selected = value.slice(start, end) || placeholder;
    const replacement = selected.split('\n').map((line) => `${prefix}${line}`).join('\n');
    onChange(value.slice(0, start) + replacement + value.slice(end));
    window.requestAnimationFrame(() => {
      editor.focus();
      editor.setSelectionRange(start, start + replacement.length);
    });
  }

  function insertFence(language: 'python' | 'sql' | 'text') {
    const opening = language === 'text' ? '```' : `\`\`\`${language}`;
    replaceSelection(`${opening}\n`, '\n\`\`\`', '');
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Tab') return;
    const editor = event.currentTarget;
    const beforeCaret = value.slice(0, editor.selectionStart);
    const fencesBefore = (beforeCaret.match(/```/g) ?? []).length;
    if (fencesBefore % 2 === 0) return;
    event.preventDefault();
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const indent = event.shiftKey ? '' : '    ';
    onChange(value.slice(0, start) + indent + value.slice(end));
    window.requestAnimationFrame(() => editor.setSelectionRange(start + indent.length, start + indent.length));
  }

  return <div className="rich-editor">
    <div className="rich-toolbar" role="toolbar" aria-label="Description formatting">
      <div className="rich-tool-group">
        <button type="button" title="Bold" aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => replaceSelection('**')}><Bold size={14} /></button>
        <button type="button" title="Italic" aria-label="Italic" onMouseDown={(event) => event.preventDefault()} onClick={() => replaceSelection('*')}><Italic size={14} /></button>
        <button type="button" title="Strikethrough" aria-label="Strikethrough" onMouseDown={(event) => event.preventDefault()} onClick={() => replaceSelection('~~')}><Strikethrough size={14} /></button>
      </div>
      <div className="rich-tool-group">
        <button type="button" title="Bulleted list" aria-label="Bulleted list" onMouseDown={(event) => event.preventDefault()} onClick={() => prefixLines('- ', 'List item')}><List size={14} /></button>
        <button type="button" title="Numbered list" aria-label="Numbered list" onMouseDown={(event) => event.preventDefault()} onClick={() => prefixLines('1. ', 'List item')}><ListOrdered size={14} /></button>
      </div>
      <div className="rich-tool-group rich-size-group">
        <button type="button" title="Smaller text" aria-label="Smaller text" onMouseDown={(event) => event.preventDefault()} onClick={() => replaceSelection('[[size=small]]', '[[/size]]')}>A−</button>
        <button type="button" title="Normal text size" aria-label="Normal text size" onMouseDown={(event) => event.preventDefault()} onClick={() => replaceSelection('[[size=normal]]', '[[/size]]')}>A</button>
        <button type="button" title="Larger text" aria-label="Larger text" onMouseDown={(event) => event.preventDefault()} onClick={() => replaceSelection('[[size=large]]', '[[/size]]')}>A+</button>
      </div>
      <div className="rich-tool-group rich-code-group">
        <button type="button" title="Python code block" onMouseDown={(event) => event.preventDefault()} onClick={() => insertFence('python')}><Code2 size={14} />Python</button>
        <button type="button" title="SQL code block" onMouseDown={(event) => event.preventDefault()} onClick={() => insertFence('sql')}>SQL</button>
        <button type="button" title="Plain code block" onMouseDown={(event) => event.preventDefault()} onClick={() => insertFence('text')}>Text</button>
      </div>
    </div>
    <textarea
      ref={editorRef}
      className="rich-description-source"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={handleKeyDown}
      aria-label="Reminder description"
      placeholder={'Add details, or type ```python, ```sql, or ```text for a code block'}
      rows={5}
    />
    {value.trim() && <div className="rich-description-preview"><span className="rich-preview-label">Preview</span><RichDescriptionView value={value} /></div>}
  </div>;
}

function PriorityWheel({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const current = Number.parseInt(value, 10) || 0;
  const change = (amount: number) => onChange(String(current + amount));

  return <div
    className="priority-wheel"
    role="spinbutton"
    aria-label="Priority"
    aria-valuenow={current}
    tabIndex={0}
    onWheel={(event) => {
      event.preventDefault();
      if (event.deltaY !== 0) change(event.deltaY > 0 ? 1 : -1);
    }}
    onKeyDown={(event) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); change(1); }
      if (event.key === 'ArrowUp') { event.preventDefault(); change(-1); }
    }}
  >
    <span aria-hidden="true">{current - 1}</span>
    <strong aria-hidden="true">{current}</strong>
    <span aria-hidden="true">{current + 1}</span>
  </div>;
}

function DurationWheel({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const total = parseDuration(value) ?? 600;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const step = (unit: 'hours' | 'minutes' | 'seconds', direction: number) => {
    const nextHours = unit === 'hours' ? Math.max(0, hours + direction) : hours;
    const nextMinutes = unit === 'minutes' ? (minutes + direction + 60) % 60 : minutes;
    const nextSeconds = unit === 'seconds' ? (seconds + direction + 60) % 60 : seconds;
    onChange(`${String(nextHours).padStart(2, '0')}:${String(nextMinutes).padStart(2, '0')}:${String(nextSeconds).padStart(2, '0')}`);
  };
  const wheel = (name: string, label: string, number: number, unit: 'hours' | 'minutes' | 'seconds', wrap: boolean) => <div className="duration-wheel-unit" key={name}>
    <small>{label}</small>
    <div
      className="duration-wheel-column"
      role="spinbutton"
      aria-label={name}
      aria-valuenow={number}
      aria-valuemin={0}
      tabIndex={0}
      onWheel={(event) => {
        event.preventDefault();
        if (event.deltaY !== 0) step(unit, event.deltaY > 0 ? 1 : -1);
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); step(unit, 1); }
        if (event.key === 'ArrowUp') { event.preventDefault(); step(unit, -1); }
      }}
    >
      <span aria-hidden="true">{String(wrap ? (number + 59) % 60 : Math.max(0, number - 1)).padStart(2, '0')}</span>
      <strong aria-hidden="true">{String(number).padStart(2, '0')}</strong>
      <span aria-hidden="true">{String(wrap ? (number + 1) % 60 : number + 1).padStart(2, '0')}</span>
    </div>
  </div>;

  return <div className="duration-wheel" aria-label={`Timer ${durationLabel(total * 1000)}`}>
    {wheel('Hours', 'HOURS', hours, 'hours', false)}
    {wheel('Minutes', 'MINUTES', minutes, 'minutes', true)}
    {wheel('Seconds', 'SECONDS', seconds, 'seconds', true)}
  </div>;
}

type Reminder = {
  id: string;
  priority: number;
  subject: string;
  description: string;
  mode: ReminderMode;
  durationInput: string;
  durationSeconds: number;
  clockTime: string;
  dueAt: number;
  createdAt: number;
  done: boolean;
  notifiedAt: number | null;
  pausedRemainingMs: number | null;
};
type SortMode = 'priority' | 'time';
type SortDirection = 'asc' | 'desc';
type ReminderFilter = 'all' | 'active' | 'due' | 'completed';
type ImportPreview = { fileName: string; valid: ReminderFile['reminders']; invalidRows: number[] };
type ReminderFile = {
  format: 'kromiq-reminders';
  version: 1;
  reminders: Array<Pick<Reminder, 'priority' | 'subject' | 'description' | 'mode' | 'durationInput' | 'durationSeconds' | 'clockTime'> & { done?: boolean }>;
};

const storageKey = 'kromiq-reminders-v1';

function parseDuration(value: string): number | null {
  const input = value.trim();
  let hours = 0;
  let minutes = 0;
  let seconds = 0;
  if (/^\d+:\d{2}:\d{2}$/.test(input)) {
    [hours, minutes, seconds] = input.split(':').map(Number);
  } else if (/^\d{5,6}$/.test(input)) {
    const digits = input.padStart(6, '0');
    hours = Number(digits.slice(0, 2));
    minutes = Number(digits.slice(2, 4));
    seconds = Number(digits.slice(4, 6));
  } else if (/^\d{4}$/.test(input)) {
    const digits = input;
    minutes = Number(digits.slice(0, 2));
    seconds = Number(digits.slice(2, 4));
  } else {
    return null;
  }
  if (minutes > 59 || seconds > 59) return null;
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : null;
}

function scheduleTime(mode: ReminderMode, durationSeconds: number, clockTime: string, from = Date.now()) {
  if (mode === 'after') return from + durationSeconds * 1000;
  const [hours, minutes] = clockTime.split(':').map(Number);
  const due = new Date(from);
  due.setHours(hours, minutes, 0, 0);
  if (due.getTime() <= from) due.setDate(due.getDate() + 1);
  return due.getTime();
}

function remainingLabel(dueAt: number, now: number) {
  const difference = dueAt - now;
  if (difference <= 0) return 'Due now';
  const seconds = Math.floor(difference / 1000);
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const clock = [hours, minutes, rest].map((part) => String(part).padStart(2, '0')).join(':');
  return days ? `${days}d ${clock}` : clock;
}

function overdueLabel(dueAt: number, now: number) {
  const elapsedSeconds = Math.floor(Math.max(0, now - dueAt) / 1000);
  const days = Math.floor(elapsedSeconds / 86_400);
  const hours = Math.floor((elapsedSeconds % 86_400) / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;
  const clock = [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
  return `Overdue ${days ? `${days}d ` : ''}${clock}`;
}

function durationLabel(totalMs: number) {
  const totalSeconds = Math.max(0, Math.floor(totalMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function nextPriority(items: Reminder[], start = 1) {
  const used = new Set(items.filter((item) => !item.done).map((item) => item.priority));
  let candidate = start;
  while (used.has(candidate)) candidate += 1;
  return candidate;
}

function clockLabel(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
}

function defaultClockTime() {
  const time = new Date(Date.now() + 60 * 60 * 1000);
  return `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
}

function nextOccurrenceForHour(hour12: number, minute: number, from = Date.now()) {
  const hourOfDay = hour12 % 12;
  const candidates = [hourOfDay, hourOfDay + 12].map((candidateHour) => {
    const candidate = new Date(from);
    candidate.setHours(candidateHour, minute, 0, 0);
    if (candidate.getTime() <= from) candidate.setDate(candidate.getDate() + 1);
    return candidate;
  });
  return candidates.reduce((earlier, candidate) => candidate.getTime() < earlier.getTime() ? candidate : earlier);
}

function ClockPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [activePart, setActivePart] = useState<'hour' | 'minute'>('hour');
  const [hour, minute] = (value || '00:00').split(':').map(Number);
  const hour12 = hour % 12 || 12;
  const clockLabels = activePart === 'hour'
    ? Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: String(index + 1).padStart(2, '0'), radius: 78 }))
    : Array.from({ length: 12 }, (_, index) => ({ value: index * 5, label: String(index * 5).padStart(2, '0'), radius: 78 }));
  function update(nextHour: number, nextMinute: number) {
    onChange(`${String(nextHour).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`);
  }

  return <div className="clock-picker">
    <div className="clock-picker-top">
      <div className="clock-digital"><button className={activePart === 'hour' ? 'active' : ''} onClick={() => setActivePart('hour')} type="button">{String(hour12).padStart(2, '0')}</button><span>:</span><button className={activePart === 'minute' ? 'active' : ''} onClick={() => setActivePart('minute')} type="button">{String(minute).padStart(2, '0')}</button><span className="clock-period">{hour < 12 ? 'AM' : 'PM'}</span></div>
    </div>
    <div className="clock-face" role="group" aria-label={`Choose ${activePart}`}>
      <div className="clock-center-unit" aria-hidden="true">{activePart === 'hour' ? 'HH' : 'MM'}</div>
      {clockLabels.map((item) => {
        const angle = activePart === 'hour' ? (item.value % 12) * 30 : item.value * 6;
        const radians = (angle - 90) * Math.PI / 180;
        const offsetX = 50 + (Math.cos(radians) * item.radius / 2.18);
        const offsetY = 50 + (Math.sin(radians) * item.radius / 2.18);
        const selected = activePart === 'hour' ? item.value === hour12 : item.value === Math.round(minute / 5) * 5 % 60;
        return <button key={item.value} type="button" className={`clock-tick${selected ? ' selected' : ''}`} style={{ left: `${offsetX}%`, top: `${offsetY}%` }} onClick={() => {
          if (activePart === 'hour') {
            const next = nextOccurrenceForHour(item.value, minute);
            update(next.getHours(), minute);
            setActivePart('minute');
          } else {
            update(hour, item.value);
            setActivePart('hour');
          }
        }} aria-pressed={selected}>{item.label}</button>;
      })}
    </div>
  </div>;
}

function makeReminder(input: ReminderFile['reminders'][number], from = Date.now()): Reminder {
  const createdAt = from;
  return {
    ...input,
    id: crypto.randomUUID(),
    createdAt,
    dueAt: scheduleTime(input.mode, input.durationSeconds, input.clockTime, from),
    done: false,
    notifiedAt: null,
    pausedRemainingMs: null,
  };
}

function isReminderFile(value: unknown): value is ReminderFile {
  if (!value || typeof value !== 'object') return false;
  const file = value as Partial<ReminderFile>;
  return file.format === 'kromiq-reminders' && file.version === 1 && Array.isArray(file.reminders);
}

function validReminderInput(value: unknown): value is ReminderFile['reminders'][number] {
  if (!value || typeof value !== 'object') return false;
  const reminder = value as Partial<Reminder>;
  const [hour = -1, minute = -1] = typeof reminder.clockTime === 'string' ? reminder.clockTime.split(':').map(Number) : [];
  return Number.isInteger(reminder.priority)
    && typeof reminder.subject === 'string' && reminder.subject.trim().length > 0
    && typeof reminder.description === 'string'
    && (reminder.mode === 'after' || reminder.mode === 'clock')
    && typeof reminder.durationInput === 'string'
    && (reminder.done === undefined || typeof reminder.done === 'boolean')
    && Number.isFinite(reminder.durationSeconds) && (reminder.mode === 'clock' || Number(reminder.durationSeconds) > 0)
    && typeof reminder.clockTime === 'string' && /^\d{2}:\d{2}$/.test(reminder.clockTime)
    && hour >= 0 && hour < 24 && minute >= 0 && minute < 60;
}

function isStoredReminder(value: unknown): value is Reminder {
  if (!validReminderInput(value) || !value || typeof value !== 'object') return false;
  const reminder = value as Partial<Reminder>;
  return typeof reminder.id === 'string'
    && Number.isFinite(reminder.createdAt)
    && Number.isFinite(reminder.dueAt)
    && typeof reminder.done === 'boolean'
    && (reminder.notifiedAt === null || Number.isFinite(reminder.notifiedAt))
    && (reminder.pausedRemainingMs === null || (Number.isFinite(reminder.pausedRemainingMs) && Number(reminder.pausedRemainingMs) >= 0));
}

export default function ReminderBoard({ onReminderDue, onReminderOpen }: { onReminderDue: () => void; onReminderOpen: () => void }) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [priority, setPriority] = useState('1');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [mode, setMode] = useState<ReminderMode>('after');
  const [durationInput, setDurationInput] = useState('00:10:00');
  const [clockTime, setClockTime] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('priority');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [reminderFilter, setReminderFilter] = useState<ReminderFilter>('all');
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [notice, setNotice] = useState('');
  const [pendingActions, setPendingActions] = useState<PendingReminderAction[]>([]);
  const [expandedReminderIds, setExpandedReminderIds] = useState<Set<string>>(() => new Set());
  const [highlightedReminderId, setHighlightedReminderId] = useState<string | null>(null);
  const [permission, setPermission] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const remindersRef = useRef<Reminder[]>([]);
  const audioRef = useRef<AudioContext | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const subjectInputRef = useRef<HTMLInputElement>(null);
  const richDescriptionRef = useRef<HTMLTextAreaElement>(null);
  const highlightTimeoutRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (highlightTimeoutRef.current !== null) window.clearTimeout(highlightTimeoutRef.current);
  }, []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown;
        if (Array.isArray(parsed)) {
          const saved = parsed.filter(isStoredReminder);
          setReminders(saved);
          setPriority(String(nextPriority(saved)));
        }
      }
    } catch {
      setNotice('Saved reminders could not be read. Import a reminder file to restore them.');
    }
    setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!clockTime) setClockTime(defaultClockTime());
  }, [clockTime]);

  useEffect(() => {
    remindersRef.current = reminders;
    if (hydrated) window.localStorage.setItem(storageKey, JSON.stringify(reminders));
  }, [reminders, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const check = () => {
      const timestamp = Date.now();
      setNow(timestamp);
      const due = remindersRef.current.filter((reminder) => !reminder.done && reminder.pausedRemainingMs === null && !reminder.notifiedAt && reminder.dueAt <= timestamp);
      if (!due.length) return;
      setReminders((current) => current.map((reminder) => due.some((item) => item.id === reminder.id) ? { ...reminder, notifiedAt: timestamp } : reminder));
      onReminderDue();
      due.forEach((reminder) => {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          const notification = new Notification(`Reminder · ${reminder.subject}`, {
            tag: `kromiq-reminder-${reminder.id}`,
            requireInteraction: true,
          });
          notification.onclick = () => {
            window.focus();
            onReminderOpen();
            setReminderFilter('all');
            setExpandedReminderIds((current) => new Set(current).add(reminder.id));
            window.setTimeout(() => {
              document.getElementById(`reminder-card-${reminder.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              if (highlightTimeoutRef.current !== null) window.clearTimeout(highlightTimeoutRef.current);
              setHighlightedReminderId(reminder.id);
              highlightTimeoutRef.current = window.setTimeout(() => {
                setHighlightedReminderId((current) => current === reminder.id ? null : current);
                highlightTimeoutRef.current = null;
              }, 3100);
            }, 120);
            notification.close();
          };
        }
        window.focus();
        const context = audioRef.current;
        if (context?.state === 'running') {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = 'sine';
          oscillator.frequency.value = 880;
          gain.gain.setValueAtTime(0.0001, context.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start();
          oscillator.stop(context.currentTime + 0.36);
        }
      });
    };
    check();
    const interval = window.setInterval(check, 1000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [hydrated]);

  useEffect(() => {
    const timeouts = pendingActions.filter((pending) => pending.pausedRemainingMs === null).map((pending) => window.setTimeout(() => {
      if (pending.action === 'complete') completeReminder(pending.id);
      else deleteReminder(pending.id);
      setPendingActions((current) => current.filter((item) => item.id !== pending.id || item.action !== pending.action));
    }, Math.max(0, pending.expiresAt - Date.now())));
    return () => timeouts.forEach((timeout) => window.clearTimeout(timeout));
  }, [pendingActions]);

  async function enableNotifications() {
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      setNotice('This browser does not support desktop notifications.');
      return;
    }
    const AudioContextConstructor = window.AudioContext;
    if (AudioContextConstructor) {
      audioRef.current ??= new AudioContextConstructor();
      await audioRef.current.resume();
    }
    let result: NotificationPermission;
    try {
      result = await Notification.requestPermission();
    } catch {
      result = Notification.permission;
    }
    setPermission(result);
    if (result === 'granted') {
      setNotice('Desktop notifications are enabled. Keep this site open to receive reminders.');
    } else {
      setNotice(result === 'denied' ? 'Notifications are blocked in browser settings. Sound and on-page reminders are enabled.' : 'Notification permission was not granted. Sound and on-page reminders are enabled.');
    }
  }

  function addReminder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedPriority = Number(priority);
    const parsedDuration = parseDuration(durationInput);
    if (!Number.isInteger(parsedPriority) || !subject.trim() || (mode === 'after' && parsedDuration === null)) return;
    if (editingReminderId) {
      const updated = reminders.map((reminder) => reminder.id === editingReminderId
        ? { ...reminder, priority: parsedPriority, subject: subject.trim(), description: description.trim(), mode, durationInput: durationInput.trim(), durationSeconds: parsedDuration ?? 0, clockTime, dueAt: scheduleTime(mode, parsedDuration ?? 0, clockTime), notifiedAt: null, pausedRemainingMs: null }
        : reminder);
      setReminders(updated);
      setPriority(String(nextPriority(updated, parsedPriority + 1)));
      setEditingReminderId(null);
      setSubject('');
      setDescription('');
      setNotice('Reminder updated. Its schedule restarted.');
      return;
    }
    const item = makeReminder({ priority: parsedPriority, subject: subject.trim(), description: description.trim(), mode, durationInput: durationInput.trim(), durationSeconds: parsedDuration ?? 0, clockTime });
    setReminders((current) => [...current, item]);
    setPriority(String(nextPriority([...reminders, item], parsedPriority + 1)));
    setSubject('');
    setDescription('');
    setNotice('Reminder saved in this browser.');
  }

  function editReminder(reminder: Reminder) {
    setEditingReminderId(reminder.id);
    setPriority(String(reminder.priority));
    setSubject(reminder.subject);
    setDescription(htmlDescriptionToMarkdown(reminder.description));
    setMode(reminder.mode);
    setDurationInput(durationLabel(reminder.durationSeconds * 1000));
    setClockTime(reminder.clockTime);
    setPendingActions((current) => current.filter((pending) => pending.id !== reminder.id));
    setExpandedReminderIds((current) => new Set(current).add(reminder.id));
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    subjectInputRef.current?.focus({ preventScroll: true });
  }

  function cancelEdit() {
    setEditingReminderId(null);
    setSubject('');
    setDescription('');
    setPriority(String(nextPriority(reminders)));
    setMode('after');
    setDurationInput('00:10:00');
  }

  function exportReminders() {
    const payload: ReminderFile = {
      format: 'kromiq-reminders',
      version: 1,
      reminders: reminders.map(({ priority: savedPriority, subject: savedSubject, description: savedDescription, mode: savedMode, durationInput: savedDurationInput, durationSeconds: savedDurationSeconds, clockTime: savedClockTime, done }) => ({
        priority: savedPriority,
        subject: savedSubject,
        description: savedDescription,
        mode: savedMode,
        durationInput: savedDurationInput,
        durationSeconds: savedDurationSeconds,
        clockTime: savedClockTime,
        done,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kromiq-reminders-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(`${payload.reminders.length} reminder${payload.reminders.length === 1 ? '' : 's'} exported.`);
  }

  async function importReminders(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isReminderFile(parsed)) {
        setNotice('That file is not a valid Kromiq reminders export.');
        return;
      }
      const valid: ReminderFile['reminders'] = [];
      const invalidRows: number[] = [];
      parsed.reminders.forEach((reminder, index) => {
        if (validReminderInput(reminder)) valid.push(reminder);
        else invalidRows.push(index + 1);
      });
      setImportPreview({ fileName: file.name, valid, invalidRows });
    } catch {
      setNotice('The reminder file could not be opened.');
    } finally {
      event.target.value = '';
    }
  }

  function confirmImport() {
    if (!importPreview) return;
    const imported = importPreview.valid.map((reminder) => ({ ...makeReminder(reminder), done: reminder.done ?? false }));
    if (imported.length) {
      setReminders((current) => [...current, ...imported]);
      setPriority(String(nextPriority([...reminders, ...imported])));
    }
    const invalidCount = importPreview.invalidRows.length;
    setNotice(`${imported.length} reminder${imported.length === 1 ? '' : 's'} imported${invalidCount ? `; ${invalidCount} invalid row${invalidCount === 1 ? '' : 's'} skipped` : ''}. Relative timers restarted; clock reminders use their next occurrence.`);
    setImportPreview(null);
  }

  function completeReminder(id: string) {
    setReminders((current) => current.map((reminder) => reminder.id === id ? { ...reminder, done: true } : reminder));
  }

  function deleteReminder(id: string) {
    setReminders((current) => current.filter((reminder) => reminder.id !== id));
  }

  function requestReminderAction(id: string, action: PendingReminderAction['action'], pointerOverButton = false) {
    const timestamp = Date.now();
    const currentPending = pendingActions.find((pending) => pending.id === id && pending.action === action);
    if (currentPending && (currentPending.pausedRemainingMs !== null || currentPending.expiresAt > timestamp)) {
      setPendingActions((current) => current.filter((pending) => pending.id !== id || pending.action !== action));
      return;
    }
    setPendingActions((current) => [...current.filter((pending) => pending.id !== id || pending.action !== action), { id, action, expiresAt: timestamp + 3000, pausedRemainingMs: pointerOverButton ? 3000 : null }]);
    setNow(timestamp);
  }

  function pausePendingAction(id: string, action: PendingReminderAction['action']) {
    setPendingActions((current) => current.map((pending) => pending.id === id && pending.action === action && pending.pausedRemainingMs === null
      ? { ...pending, pausedRemainingMs: Math.max(0, pending.expiresAt - Date.now()) }
      : pending));
  }

  function resumePendingAction(id: string, action: PendingReminderAction['action']) {
    const timestamp = Date.now();
    setPendingActions((current) => current.map((pending) => pending.id === id && pending.action === action && pending.pausedRemainingMs !== null
      ? { ...pending, expiresAt: timestamp + pending.pausedRemainingMs, pausedRemainingMs: null }
      : pending));
    setNow(timestamp);
  }

  function togglePaused(id: string) {
    const timestamp = Date.now();
    setReminders((current) => current.map((reminder) => {
      if (reminder.id !== id || reminder.done) return reminder;
      if (reminder.pausedRemainingMs === null) {
        return { ...reminder, pausedRemainingMs: Math.max(0, reminder.dueAt - timestamp), notifiedAt: null };
      }
      return { ...reminder, dueAt: timestamp + reminder.pausedRemainingMs, pausedRemainingMs: null, notifiedAt: null };
    }));
  }

  function toggleReminderExpanded(id: string) {
    setExpandedReminderIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const sortedReminders = [...reminders].sort((left, right) => {
    if (left.done !== right.done) return Number(left.done) - Number(right.done);
    const order = sortMode === 'time'
      ? (left.pausedRemainingMs ?? left.dueAt - now) - (right.pausedRemainingMs ?? right.dueAt - now)
      : left.priority - right.priority;
    return order * (sortDirection === 'asc' ? 1 : -1) || left.dueAt - right.dueAt;
  });
  const dueReminders = reminders.filter((reminder) => !reminder.done && reminder.pausedRemainingMs === null && reminder.dueAt <= now);
  const activeCount = reminders.filter((reminder) => !reminder.done).length;
  const completedCount = reminders.length - activeCount;
  const visibleReminders = sortedReminders.filter((reminder) => {
    if (reminderFilter === 'active') return !reminder.done;
    if (reminderFilter === 'due') return !reminder.done && reminder.pausedRemainingMs === null && reminder.dueAt <= now;
    if (reminderFilter === 'completed') return reminder.done;
    return true;
  });
  const reminderFilters: Array<{ id: ReminderFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: reminders.length },
    { id: 'active', label: 'Active', count: activeCount },
    { id: 'due', label: 'Due', count: dueReminders.length },
    { id: 'completed', label: 'Completed', count: completedCount },
  ];
  const parsedDuration = parseDuration(durationInput);
  const durationValid = mode === 'clock' || parsedDuration !== null;

  function chooseSort(nextMode: SortMode) {
    if (sortMode === nextMode) setSortDirection((current) => current === 'asc' ? 'desc' : 'asc');
    else {
      setSortMode(nextMode);
      setSortDirection('asc');
    }
  }

  return (
    <section className="reminder-board">
      <header className="reminder-page-head">
            <div><h1>Reminders</h1></div>
        <div className="reminder-file-actions">
          <input ref={importRef} className="file-input-hidden" type="file" accept=".json,application/json" onChange={importReminders} />
          <button className="btn" onClick={() => importRef.current?.click()}><FileUp size={15} />Import file</button>
          <button className="btn" onClick={exportReminders} disabled={!reminders.length}><Download size={15} />Export reminders</button>
        </div>
      </header>

      <div className="reminder-layout">
        <form className="panel reminder-form" ref={formRef} onSubmit={addReminder}>
          <div className="panelhead"><div><div className="paneltitle">{editingReminderId ? 'Edit reminder' : 'New reminder'}</div></div></div>
          <div className="reminder-form-body">
            <label className="reminder-field"><span>Subject</span><input ref={subjectInputRef} value={subject} onChange={(event) => setSubject(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && event.shiftKey) { event.preventDefault(); richDescriptionRef.current?.focus(); } }} placeholder="What needs your attention?" maxLength={120} required /></label>
            <div className="reminder-field"><span>Description</span><RichDescriptionEditor key={editingReminderId ?? 'new'} editorRef={richDescriptionRef} value={description} onChange={setDescription} /></div>
            <div className="timer-priority-row">
              <div className={`schedule-option timer-option${mode === 'after' ? ' selected' : ''}`} tabIndex={0} role="group" aria-label={`Timer schedule${mode === 'after' ? ', selected' : ''}`} onClick={() => setMode('after')} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setMode('after'); } }}>
                <div className="schedule-option-title"><span>Timer</span>{mode === 'after' && <span className="schedule-selected-label">Selected</span>}</div>
                <DurationWheel value={durationInput} onChange={(value) => { setDurationInput(value); setMode('after'); }} />
              </div>
              <div className="reminder-field priority-field priority-side"><span>Priority</span><PriorityWheel value={priority} onChange={setPriority} /></div>
            </div>
            <div className={`schedule-option${mode === 'clock' ? ' selected' : ''}`} tabIndex={0} role="group" aria-label={`Clock schedule${mode === 'clock' ? ', selected' : ''}`} onClick={() => setMode('clock')} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setMode('clock'); } }}>
              <div className="schedule-option-title"><span>Clock</span>{mode === 'clock' && <span className="schedule-selected-label">Selected</span>}</div>
              <ClockPicker value={clockTime} onChange={(value) => { setClockTime(value); setMode('clock'); }} />
            </div>
            <div className="reminder-form-actions"><button className="btn primary reminder-submit" type="submit" disabled={!durationValid}>{editingReminderId ? <Check size={15} /> : <Plus size={15} />}{editingReminderId ? 'Save changes' : 'Add reminder'}</button>{editingReminderId && <button className="btn" type="button" onClick={cancelEdit}>Cancel</button>}</div>
          </div>
        </form>

        <section className="panel reminder-list-panel">
          <div className="reminder-queue-notices">
            <div className={`notification-state ${permission === 'granted' ? 'enabled' : ''}`}>
              {permission === 'granted' ? <BellRing size={14} /> : <Bell size={14} />}
              <span>{permission === 'granted' ? 'Desktop notifications enabled' : permission === 'denied' ? 'Desktop notifications blocked' : permission === 'unsupported' ? 'Desktop notifications unavailable' : 'Desktop notifications off'}</span>
              {permission !== 'granted' && permission !== 'unsupported' && <button onClick={enableNotifications}>{permission === 'denied' ? 'Enable sound' : 'Enable notifications and sound'}</button>}
            </div>
            {dueReminders.length > 0 && <div className="reminder-alert queue-due-alert" role="alert">
              <BellRing size={15} />
              <div><strong>{dueReminders.length === 1 ? 'Reminder due' : `${dueReminders.length} reminders due`}</strong><span>{dueReminders.map((reminder) => reminder.subject).join(' · ')}</span></div>
            </div>}
          </div>
          <div className="reminder-filters" role="group" aria-label="Filter reminders">
            {reminderFilters.map((filter) => <button key={filter.id} className={`reminder-filter${reminderFilter === filter.id ? ' selected' : ''}`} type="button" aria-pressed={reminderFilter === filter.id} onClick={() => setReminderFilter(filter.id)}><span>{filter.label}</span><span className="reminder-filter-count">{filter.count}</span></button>)}
          </div>
          <div className="reminder-columns">
            <button className="reminder-sort-heading" aria-sort={sortMode === 'priority' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'} onClick={() => chooseSort('priority')}>Priority{sortMode === 'priority' && (sortDirection === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}</button>
            <span>Reminder</span>
            <button className="reminder-sort-heading" aria-sort={sortMode === 'time' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'} onClick={() => chooseSort('time')}>Timer{sortMode === 'time' && (sortDirection === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}</button>
            <span>Controls</span>
          </div>
          {visibleReminders.length ? <div className="reminder-list">{visibleReminders.map((reminder) => {
            const isPaused = reminder.pausedRemainingMs !== null;
            const isDue = !reminder.done && !isPaused && reminder.dueAt <= now;
            const state = reminder.done ? 'completed' : isDue ? 'due' : isPaused ? 'paused' : 'running';
            const stateLabel = reminder.done ? 'Completed' : isDue ? 'Due' : isPaused ? 'Paused' : 'Running';
            const completePending = pendingActions.some((pending) => pending.id === reminder.id && pending.action === 'complete' && (pending.pausedRemainingMs !== null || pending.expiresAt > now));
            const deletePending = pendingActions.some((pending) => pending.id === reminder.id && pending.action === 'delete' && (pending.pausedRemainingMs !== null || pending.expiresAt > now));
            const expanded = expandedReminderIds.has(reminder.id);
            return <article id={`reminder-card-${reminder.id}`} className={`reminder-item${isDue ? ' due' : ''}${reminder.done ? ' completed' : ''}${highlightedReminderId === reminder.id ? ' notification-highlight' : ''}`} key={reminder.id}>
              <div className="priority-cell"><span className={reminder.priority <= 0 ? 'priority-high' : ''}>{reminder.priority}</span></div>
              <div className="reminder-copy"><div className="reminder-heading"><button className="reminder-subject" aria-expanded={expanded} aria-controls={`reminder-details-${reminder.id}`} onClick={() => toggleReminderExpanded(reminder.id)}><span>{reminder.subject}</span>{expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button><span className={`reminder-state ${state}`}><span aria-hidden="true" />{stateLabel}</span></div></div>
              <div className={`remaining-time${isDue ? ' due' : ''}`}>{reminder.done ? '—' : isDue ? overdueLabel(reminder.dueAt, now) : isPaused ? durationLabel(reminder.pausedRemainingMs ?? 0) : remainingLabel(reminder.dueAt, now)}</div>
              <div className="reminder-actions"><button className="icon-action edit-action" aria-label={`Edit ${reminder.subject}`} title="Edit reminder" onClick={() => editReminder(reminder)}><Pencil size={15} /></button>{!reminder.done && <><button className="icon-action pause-action" aria-label={`${isPaused ? 'Resume' : 'Pause'} ${reminder.subject}`} title={isPaused ? 'Resume timer' : 'Pause timer'} onClick={() => togglePaused(reminder.id)}>{isPaused ? <Play size={15} /> : <Pause size={15} />}</button><button className={`icon-action complete-action${completePending ? ' confirming' : ''}`} aria-label={completePending ? `Cancel scheduled completion for ${reminder.subject}` : `Complete ${reminder.subject}`} title={completePending ? 'Cancel completion' : 'Mark complete'} onMouseEnter={() => pausePendingAction(reminder.id, 'complete')} onMouseLeave={() => resumePendingAction(reminder.id, 'complete')} onClick={(event) => requestReminderAction(reminder.id, 'complete', event.currentTarget.matches(':hover'))}><Check size={16} /></button></>}<button className={`icon-action delete-action${deletePending ? ' confirming' : ''}`} aria-label={deletePending ? `Cancel scheduled deletion for ${reminder.subject}` : `Delete ${reminder.subject}`} title={deletePending ? 'Cancel deletion' : 'Delete reminder'} onMouseEnter={() => pausePendingAction(reminder.id, 'delete')} onMouseLeave={() => resumePendingAction(reminder.id, 'delete')} onClick={(event) => requestReminderAction(reminder.id, 'delete', event.currentTarget.matches(':hover'))}><Trash2 size={16} /></button></div>
              {expanded && <div className="reminder-details" id={`reminder-details-${reminder.id}`}>{reminder.description && <RichDescriptionView value={reminder.description} allowCopy />}<div className="reminder-meta"><span><Clock3 size={12} />{reminder.mode === 'after' ? `After ${durationLabel(reminder.durationSeconds * 1000)}` : `At ${reminder.clockTime}`}</span><span>Due {clockLabel(reminder.dueAt)}</span></div></div>}
            </article>;
          })}</div> : <div className="reminder-empty"><Clock3 size={21} /><strong>{reminders.length ? `No ${reminderFilter} reminders` : 'No reminders yet'}</strong><span>{reminders.length ? 'Choose another filter to see more reminders.' : 'Add one here or import a saved reminder file.'}</span></div>}
        </section>
      </div>
      {importPreview && <div className="import-preview-backdrop">
        <section className="import-preview" role="dialog" aria-modal="true" aria-labelledby="import-preview-title">
          <div className="import-preview-head"><div><h2 id="import-preview-title">Review import</h2><span>{importPreview.fileName}</span></div><button className="btn" type="button" onClick={() => setImportPreview(null)}>Close</button></div>
          <div className="import-preview-summary"><span className="import-ready-count">{importPreview.valid.length} ready to import</span><span className={importPreview.invalidRows.length ? 'import-invalid-count has-invalid' : 'import-invalid-count'}>{importPreview.invalidRows.length} invalid</span></div>
          {importPreview.valid.length > 0 && <div className="import-preview-list" aria-label="Reminders ready to import">{importPreview.valid.map((reminder, index) => <div className="import-preview-row" key={`${reminder.subject}-${index}`}><strong>{reminder.subject}</strong><span>Priority {reminder.priority}</span><span>{reminder.mode === 'after' ? `After ${durationLabel(reminder.durationSeconds * 1000)}` : `At ${reminder.clockTime}`}</span>{reminder.done && <span className="import-completed-tag">Completed</span>}</div>)}</div>}
          {importPreview.invalidRows.length > 0 && <div className="import-invalid-detail"><strong>Invalid rows will be skipped</strong><span>Row{importPreview.invalidRows.length === 1 ? '' : 's'} {importPreview.invalidRows.slice(0, 12).join(', ')}{importPreview.invalidRows.length > 12 ? ` and ${importPreview.invalidRows.length - 12} more` : ''} {importPreview.invalidRows.length === 1 ? 'is' : 'are'} missing required fields or contain invalid values.</span></div>}
          {importPreview.valid.length === 0 && importPreview.invalidRows.length === 0 && <div className="import-preview-empty">This export contains no reminders.</div>}
          <div className="import-preview-actions"><button className="btn" type="button" onClick={() => setImportPreview(null)}>Cancel</button><button className="btn primary" type="button" disabled={!importPreview.valid.length} onClick={confirmImport}>Add {importPreview.valid.length} reminder{importPreview.valid.length === 1 ? '' : 's'}</button></div>
        </section>
      </div>}
      {notice && <div className="reminder-feedback" role="status">{notice}</div>}
    </section>
  );
}
