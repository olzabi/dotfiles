// Which live claude --bg jobs a session started. bin/zoe-terminal reads the transcripts; bin/claude-live lists the jobs.
import type { Job } from './protocol';

export type Live = { id: string; kind: string; started: string; job: string | null; name?: string; state?: string | null; status?: string; kids: { label: string; state: string; now?: string | null; phase?: string }[] };
type Zoe = { logOf(session: string): string | null; Session: new (log: string) => { jobs: Set<string>; scan(): void } };

export function jobRow(s: Live): Job {
  const running = s.kids.filter((k) => k.state === 'running').map((k) => k.label + (k.now || k.phase ? ' · ' + (k.now || k.phase) : ''));
  // The factory names jobs "factory: <issues> (<date>, <host>)": the sidebar is narrow, keep the issues.
  const name = (s.name || s.job || s.id).replace(/^factory: /, '').replace(/ \([^()]*\)$/, '');
  return { sessionId: s.id, name, state: s.state ?? s.status ?? 'working', running };
}

// session id → its transcript reader, which reads only what the transcript gained since the last tick.
const known = new Map<string, InstanceType<Zoe['Session']>>();

export function jobsOf(zoe: Zoe, session: string, live: Live[], seen = new Set<string>()): Live[] {
  if (seen.has(session)) return [];
  seen.add(session);
  if (!known.has(session)) {
    const log = zoe.logOf(session);
    if (!log) return [];
    known.set(session, new zoe.Session(log));
  }
  const s = known.get(session)!;
  s.scan();
  const out: Live[] = [];
  for (const id of s.jobs) {
    const j = live.find((x) => x.job === id);
    if (j) out.push(j, ...jobsOf(zoe, j.id, live, seen));
  }
  return out;
}
