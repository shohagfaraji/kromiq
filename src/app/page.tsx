'use client';

import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Copy,
  LoaderCircle,
  Moon,
  Sun,
  WandSparkles,
} from 'lucide-react';
import ReminderBoard from './reminder-board';

type Day = {
  date: string;
  weekday: string;
  l1: string;
  l2: string;
  weekend: boolean;
};
type Result = {
  status: string;
  message: string;
  days: Day[];
  validation_errors: string[];
  solver_status?: string;
  hard_constraint_violations: string[];
  quality_optimality_proven?: boolean;
};
type CalendarSelection = { people: string[]; weekdays: string[] };
type InputMode = 'generate' | 'review';

const monthNames = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const weekdays = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

function parseExistingRoster(text: string): { days: Day[]; errors: string[] } {
  const lines = text.split(/\r?\n/);
  const days: Day[] = [];
  const errors: string[] = [];
  const seenDates = new Set<string>();
  let rosterMonth: number | null = null;
  let rosterYear: number | null = null;

  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    let cells: string[];
    if (line.includes('|')) {
      cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    } else if (line.includes('\t')) {
      cells = line.split('\t').map((cell) => cell.trim());
    } else {
      cells = line.split(/\s{2,}/).map((cell) => cell.trim());
    }
    if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
    if (/^(date|on.call date)$/i.test(cells[0] ?? '')) continue;
    if (cells.length < 4) {
      errors.push(`Row ${index + 1}: expected Date, Day, L1, and L2 columns.`);
      continue;
    }

    const dateText = cells[0];
    let parsedYear: number;
    let parsedMonth: number;
    let parsedDay: number;
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(dateText);
    const named = /^(\d{1,2})[-\s/]([A-Za-z]{3,9})[-\s/](\d{2,4})$/.exec(dateText);
    if (iso) {
      parsedYear = Number(iso[1]);
      parsedMonth = Number(iso[2]);
      parsedDay = Number(iso[3]);
    } else if (named) {
      parsedDay = Number(named[1]);
      parsedMonth = monthNames.findIndex((monthName) => monthName.toLowerCase().startsWith(named[2].toLowerCase())) + 1;
      parsedYear = Number(named[3]);
      if (parsedYear < 100) parsedYear += 2000;
    } else {
      errors.push(`Row ${index + 1}: could not read date '${dateText}'.`);
      continue;
    }
    const dateCheck = new Date(Date.UTC(parsedYear, parsedMonth - 1, parsedDay));
    if (parsedMonth < 1 || parsedDay < 1 || dateCheck.getUTCFullYear() !== parsedYear || dateCheck.getUTCMonth() !== parsedMonth - 1 || dateCheck.getUTCDate() !== parsedDay) {
      errors.push(`Row ${index + 1}: '${dateText}' is not a valid calendar date.`);
      continue;
    }
    if (rosterMonth === null) {
      rosterMonth = parsedMonth;
      rosterYear = parsedYear;
    } else if (rosterMonth !== parsedMonth || rosterYear !== parsedYear) {
      errors.push(`Row ${index + 1}: all pasted dates must be in the same month.`);
      continue;
    }

    const dayDate = new Date(Date.UTC(parsedYear, parsedMonth - 1, parsedDay));
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(dayDate);
    const suppliedWeekday = cells[1].trim();
    if (suppliedWeekday && suppliedWeekday.toLowerCase() !== weekday.toLowerCase()) {
      errors.push(`Row ${index + 1}: ${dateText} is ${weekday}, not ${suppliedWeekday}.`);
      continue;
    }
    const isoDate = `${parsedYear}-${String(parsedMonth).padStart(2, '0')}-${String(parsedDay).padStart(2, '0')}`;
    if (seenDates.has(isoDate)) {
      errors.push(`Row ${index + 1}: date ${dateText} is duplicated.`);
      continue;
    }
    const firstName = (value: string) => value.replace(/\([^)]*\)/g, '').trim().split(/\s+/)[0] ?? '';
    const l1 = firstName(cells[2]);
    const l2 = firstName(cells[3]);
    if (!l1 || !l2) {
      errors.push(`Row ${index + 1}: both L1 and L2 names are required.`);
      continue;
    }
    seenDates.add(isoDate);
    days.push({ date: isoDate, weekday, l1, l2, weekend: dayDate.getUTCDay() === 5 || dayDate.getUTCDay() === 6 });
  }

  if (days.length === 0 && errors.length === 0) errors.push('Paste at least one roster row.');
  days.sort((left, right) => left.date.localeCompare(right.date));
  return { days, errors };
}

function defaultBangladeshPeriod() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  let year = part('year');
  let month = part('month');
  if (part('day') > 20) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return { year, month };
}

export default function Home() {
  const initialPeriod = defaultBangladeshPeriod();
  const [month, setMonth] = useState(initialPeriod.month);
  const [year, setYear] = useState(initialPeriod.year);
  const [paste, setPaste] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [calendarSelection, setCalendarSelection] = useState<CalendarSelection>({ people: [], weekdays: [] });
  const [copied, setCopied] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('generate');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [screen, setScreen] = useState<'roster' | 'reminders'>('reminders');

  useEffect(() => {
    if (window.localStorage.getItem('kromiq-theme') === 'dark') {
      setTheme('dark');
      document.documentElement.dataset.theme = 'dark';
    }
  }, []);

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem('kromiq-theme', nextTheme);
  }

  const firstWeekday = (new Date(year, month - 1, 1).getDay() - 5 + 7) % 7;
  const periods = Array.from({ length: 13 * 12 }, (_, index) => {
    const offset = index - 6 * 12;
    const date = new Date(year, offset, 1);
    return { year: date.getFullYear(), month: date.getMonth() + 1 };
  });
  const reviewPlaceholder = [
    { l1: 'Alice (019XXXXXXXX)', l2: 'Bob (019XXXXXXXX)' },
    { l1: 'Bob (019XXXXXXXX)', l2: 'Alice (019XXXXXXXX)' },
  ].map((assignments, index) => {
    const day = index + 1;
    const date = new Date(Date.UTC(year, month - 1, day));
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(date);
    const dateLabel = `${day}-${monthNames[month - 1].slice(0, 3)}-${String(year).slice(-2)}`;
    return `${dateLabel}\t${weekday}\t${assignments.l1}\t${assignments.l2}`;
  }).join('\n');

  function setPeriod(nextYear: number, nextMonth: number) {
    setYear(nextYear);
    setMonth(nextMonth);
    setResult(null);
    setNotice('');
  }

  function moveMonth(offset: number) {
    const next = new Date(year, month - 1 + offset, 1);
    setPeriod(next.getFullYear(), next.getMonth() + 1);
  }

  function dutyClass(name: string, duty: 'l1' | 'l2') {
    const selected = calendarSelection.people.includes(name);
    const faded = calendarSelection.people.length > 0 && !selected;
    return `duty-chip ${duty}${selected ? ' selected' : ''}${faded ? ' faded' : ''}`;
  }

  function togglePerson(name: string) {
    setCalendarSelection((current) => ({
      ...current,
      people: current.people.includes(name)
        ? current.people.filter((person) => person !== name)
        : [...current.people, name],
    }));
  }

  function toggleWeekday(day: string) {
    setCalendarSelection((current) => ({
      ...current,
      weekdays: current.weekdays.includes(day)
        ? current.weekdays.filter((weekday) => weekday !== day)
        : [...current.weekdays, day],
    }));
  }

  async function copyRosterForExcel(days: Day[]) {
    const lines = [
      ['Date', 'Day', 'L1', 'L2'],
      ...days.map((day) => [
        `${year}-${String(month).padStart(2, '0')}-${day.date.slice(-2)}`,
        day.weekday,
        day.l1,
        day.l2,
      ]),
    ];
    const text = lines.map((line) => line.join('\t')).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice('Could not copy the table. Allow clipboard access and try again.');
    }
  }

  async function generate() {
    if (inputMode === 'review') {
      const imported = parseExistingRoster(paste);
      if (imported.errors.length > 0) {
        setNotice('');
        setResult({ status: 'invalid_input', message: 'Fix the pasted roster rows below.', validation_errors: imported.errors, days: [], hard_constraint_violations: [] });
        return;
      }
      const importedDate = new Date(`${imported.days[0].date}T00:00:00Z`);
      setMonth(importedDate.getUTCMonth() + 1);
      setYear(importedDate.getUTCFullYear());
      setCalendarSelection({ people: [], weekdays: [] });
      setNotice('Existing roster loaded. Names are shortened to the first word.');
      setResult({ status: 'valid', message: 'Existing roster loaded.', days: imported.days, validation_errors: [], hard_constraint_violations: [] });
      return;
    }
    setBusy(true);
    setNotice('');
    setResult(null);
    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: paste,
          year,
          month,
          weekend_weekdays: [4, 5],
          time_limit_seconds: 10,
        }),
      });
      const data = await response.json() as Partial<Result>;
      if (typeof data.status !== 'string' || typeof data.message !== 'string') {
        setNotice('The scheduling service returned an unexpected response. Check the deployment logs.');
        return;
      }
      setResult(data as Result);
      if (data.status === 'valid') setNotice(data.message);
      else setNotice('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Roster generation failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand"><span className="brandmark">k</span>kromiq</div>
        <div className="navlabel">WORKSPACE</div>
        <button className={`navitem${screen === 'reminders' ? ' active' : ''}`} onClick={() => setScreen('reminders')}><CalendarDays size={16} />Reminders</button>
        <button className={`navitem${screen === 'roster' ? ' active' : ''}`} onClick={() => setScreen('roster')}><ClipboardList size={16} />Roster builder</button>
        <button className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} aria-pressed={theme === 'dark'}>
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>
        <div className="sidebottom">Monthly on-call planning<br /><span style={{ color: '#adb5af' }}>Constraint-based scheduling</span></div>
      </aside>

      <main className="main">
        <div hidden={screen !== 'roster'}>
        <>
        <div className="input-assignments-grid" aria-busy={busy}>
        <section className="panel input-panel">
          <div className="panelhead">
            <div><div className="paneltitle">{inputMode === 'generate' ? 'Team input' : 'Existing roster'}</div><div className="panelhint">{inputMode === 'generate' ? 'Paste team quotas copied from your spreadsheet.' : 'Paste the existing daily roster copied from Excel.'}</div></div>
            <div className="input-tools">
              <div className="period-control">
                <button className="btn period-arrow" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={16} /></button>
                <label className="monthpick">
                  <CalendarDays size={15} />
                  <select
                    aria-label="Roster month"
                    value={`${year}-${String(month).padStart(2, '0')}`}
                    onChange={(event) => {
                      const [nextYear, nextMonth] = event.target.value.split('-').map(Number);
                      setPeriod(nextYear, nextMonth);
                    }}
                  >
                    {periods.map((period) => (
                      <option key={`${period.year}-${period.month}`} value={`${period.year}-${String(period.month).padStart(2, '0')}`}>
                        {monthNames[period.month - 1]} {period.year}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn period-arrow" aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight size={16} /></button>
              </div>
              <div className="mode-switch"><button className={inputMode === 'generate' ? 'active' : ''} onClick={() => { setInputMode('generate'); setResult(null); setNotice(''); }}>Generate</button><button className={inputMode === 'review' ? 'active' : ''} onClick={() => { setInputMode('review'); setResult(null); setNotice(''); }}>Review existing</button></div>
            </div>
          </div>
          <div className="panelbody">
            <div className="sectionrow">
              <span className="eyebrow">{inputMode === 'generate' ? 'WEEKEND QUOTA · L1 QUOTA · L2 QUOTA · NAME · LEAVE DAYS' : 'DATE · DAY · L1 · L2'}</span>
            </div>
            <textarea
              className="textarea"
              rows={15}
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
              placeholder={inputMode === 'generate' ? '0\t5\t2\tAlex Morgan\t03 12 13\n1\t3\t2\tJamie Lee\t08 09' : reviewPlaceholder}
              aria-label={inputMode === 'generate' ? 'Paste team members' : 'Paste existing roster'}
            />
            <div className="hint">{inputMode === 'generate' ? 'Columns: weekend quota, L1 quota, L2 quota, name, then leave day numbers. Tabs from Excel work directly. Leave the final column blank when there are no leave dates.' : 'Paste Date, Day, L1, and L2 columns. Tab-separated Excel rows and pipe-separated tables are supported.'}</div>
            <div className="actions">
              <button className="btn primary generate-button" onClick={generate} disabled={busy || !paste.trim()}>
                {busy ? <LoaderCircle className="spin" size={15} /> : inputMode === 'generate' ? <WandSparkles size={14} /> : <CalendarDays size={14} />}
                {busy ? 'Building roster…' : inputMode === 'generate' ? 'Generate roster' : 'View pasted roster'}
                {!busy && <ArrowRight size={14} className="button-arrow" />}
              </button>
            </div>
            {notice && <div className={result?.status === 'valid' ? 'successbox' : 'errorbox'} role={result?.status === 'valid' ? 'status' : 'alert'} style={{ marginTop: 14 }}>
              {result?.status === 'valid' && <CircleCheck size={16} aria-hidden="true" />}<span>{notice}</span>
            </div>}
          </div>
        </section>
        <section className="panel result-panel assignment-panel">
          <div className="panelhead">
            <div>
              <div className="paneltitle">Daily assignments</div>
              <div className="panelhint">{result?.status === 'valid' ? 'L1 and L2 are labeled separately for every day.' : 'The roster table will appear here after generation or review.'}</div>
            </div>
            {result?.status === 'valid' && <button className={`btn copy-button${copied ? ' copied' : ''}`} onClick={() => copyRosterForExcel(result.days)}>{copied ? <CircleCheck size={14} /> : <Copy size={14} />}{copied ? 'Copied to clipboard' : 'Copy for Excel'}</button>}
          </div>
          {result?.status === 'valid' && result.days.length > 0 ? <div className="resulttable"><table><thead><tr><th>Date</th><th>Day</th><th>L1</th><th>L2</th></tr></thead>
            <tbody>{result.days.map((day) => <tr className={calendarSelection.weekdays.includes(day.weekday.slice(0, 3)) ? 'day-row-selected' : ''} key={day.date}><td>{day.date.slice(-2)}</td><td>{day.weekday.slice(0, 3)}</td><td><button className={dutyClass(day.l1, 'l1')} onClick={() => togglePerson(day.l1)}><b>L1</b><span>{day.l1}</span></button></td><td><button className={dutyClass(day.l2, 'l2')} onClick={() => togglePerson(day.l2)}><b>L2</b><span>{day.l2}</span></button></td></tr>)}</tbody>
          </table></div> : <div className="assignment-empty" role={busy ? 'status' : undefined}>{busy ? <LoaderCircle className="spin" size={20} /> : <CalendarDays size={19} />}<span>{busy ? 'Creating daily assignments…' : 'No roster to display yet'}</span></div>}
        </section>
        </div>

        {result?.status === 'valid' && result.days?.length > 0 && <>
          <div className="sectionrow result-heading">
            <div>
              <div className="paneltitle">{inputMode === 'review' ? 'Pasted roster' : 'Generated roster'}</div>
              <div className="panelhint">{inputMode === 'review' ? 'Existing assignments from your spreadsheet.' : `Hard constraints checked · ${result.quality_optimality_proven ? 'Optimal solution proven' : 'Best feasible schedule found'} · exact quotas enforced`}</div>
            </div>
            <div className="result-tools"><span className="status-tag"><span />{inputMode === 'review' ? 'Loaded' : 'Schedule ready'}</span><div className="duty-legend"><span className="legend-l1">L1 · Primary</span><span className="legend-l2">L2 · Secondary</span></div></div>
          </div>
          <div className="resultgrid">
            <section className="panel result-panel"><div className="panelhead"><div><div className="paneltitle">Calendar</div><div className="panelhint">Select a name to highlight it across both views.</div></div></div><div className="panelbody"><div className="calendar">
              {weekdays.map((day) => <button className={`calhead ${calendarSelection.weekdays.includes(day) ? 'active' : ''}`} key={day} onClick={() => toggleWeekday(day)} aria-pressed={calendarSelection.weekdays.includes(day)}>{day}</button>)}
              {Array.from({ length: firstWeekday }, (_, index) => <div className={`calendar-empty ${calendarSelection.weekdays.includes(weekdays[index]) ? 'day-col-selected' : ''}`} key={`blank-${index}`} />)}
              {result.days.map((day) => <div className={`calday ${day.weekend ? 'weekend' : ''} ${calendarSelection.weekdays.includes(day.weekday.slice(0, 3)) ? 'day-col-selected' : ''}`} key={day.date}>
                <div className="caldate">{Number(day.date.slice(-2))}</div>
                <div className="calduties">
                  <button className={dutyClass(day.l1, 'l1')} onClick={() => togglePerson(day.l1)} aria-label={`L1 primary: ${day.l1} on ${day.date}`}><b>L1</b><span>{day.l1}</span></button>
                  <button className={dutyClass(day.l2, 'l2')} onClick={() => togglePerson(day.l2)} aria-label={`L2 secondary: ${day.l2} on ${day.date}`}><b>L2</b><span>{day.l2}</span></button>
                </div>
              </div>)}
            </div></div></section>
          </div>
        </>}

        {result && result.status !== 'valid' && <div className="errorbox">
          <strong>{(result.status || 'request_error').replaceAll('_', ' ')}</strong> · {result.message || 'The scheduler request failed.'}
          {result.validation_errors?.map((error, index) => <div key={index}>• {error}</div>)}
        </div>}
        <div className="footer">Kromiq scheduling engine · CP-SAT optimization · All dates use the selected calendar month</div>
        </>
        </div>
        <div hidden={screen !== 'reminders'}><ReminderBoard onReminderDue={() => setScreen('reminders')} onReminderOpen={() => setScreen('reminders')} /></div>
      </main>
    </div>
  );
}
