// The Jobs panel's data, the zoe graphs it opens, and zoetrope.open (Mod+Shift+Z) for the focused terminal.
// Data comes from bin/claude-live and bin/zoe-terminal in Dotfiles: the plugin runs from Orca's copy, so not relative.
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { OrcaWorkerApi } from 'orca/worker';
import { jobRow, jobsOf, type Live } from './jobs';
import type { Snapshot } from './protocol';

const BIN = join(homedir(), 'Dotfiles/bin');
const ORCA = join(homedir(), '.config/orca/linux-orca-cli-shim/orca'); // a bare `orca` is GNOME's screen reader here
const TICK = 5000;
const run = promisify(execFile);
// The worker runs in Orca's Electron; ELECTRON_RUN_AS_NODE makes its binary a plain Node for our scripts.
const node = (script: string, args: string[] = []) =>
  run(process.execPath, [join(BIN, script), ...args], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, maxBuffer: 32 << 20, timeout: 10000 });

let zoe: Promise<any> | undefined;
const zoeTerminal = () => (zoe ??= import(pathToFileURL(join(BIN, 'zoe-terminal')).href));

// A folder's repository (its main worktree's .git), so jobs in .claude/worktrees/* count as the repo's. Null outside Git.
const repos = new Map<string, Promise<string | null>>();
const repoOf = (dir: string) => {
  if (!repos.has(dir))
    repos.set(dir, run('git', ['-C', dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { timeout: 5000 }).then((r) => r.stdout.trim(), () => null));
  return repos.get(dir)!;
};

// Visible panes of a workspace. The plugin API names no focused terminal, so the CLI's layout does: the active tab's pane.
// shortcut: with split tab groups the first group wins, until Orca says which group has focus.
const activePanes = async (path: string): Promise<string[]> => {
  const { stdout } = await run(ORCA, ['terminal', 'list', '--include-visual-layouts', '--json'], { maxBuffer: 8 << 20, timeout: 10000 });
  const found: string[] = [];
  const walk = (n: any): void => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'group') walk(n.tabs.find((t: any) => t.tabId === n.activeTabId));
    else if (n.type === 'terminal') {
      if (n.active) found.push(n.handle);
    } else Object.values(n).forEach(walk);
  };
  // The CLI's worktree ids are not the plugin API's, so match the folder.
  walk(JSON.parse(stdout).result.visualLayouts.find((l: any) => l.worktreePath === path)?.root);
  return found;
};

const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
const SESSION = /^[0-9a-f-]{36}$/;
let timer: ReturnType<typeof setInterval> | undefined;

export default function activate(orca: OrcaWorkerApi): void {
  const open = async (workspaceId: string, args: string) => {
    const command = `${quote(join(BIN, 'zoe-terminal'))} ${args}`;
    const { terminalId } = await orca.host.call('terminal.create', { workspaceId, title: 'zoetrope', command });
    await orca.host.call('terminal.focus', { terminalId });
    return { terminalId };
  };

  const workspace = async () => {
    const ctx = await orca.host.call('workspace.readContext');
    if (!ctx?.workspaceId) return null;
    return (await orca.host.call('workspace.list')).workspaces.find((w) => w.id === ctx.workspaceId) ?? null;
  };

  const snapshot = async (): Promise<Snapshot> => {
    const ws = await workspace();
    if (!ws) return { terminals: [], repo: [] };
    const [{ agents }, z, { stdout }] = await Promise.all([orca.host.call('agents.list', { workspaceId: ws.id }), zoeTerminal(), node('claude-live')]);
    const live: Live[] = JSON.parse(stdout).sessions;
    const terminals = agents
      .filter((a) => a.agent === 'claude' && a.sessionId)
      .map((a) => ({ terminalId: a.terminalId, title: a.title || 'claude', state: a.state, sessionId: a.sessionId!, jobs: jobsOf(z, a.sessionId!, live).map(jobRow) }));
    // Jobs a script or the factory started have no terminal: list the repo's under it. Only this machine's folders.
    const listed = new Set(terminals.flatMap((t) => [t.sessionId, ...t.jobs.map((j) => j.sessionId)]));
    const root = ws.hostId === 'local' || ws.hostId === null ? await repoOf(ws.path) : null;
    const others = live.filter((s) => s.kind === 'bg' && !listed.has(s.id));
    const inRepo = await Promise.all(others.map(async (s) => root !== null && (await repoOf(s.started)) === root));
    return { terminals, repo: others.filter((_, i) => inRepo[i]).map(jobRow) };
  };

  // Jobs change outside Orca, so no event says so: check every few seconds, tell panels and the status bar on a change.
  let last = '', busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const t = await snapshot();
      const s = JSON.stringify(t);
      if (s === last) return;
      last = s;
      orca.panels.post('jobs.changed', t);
      const n = [...t.terminals.flatMap((x) => x.jobs), ...t.repo].filter((j) => j.state === 'working').length;
      await orca.host.call('statusBar.update', { id: 'zoe', text: n ? `zoe ${n}` : 'zoe', tone: n ? 'accent' : 'neutral' });
    } catch (e) {
      console.error('zoetrope:', e);
    } finally {
      busy = false;
    }
  };
  timer = setInterval(tick, TICK);

  orca.panels.handle('jobs.list', snapshot);
  orca.panels.handle('zoe.open', async ({ sessionId }) => {
    if (!SESSION.test(sessionId)) throw new Error('Not a session id: ' + sessionId);
    const ws = await workspace();
    if (!ws) throw new Error('No workspace focused');
    return open(ws.id, sessionId);
  });

  orca.commands.register('zoetrope.open', async () => {
    const ws = await workspace();
    if (!ws) return 'No workspace focused';
    const [handle] = await activePanes(ws.path);
    if (!handle) return 'No terminal open in this workspace';
    await open(ws.id, `--terminal ${quote(handle)}`);
    return undefined;
  });
}

export function deactivate(): void {
  clearInterval(timer);
}
