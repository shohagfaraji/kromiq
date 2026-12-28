import { NextResponse } from 'next/server';

type PastePayload = {
  text: string;
  year: number;
  month: number;
  weekend_weekdays?: number[];
  time_limit_seconds?: number;
};
type ParsedRow = {
  row: number;
  weekend_quota: number | null;
  l1_quota: number | null;
  l2_quota: number | null;
  name: string;
  leave_days: number[];
  errors: string[];
};
type SchedulerBody = {
  status?: unknown;
  message?: unknown;
  detail?: unknown;
  validation_errors?: unknown;
  days?: { date: string; weekday: string; l1: string; l2: string; weekend: boolean }[];
};

async function readJson(response: Response): Promise<SchedulerBody | null> {
  return response.json().catch(() => null) as Promise<SchedulerBody | null>;
}

function schedulerError(response: Response, body: SchedulerBody | null, context: string) {
  const detail = typeof body?.message === 'string'
    ? body.message
    : typeof body?.detail === 'string'
      ? body.detail
      : `Scheduler returned HTTP ${response.status}.`;
  return NextResponse.json({
    status: 'scheduler_error',
    message: `${context}: ${detail}`,
    validation_errors: [],
  }, { status: 502 });
}

function isGenerateResponse(body: SchedulerBody | null): body is SchedulerBody & { status: string; message: string } {
  return !!body && typeof body.status === 'string' && typeof body.message === 'string';
}

function calculateWorkloads(rows: ParsedRow[], days: NonNullable<SchedulerBody['days']>) {
  return rows.map((row, index) => {
    const l1Days = days.filter((day) => day.l1 === row.name).map((day) => Number(day.date.slice(-2)));
    const l2Days = days.filter((day) => day.l2 === row.name).map((day) => Number(day.date.slice(-2)));
    const gaps = l1Days.slice(1).map((day, gapIndex) => day - l1Days[gapIndex]);
    let leaveProximityPenalty = 0;
    for (const day of days) {
      const distance = Math.min(...row.leave_days.map((leaveDay) => Math.abs(Number(day.date.slice(-2)) - leaveDay)), 99);
      const weight = distance === 1 ? 10 : distance === 2 ? 2 : 0;
      if (weight && day.l1 === row.name) leaveProximityPenalty += weight;
      if (weight && day.l2 === row.name) leaveProximityPenalty += weight;
    }
    return {
      id: `person-${index + 1}`,
      name: row.name,
      role: 'Custom',
      l1_quota: row.l1_quota,
      l1_count: l1Days.length,
      l2_quota: row.l2_quota,
      l2_count: l2Days.length,
      weekend_quota: row.weekend_quota,
      weekend_count: days.filter((day) => day.weekend && day.l1 === row.name).length,
      combined_assignments: l1Days.length + l2Days.length,
      average_l1_gap: gaps.length ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length * 10) / 10 : null,
      minimum_l1_gap: gaps.length ? Math.min(...gaps) : null,
      leave_proximity_penalty: leaveProximityPenalty,
    };
  });
}

async function generateWithCurrentEndpoint(baseUrl: string, payload: PastePayload) {
  const response = await fetch(`${baseUrl}/generate-from-paste`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });
  const body = await readJson(response);
  if (response.status === 404) return null;
  if (!response.ok) return schedulerError(response, body, 'Roster generation failed');
  if (!isGenerateResponse(body)) {
    return NextResponse.json({ status: 'scheduler_error', message: 'The scheduler returned an unexpected response.', validation_errors: [] }, { status: 502 });
  }
  return NextResponse.json(body);
}

async function generateWithParseAndGenerate(baseUrl: string, payload: PastePayload) {
  const parseResponse = await fetch(`${baseUrl}/parse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: payload.text, year: payload.year, month: payload.month }),
    cache: 'no-store',
  });
  const parsed = await parseResponse.json().catch(() => null) as { rows?: ParsedRow[] } | SchedulerBody | null;
  if (!parseResponse.ok) return schedulerError(parseResponse, parsed as SchedulerBody | null, 'Could not parse pasted team data');

  const rows = (parsed as { rows?: ParsedRow[] } | null)?.rows;
  if (!Array.isArray(rows)) {
    return NextResponse.json({ status: 'scheduler_error', message: 'The scheduler parser returned an unexpected response.', validation_errors: [] }, { status: 502 });
  }
  const validationErrors = rows.flatMap((row) => (row.errors ?? []).map((error) => `Row ${row.row}: ${error}`));
  if (rows.length === 0) validationErrors.push('Paste at least one team member row.');
  if (validationErrors.length > 0) {
    return NextResponse.json({ status: 'invalid_input', message: 'Fix the input issues below and generate again.', validation_errors: validationErrors });
  }
  if (rows.some((row) => row.l1_quota === null || row.l2_quota === null || row.weekend_quota === null)) {
    return NextResponse.json({ status: 'scheduler_error', message: 'The deployed parser does not return all required quotas. Update the Python scheduler parser.', validation_errors: [] }, { status: 502 });
  }

  const members = rows.map((row, index) => ({
    id: `person-${index + 1}`,
    name: row.name,
    role: 'Custom',
    l1_quota: row.l1_quota,
    l2_quota: row.l2_quota,
    weekend_quota: row.weekend_quota,
    leave_dates: row.leave_days.map((day) => `${payload.year}-${String(payload.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`),
    active: true,
  }));
  const response = await fetch(`${baseUrl}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      year: payload.year,
      month: payload.month,
      members,
      weekend_weekdays: payload.weekend_weekdays ?? [4, 5],
      time_limit_seconds: payload.time_limit_seconds ?? 10,
    }),
    cache: 'no-store',
  });
  const body = await readJson(response);
  if (!response.ok) return schedulerError(response, body, 'Roster generation failed');
  if (!isGenerateResponse(body)) {
    return NextResponse.json({ status: 'scheduler_error', message: 'The scheduler returned an unexpected response.', validation_errors: [] }, { status: 502 });
  }
  return NextResponse.json({ ...body, workloads: calculateWorkloads(rows, body.days ?? []) });
}

export async function POST(request: Request) {
  try {
    const payload = await request.json() as PastePayload;
    const baseUrl = (process.env.SCHEDULER_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
    const currentResponse = await generateWithCurrentEndpoint(baseUrl, payload);
    if (currentResponse) return currentResponse;
    return await generateWithParseAndGenerate(baseUrl, payload);
  } catch {
    return NextResponse.json({
      status: 'service_unavailable',
      message: 'Scheduling service is not reachable. Check the Render service status and SCHEDULER_URL.',
      validation_errors: [],
    }, { status: 503 });
  }
}
