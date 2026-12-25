// `orca plugin test .`: without a workspace or a pane the command opens nothing (the layout is Orca's real one).
import { assert, mockHost, mountWorker, test } from 'orca/testing';
import { jobRow } from './jobs';
import * as main from './worker';

test('opens nothing without a workspace or a pane', async () => {
  const opened: any[] = [];
  const host = (workspaceId: string | null) =>
    mockHost({
      results: {
        'workspace.readContext': () => workspaceId && { workspaceId, branch: '', displayName: '', terminals: [] },
        'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'w', path: '/no/such/dir', branch: null, hostId: 'local' }], truncated: false },
        'terminal.create': (p: any) => (opened.push(p), { terminalId: 't' }),
        'terminal.focus': { focused: true },
        'agents.list': { agents: [] },
      },
    });
  for (const id of [null, 'no-such-workspace']) {
    const worker = await mountWorker(main, { host: host(id) });
    assert.match(String(await worker.command('zoetrope.open')), /^No /);
    await worker.deactivate();
  }
  assert.equal(opened.length, 0);
});

test('refuses a graph for anything but a session id', async () => {
  const worker = await mountWorker(main, { host: mockHost({ results: { 'workspace.readContext': null, 'agents.list': { agents: [] } } }) });
  await assert.rejects(worker.request('zoe.open', { sessionId: "x'; rm -rf ~" }));
  assert.deepEqual(await worker.request('jobs.list'), { terminals: [], repo: [] });
  await worker.deactivate();
});

test('a job row names its running workflow agents', () => {
  const row = jobRow({ id: 's', kind: 'bg', started: '/r', job: 'aa', name: 'factory: #1 fix it (12-03 13:21, Utopia)', state: 'working', kids: [{ label: '#1', state: 'running', now: 'land' }, { label: '#2', state: 'done' }] });
  assert.deepEqual(row, { sessionId: 's', name: '#1 fix it', state: 'working', running: ['#1 · land'] });
});
