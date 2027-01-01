'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Bold,
  Check,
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
  const withoutActiveContent = value.replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const allowed = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ul', 'ol', 'li', 'p', 'div', 'br', 'span', 'font']);
  return withoutActiveContent.replace(/<\/?([a-z][\w-]*)\b([^>]*)>/gi, (tag, rawName: string, attributes: string) => {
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
}

function RichDescriptionEditor({ value, onChange, editorRef }: { value: string; onChange: (value: string) => void; editorRef: React.RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = sanitizeDescriptionHtml(value);
  }, []);

  function format(command: string, argument?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, argument);
    if (editorRef.current) onChange(sanitizeDescriptionHtml(editorRef.current.innerHTML));
  }

  const buttons = [
    { label: 'Bold', icon: <Bold size={14} />, command: 'bold' },
    { label: 'Italic', icon: <Italic size={14} />, command: 'italic' },
    { label: 'Strike through', icon: <Strikethrough size={14} />, command: 'strikeThrough' },
    { label: 'Bulleted list', icon: <List size={14} />, command: 'insertUnorderedList' },
    { label: 'Numbered list', icon: <ListOrdered size={14} />, command: 'insertOrderedList' },
  ];

  return <div className="rich-editor">
    <div className="rich-toolbar" role="toolbar" aria-label="Description formatting">
      {buttons.map((button) => <button key={button.command} type="button" title={button.label} aria-label={button.label} onMouseDown={(event) => event.preventDefault()} onClick={() => format(button.command)}>{button.icon}</button>)}
      <span className="rich-toolbar-divider" />
      <button type="button" title="Smaller text" aria-label="Smaller text" onMouseDown={(event) => event.preventDefault()} onClick={() => format('fontSize', '2')}>A−</button>
      <button type="button" title="Normal text size" aria-label="Normal text size" onMouseDown={(event) => event.preventDefault()} onClick={() => format('fontSize', '3')}>A</button>
      <button type="button" title="Larger text" aria-label="Larger text" onMouseDown={(event) => event.preventDefault()} onClick={() => format('fontSize', '5')}>A+</button>
    </div>
    <div
      ref={editorRef}
      className="rich-description"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label="Reminder description"
      aria-multiline="true"
      data-placeholder="Add any details you will need later"
      onInput={(event) => onChange(sanitizeDescriptionHtml(event.currentTarget.innerHTML))}
      onPaste={(event) => {
        event.preventDefault();
        const html = event.clipboardData.getData('text/html');
        const text = event.clipboardData.getData('text/plain');
        document.execCommand('insertHTML', false, html ? sanitizeDescriptionHtml(html) : text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>'));
        if (editorRef.current) onChange(sanitizeDescriptionHtml(editorRef.current.innerHTML));
      }}
    />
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

export default function ReminderBoard({ onReminderDue }: { onReminderDue: () => void }) {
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
  const [notice, setNotice] = useState('');
  const [pendingActions, setPendingActions] = useState<PendingReminderAction[]>([]);
  const [expandedReminderIds, setExpandedReminderIds] = useState<Set<string>>(() => new Set());
  const [permission, setPermission] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const remindersRef = useRef<Reminder[]>([]);
  const audioRef = useRef<AudioContext | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const subjectInputRef = useRef<HTMLInputElement>(null);
  const richDescriptionRef = useRef<HTMLDivElement>(null);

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
            body: reminder.description || 'This reminder is due now.',
            tag: `kromiq-reminder-${reminder.id}`,
            requireInteraction: true,
          });
          notification.onclick = () => {
            window.focus();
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
        ? { ...reminder, priority: parsedPriority, subject: subject.trim(), description: sanitizeDescriptionHtml(description), mode, durationInput: durationInput.trim(), durationSeconds: parsedDuration ?? 0, clockTime, dueAt: scheduleTime(mode, parsedDuration ?? 0, clockTime), notifiedAt: null, pausedRemainingMs: null }
        : reminder);
      setReminders(updated);
      setPriority(String(nextPriority(updated, parsedPriority + 1)));
      setEditingReminderId(null);
      setSubject('');
      setDescription('');
      setNotice('Reminder updated. Its schedule restarted.');
      return;
    }
    const item = makeReminder({ priority: parsedPriority, subject: subject.trim(), description: sanitizeDescriptionHtml(description), mode, durationInput: durationInput.trim(), durationSeconds: parsedDuration ?? 0, clockTime });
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
    setDescription(sanitizeDescriptionHtml(reminder.description));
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
      if (!isReminderFile(parsed) || !parsed.reminders.every(validReminderInput)) {
        setNotice('That file is not a valid Kromiq reminders export.');
        return;
      }
      const imported = parsed.reminders.map((reminder) => ({ ...makeReminder({ ...reminder, description: sanitizeDescriptionHtml(reminder.description) }), done: reminder.done ?? false }));
      setReminders((current) => [...current, ...imported]);
      setPriority(String(nextPriority([...reminders, ...imported])));
      setNotice(`${imported.length} reminder${imported.length === 1 ? '' : 's'} imported. Relative timers restarted; clock reminders use their next occurrence.`);
    } catch {
      setNotice('The reminder file could not be opened.');
    } finally {
      event.target.value = '';
    }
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
          <button className="btn" onClick={exportReminders} disabled={!activeCount}><Download size={15} />Export reminders</button>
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
          <div className="panelhead reminder-list-head"><div><div className="paneltitle">Reminder queue <span className="reminder-count">{activeCount}</span></div></div></div>
          <div className="reminder-columns">
            <button className="reminder-sort-heading" aria-sort={sortMode === 'priority' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'} onClick={() => chooseSort('priority')}>Priority{sortMode === 'priority' && (sortDirection === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}</button>
            <span>Reminder</span>
            <button className="reminder-sort-heading" aria-sort={sortMode === 'time' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'} onClick={() => chooseSort('time')}>Time left{sortMode === 'time' && (sortDirection === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}</button>
            <span>Controls</span>
          </div>
          {sortedReminders.length ? <div className="reminder-list">{sortedReminders.map((reminder) => {
            const isPaused = reminder.pausedRemainingMs !== null;
            const isDue = !reminder.done && !isPaused && reminder.dueAt <= now;
            const completePending = pendingActions.some((pending) => pending.id === reminder.id && pending.action === 'complete' && (pending.pausedRemainingMs !== null || pending.expiresAt > now));
            const deletePending = pendingActions.some((pending) => pending.id === reminder.id && pending.action === 'delete' && (pending.pausedRemainingMs !== null || pending.expiresAt > now));
            const expanded = expandedReminderIds.has(reminder.id);
            return <article className={`reminder-item${isDue ? ' due' : ''}${reminder.done ? ' completed' : ''}`} key={reminder.id}>
              <div className="priority-cell"><span className={reminder.priority <= 0 ? 'priority-high' : ''}>{reminder.priority}</span></div>
              <div className="reminder-copy"><button className="reminder-subject" aria-expanded={expanded} aria-controls={`reminder-details-${reminder.id}`} onClick={() => toggleReminderExpanded(reminder.id)}><span>{reminder.subject}</span>{expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button></div>
              <div className={`remaining-time${isDue ? ' due' : ''}`}>{reminder.done ? 'Complete' : isPaused ? `Paused · ${durationLabel(reminder.pausedRemainingMs ?? 0)}` : remainingLabel(reminder.dueAt, now)}</div>
              <div className="reminder-actions"><button className="icon-action edit-action" aria-label={`Edit ${reminder.subject}`} title="Edit reminder" onClick={() => editReminder(reminder)}><Pencil size={15} /></button>{!reminder.done && <><button className="icon-action pause-action" aria-label={`${isPaused ? 'Resume' : 'Pause'} ${reminder.subject}`} title={isPaused ? 'Resume timer' : 'Pause timer'} onClick={() => togglePaused(reminder.id)}>{isPaused ? <Play size={15} /> : <Pause size={15} />}</button><button className={`icon-action complete-action${completePending ? ' confirming' : ''}`} aria-label={completePending ? `Cancel scheduled completion for ${reminder.subject}` : `Complete ${reminder.subject}`} title={completePending ? 'Cancel completion' : 'Mark complete'} onMouseEnter={() => pausePendingAction(reminder.id, 'complete')} onMouseLeave={() => resumePendingAction(reminder.id, 'complete')} onClick={(event) => requestReminderAction(reminder.id, 'complete', event.currentTarget.matches(':hover'))}><Check size={16} /></button></>}<button className={`icon-action delete-action${deletePending ? ' confirming' : ''}`} aria-label={deletePending ? `Cancel scheduled deletion for ${reminder.subject}` : `Delete ${reminder.subject}`} title={deletePending ? 'Cancel deletion' : 'Delete reminder'} onMouseEnter={() => pausePendingAction(reminder.id, 'delete')} onMouseLeave={() => resumePendingAction(reminder.id, 'delete')} onClick={(event) => requestReminderAction(reminder.id, 'delete', event.currentTarget.matches(':hover'))}><Trash2 size={16} /></button></div>
              {expanded && <div className="reminder-details" id={`reminder-details-${reminder.id}`}>{reminder.description && <div className="reminder-rich-content" dangerouslySetInnerHTML={{ __html: sanitizeDescriptionHtml(reminder.description) }} />}<div className="reminder-meta"><span><Clock3 size={12} />{reminder.mode === 'after' ? `After ${durationLabel(reminder.durationSeconds * 1000)}` : `At ${reminder.clockTime}`}</span><span>Due {clockLabel(reminder.dueAt)}</span></div></div>}
            </article>;
          })}</div> : <div className="reminder-empty"><Clock3 size={21} /><strong>No reminders yet</strong><span>Add one here or import a saved reminder file.</span></div>}
        </section>
      </div>
      {notice && <div className="reminder-feedback" role="status">{notice}</div>}
    </section>
  );
}
