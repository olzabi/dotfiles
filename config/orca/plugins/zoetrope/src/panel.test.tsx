// `orca plugin test .`: the panel lists sessions and jobs, and a press opens that session's graph.
import { assert, mockHost, mount, test } from 'orca/testing';
import * as panel from './panel';

const S = '11111111-1111-1111-1111-111111111111', J = '22222222-2222-2222-2222-222222222222', R = '33333333-3333-3333-3333-333333333333';

test('lists jobs and opens a graph on press', async () => {
  const opened: string[] = [];
  const host = mockHost({
    requests: {
      'jobs.list': () => ({
        terminals: [{ terminalId: 't', title: 'main', state: 'working', sessionId: S, jobs: [{ sessionId: J, name: 'factory', state: 'working', running: ['#1 · land'] }] }],
        repo: [{ sessionId: R, name: 'factory: #695', state: 'blocked', running: [] }],
      }),
      'zoe.open': ({ sessionId }) => (opened.push(sessionId), { terminalId: 'z' }),
    },
  });
  const view = await mount(panel, { host });
  await view.emit('workspace.changed', { context: null });
  const row = { type: 'ListItem', label: 'factory' };
  assert.ok(view.find(row), 'job row');
  await view.press(row);
  await view.press({ text: 'Graph' });
  await view.press({ type: 'ListItem', label: 'factory: #695' });
  assert.deepEqual(opened, [J, S, R]);
  assert.deepEqual(view.errors, []);
  assert.deepEqual(view.warnings, []);
  await view.unmount();
});
