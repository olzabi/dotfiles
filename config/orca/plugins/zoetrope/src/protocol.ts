// The panel <-> worker contract: src/panel.tsx and src/worker.ts both read it.
export type Job = { sessionId: string; name: string; state: string; running: string[] };
export type Terminal = { terminalId: string | null; title: string; state: string; sessionId: string; jobs: Job[] };
/** `repo`: live jobs started in this workspace's repository (any of its worktrees) that no terminal here started. */
export type Snapshot = { terminals: Terminal[]; repo: Job[] };

declare module 'orca' {
  interface PluginRequests {
    /** Claude sessions in the focused workspace, the live claude --bg jobs each started, and the repo's other jobs. */
    'jobs.list': { output: Snapshot };
    /** Opens a zoe graph of one session (and the jobs it started) in a new terminal. */
    'zoe.open': { input: { sessionId: string }; output: { terminalId: string } };
  }
  interface PluginPanelEvents {
    /** Posted when what jobs.list answers changed. */
    'jobs.changed': Snapshot;
  }
}
