'use client';

import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Copy,
  Settings2,
  Users,
  WandSparkles,
} from 'lucide-react';

type Day = {
  date: string;
  weekday: string;
  l1: string;
  l2: string;
  weekend: boolean;
};
type PenaltyDetail = { description: string; penalty: number };
type PenaltyCategory = { penalty: number; details: PenaltyDetail[] };
type Workload = {
  id: string;
  name: string;
  role: string;
  l1_quota: number;
  l1_count: number;
  l2_quota: number;
  l2_count: number;
  weekend_quota: number;
  weekend_count: number;
  combined_assignments: number;
  average_l1_gap: number | null;
  minimum_l1_gap: number | null;
  leave_proximity_penalty: number;
};
type Result = {
  status: string;
  message: string;
  days: Day[];
  validation_errors: string[];
  solver_status?: string;
  hard_constraint_violations: string[];
  quality_optimality_proven?: boolean;
  penalties?: {
    total: number;
    l1_spacing: PenaltyCategory;
    leave_proximity: PenaltyCategory;
  };
  workloads?: Workload[];
};
type CalendarSelection = { people: string[]; weekdays: string[] };

const monthNames = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const weekdays = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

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

function WorkloadAnalysis({ workloads }: { workloads: Workload[] }) {
  const maxCombined = Math.max(1, ...workloads.map((person) => person.combined_assignments));
  const l1Total = workloads.reduce((sum, person) => sum + person.l1_count, 0);
  const l2Total = workloads.reduce((sum, person) => sum + person.l2_count, 0);
  const weekendTotal = workloads.reduce((sum, person) => sum + person.weekend_count, 0);

  return <>
    <section className="stats workload-stats">
      <div className="stat"><div className="statlabel">TEAM MEMBERS</div><div className="statvalue">{workloads.length}</div><div className="statnote">Included in this roster</div></div>
      <div className="stat"><div className="statlabel">L1 ASSIGNMENTS</div><div className="statvalue">{l1Total}</div><div className="statnote">Exact monthly quota coverage</div></div>
      <div className="stat"><div className="statlabel">L2 ASSIGNMENTS</div><div className="statvalue">{l2Total}</div><div className="statnote">Exact monthly quota coverage</div></div>
      <div className="stat"><div className="statlabel">WEEKEND L1</div><div className="statvalue">{weekendTotal}</div><div className="statnote">Friday and Saturday assignments</div></div>
    </section>
    <section className="panel workload-panel">
      <div className="panelhead">
        <div><div className="paneltitle">Per-person workload</div><div className="panelhint">Counts are shown against each person’s configured quota. Gaps use calendar days between L1 duties.</div></div>
        <div className="duty-legend"><span className="legend-l1">L1</span><span className="legend-l2">L2</span></div>
      </div>
      <div className="workload-table-scroll"><table className="workload-table">
        <thead><tr><th>Person</th><th>Duty mix</th><th>L1 / quota</th><th>L2 / quota</th><th>Weekend / quota</th><th>Combined</th><th>Avg L1 gap</th><th>Min L1 gap</th><th>Leave penalty</th></tr></thead>
        <tbody>{workloads.map((person) => <tr key={person.id}>
          <td><strong>{person.name}</strong><span className="workload-role">{person.role}</span></td>
          <td><div className="workload-meter" title={`L1 ${person.l1_count}, L2 ${person.l2_count}`}><span className="workload-meter-l1" style={{ width: `${person.l1_count / maxCombined * 100}%` }} /><span className="workload-meter-l2" style={{ width: `${person.l2_count / maxCombined * 100}%` }} /></div></td>
          <td><b>{person.l1_count}</b><span className="quota-muted"> / {person.l1_quota}</span></td>
          <td><b>{person.l2_count}</b><span className="quota-muted"> / {person.l2_quota}</span></td>
          <td><b>{person.weekend_count}</b><span className="quota-muted"> / {person.weekend_quota}</span></td>
          <td><b>{person.combined_assignments}</b></td>
          <td>{person.average_l1_gap === null ? '—' : `${person.average_l1_gap} d`}</td>
          <td>{person.minimum_l1_gap === null ? '—' : `${person.minimum_l1_gap} d`}</td>
          <td><span className="penalty-value">{person.leave_proximity_penalty}</span></td>
        </tr>)}</tbody>
      </table></div>
    </section>
  </>;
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
  const [nav, setNav] = useState('Roster builder');

  const daysInMonth = new Date(year, month, 0).getDate();
  const weekendCount = useMemo(
    () => Array.from({ length: daysInMonth }, (_, index) =>
      new Date(year, month - 1, index + 1).getDay(),
    ).filter((weekday) => weekday === 5 || weekday === 6).length,
    [year, month, daysInMonth],
  );
  const pastedRows = paste.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const firstCell = pastedRows[0]?.split(/\t|\s{2,}/)[0]?.trim().toLowerCase();
  const hasHeader = ['weekendquota', 'weekend'].includes(firstCell ?? '');
  const teamSize = Math.max(0, pastedRows.length - (hasHeader ? 1 : 0));
  const firstWeekday = (new Date(year, month - 1, 1).getDay() - 5 + 7) % 7;
  const periods = Array.from({ length: 13 * 12 }, (_, index) => {
    const offset = index - 6 * 12;
    const date = new Date(year, offset, 1);
    return { year: date.getFullYear(), month: date.getMonth() + 1 };
  });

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

  const qualityPanel = (
    <section className="panel quality-panel">
      <div className="panelhead">
        <div><div className="paneltitle">Schedule quality</div><div className="panelhint">Lower is better. L1 spacing takes priority over leave proximity.</div></div>
        <span className="pill">TOTAL · {result?.penalties?.total ?? '—'}</span>
      </div>
      {result?.penalties ? <div className="panelbody penaltycards">
        {([
          ['L1 spacing', result.penalties.l1_spacing],
          ['Leave proximity', result.penalties.leave_proximity],
        ] as const).map(([name, category]) => <div className="penaltycard" key={name}>
          <div className="sectionrow"><strong>{name}</strong><span className="pill">{category.penalty}</span></div>
          {category.details.length
            ? category.details.map((detail, index) => <div className="penaltydetail" key={`${name}-${index}`}><span>{detail.description}</span><b>{detail.penalty}</b></div>)
            : <div className="panelhint">No penalty for this category.</div>}
        </div>)}
      </div> : <div className="quality-empty">Generate a roster to see its score and penalty breakdown.</div>}
    </section>
  );

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand"><span className="brandmark">k</span>kromiq</div>
        <div className="navlabel">WORKSPACE</div>
        {[
          ['Roster builder', ClipboardList],
          ['Team members', Users],
          ['Workload analysis', ChartNoAxesCombined],
          ['Preferences', Settings2],
        ].map(([label, Icon]) => (
          <div
            key={label as string}
            className={`navitem ${nav === label ? 'active' : ''}`}
            onClick={() => setNav(label as string)}
          >
            <Icon size={16} />{label as string}
          </div>
        ))}
        <div className="sidebottom">Monthly on-call planning<br /><span style={{ color: '#adb5af' }}>Constraint-based scheduling</span></div>
      </aside>

      <main className="main">
        <div className="topline">
          <div>
            <div className="eyebrow">Planning workspace</div>
            <h1 className="heading">{nav === 'Workload analysis' ? 'Team workload analysis' : 'Monthly roster'}</h1>
            <div className="subheading">{nav === 'Workload analysis' ? 'Review each person’s monthly duty counts, spacing, and leave impact.' : 'Build a balanced on-call schedule with clear, enforceable rules.'}</div>
          </div>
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
        </div>

        {nav === 'Workload analysis' ? (
          result?.workloads?.length
            ? <WorkloadAnalysis workloads={result.workloads} />
            : <section className="panel workload-empty"><div className="paneltitle">No roster to analyze yet</div><div className="panelhint">Generate a valid roster first, then workload statistics will appear here.</div><button className="btn primary" onClick={() => setNav('Roster builder')}>Open roster builder</button></section>
        ) : <>
        <section className="stats">
          <div className="stat"><div className="statlabel">TEAM MEMBERS</div><div className="statvalue">{teamSize || '—'}</div><div className="statnote">Rows in pasted input</div></div>
          <div className="stat"><div className="statlabel">L1 POSITIONS</div><div className="statvalue">{daysInMonth}</div><div className="statnote">One primary assignment per day</div></div>
          <div className="stat"><div className="statlabel">L2 POSITIONS</div><div className="statvalue">{daysInMonth}</div><div className="statnote">One secondary assignment per day</div></div>
          <div className="stat"><div className="statlabel">WEEKEND SLOTS</div><div className="statvalue">{weekendCount}</div><div className="statnote">Friday and Saturday L1 coverage</div></div>
        </section>

        <div className="input-quality-grid">
        <section className="panel">
          <div className="panelhead">
            <div><div className="paneltitle">Team input</div><div className="panelhint">Paste rows copied directly from your spreadsheet.</div></div>
            <span className="pill">EXCEL READY</span>
          </div>
          <div className="panelbody">
            <div className="sectionrow">
              <span className="eyebrow">WEEKEND QUOTA · L1 QUOTA · L2 QUOTA · NAME · LEAVE DAYS</span>
              <span className="pill">{monthNames[month - 1]} {year}</span>
            </div>
            <textarea
              className="textarea"
              rows={15}
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
              placeholder={'0\t5\t2\tAlex Morgan\t03 12 13\n1\t3\t2\tJamie Lee\t08 09'}
              aria-label="Paste team members"
            />
            <div className="hint">Columns: weekend quota, L1 quota, L2 quota, name, then leave day numbers. Tabs from Excel work directly. Leave the final column blank when there are no leave dates.</div>
            <div className="actions">
              <button className="btn primary" onClick={generate} disabled={busy || !paste.trim()}>
                <WandSparkles size={14} />{busy ? 'Generating roster…' : 'Generate roster'}<ArrowRight size={13} />
              </button>
            </div>
            {notice && <div className={result?.status === 'valid' ? 'successbox' : 'errorbox'} style={{ marginTop: 14 }}>
              {result?.status === 'valid' && <CircleCheck size={15} style={{ verticalAlign: '-3px', marginRight: 6 }} />}{notice}
            </div>}
          </div>
        </section>
        {qualityPanel}
        </div>

        {result?.status === 'valid' && result.days?.length > 0 && <>
          <div className="sectionrow" style={{ margin: '22px 2px 12px' }}>
            <div>
              <div className="paneltitle">Generated roster</div>
              <div className="panelhint">Hard constraints checked · {result.quality_optimality_proven ? 'Quality optimum proven' : 'Best schedule found'} · exact quotas enforced</div>
            </div>
            <div className="duty-legend"><span className="legend-l1">L1 · Primary</span><span className="legend-l2">L2 · Secondary</span></div>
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
            <section className="panel result-panel"><div className="panelhead"><div><div className="paneltitle">Daily assignments</div><div className="panelhint">L1 and L2 are labeled separately for every day.</div></div><button className="btn copy-button" onClick={() => copyRosterForExcel(result.days)}><Copy size={14} />{copied ? 'Copied' : 'Copy for Excel'}</button></div><div className="resulttable"><table><thead><tr><th>Date</th><th>Day</th><th>L1</th><th>L2</th></tr></thead>
              <tbody>{result.days.map((day) => <tr className={calendarSelection.weekdays.includes(day.weekday.slice(0, 3)) ? 'day-row-selected' : ''} key={day.date}><td>{day.date.slice(-2)}</td><td>{day.weekday.slice(0, 3)}</td><td><button className={dutyClass(day.l1, 'l1')} onClick={() => togglePerson(day.l1)}><b>L1</b><span>{day.l1}</span></button></td><td><button className={dutyClass(day.l2, 'l2')} onClick={() => togglePerson(day.l2)}><b>L2</b><span>{day.l2}</span></button></td></tr>)}</tbody>
            </table></div></section>
          </div>
        </>}

        {result && result.status !== 'valid' && <div className="errorbox">
          <strong>{(result.status || 'request_error').replaceAll('_', ' ')}</strong> · {result.message || 'The scheduler request failed.'}
          {result.validation_errors?.map((error, index) => <div key={index}>• {error}</div>)}
        </div>}
        <div className="footer">Kromiq scheduling engine · CP-SAT optimization · All dates use the selected calendar month</div>
        </>}
      </main>
    </div>
  );
}
