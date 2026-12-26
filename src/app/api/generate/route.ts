import { NextResponse } from 'next/server';
export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const response = await fetch(`${process.env.SCHEDULER_URL ?? 'http://127.0.0.1:8000'}/generate-from-paste`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), cache: 'no-store' });
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json({ status: 'service_unavailable', message: 'Scheduling service is not reachable. Start the Python service and try again.' }, { status: 503 });
  }
}
