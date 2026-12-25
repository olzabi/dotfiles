// Jobs: each Claude session in the focused workspace and the claude --bg jobs it started. Press one for its zoe graph.
import {
  atom, Badge, Button, Callout, Card, EmptyState, List, ListItem, on, plugin, read, Row, set, Spinner, Stack, Text,
  type PanelContext, type Tone,
} from 'orca';
import type { Job, Snapshot } from './protocol';

const snapshot = atom<Snapshot | null>(null);
const failed = atom<string | null>(null);

const load = () =>
  plugin.request('jobs.list').then(
    (t) => (set(snapshot, t), set(failed, null)),
    (e) => set(failed, String(e?.message ?? e)),
  );
const graph = (sessionId: string) => () => plugin.request('zoe.open', { sessionId }).catch((e) => set(failed, String(e?.message ?? e)));
const TONES: Record<string, Tone> = { working: 'accent', blocked: 'warning', waiting: 'warning', failed: 'danger', done: 'success' };

export function setup(ctx: PanelContext): void {
  void load();
  // Focus moved or terminals opened or closed: ask again; the worker posts jobs.changed for everything else.
  ctx.subscriptions.push(plugin.on('jobs.changed', (t) => set(snapshot, t)), on('workspace.changed', () => void load()));
}

const jobList = (label: string, jobs: Job[]) => (
  <List label={label}>
    {jobs.map((j) => (
      <ListItem icon={j.running.length ? 'play' : 'agent'} title={j.name} description={j.running.join(', ') || j.state} onPress={graph(j.sessionId)} />
    ))}
  </List>
);

export default function Panel() {
  const snap = read(snapshot), err = read(failed);
  if (err) return <Callout tone="danger" title="Zoetrope">{err}</Callout>;
  if (!snap) return <Spinner label="Reading sessions" />;
  if (!snap.terminals.length && !snap.repo.length)
    return <EmptyState icon="activity" title="No Claude here" description="Claude sessions in this workspace and the background jobs of its repository show up here." />;
  return (
    <Stack gap="md">
      {snap.terminals.map((t) => (
        <Card title={t.title}>
          <Stack gap="sm">
            <Row justify="between">
              <Badge tone={TONES[t.state] ?? 'neutral'}>{t.state}</Badge>
              <Button size="xs" variant="ghost" icon="activity" tooltip="Graph of this session and its jobs" onPress={graph(t.sessionId)}>Graph</Button>
            </Row>
            {t.jobs.length ? jobList('Background jobs', t.jobs) : <Text muted size="xs">No background jobs</Text>}
          </Stack>
        </Card>
      ))}
      {snap.repo.length ? <Card title="Other jobs in this repository">{jobList('Other jobs', snap.repo)}</Card> : null}
    </Stack>
  );
}
