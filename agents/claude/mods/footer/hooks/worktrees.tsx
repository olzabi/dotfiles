import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Worktree } from '../types'
import { cell, fit } from './format'
import { togglePane } from './pane'
import { WORKTREES } from './state'
import { ago, countDirty } from './usage'

// Shared values, declared here as the loader reads each file's own (the same plugin and key in every file).
const tick = atom({ plugin: 'footer', key: 'tick' } as const, 0);
const treeSel = atom({ plugin: 'footer', key: 'treeSel' } as const, 0);
const trees = atom({ plugin: 'footer', key: 'trees' } as const, null as Worktree[] | null);
const treesAt = atom({ plugin: 'footer', key: 'treesAt' } as const, null as number | null);
const treesBusy = atom({ plugin: 'footer', key: 'treesBusy' } as const, false);


// The worktrees pane: every worktree of the repository in one table (branch, changed files, ahead/behind its upstream,
// last commit), read when the pane opens or on `r`, never on a turn: git runs once per worktree, in parallel.
// Nothing here removes a worktree.
type On = Parameters<Register>[0]

const GIT_MS = 3000
const BRANCH = 34

// `git worktree list --porcelain`: blocks of `worktree <path>`, `HEAD <sha>`, `branch refs/heads/<name>` or `detached`.
export function parseWorktrees(stdout: string): { path: string; branch: string | null }[] {
  return stdout
    .split('\n\n')
    .map(block => {
      const path = /^worktree (.+)$/m.exec(block)?.[1]
      const branch = /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? null
      return path ? { path, branch } : undefined
    })
    .filter((t): t is { path: string; branch: string | null } => !!t)
}

// `rev-list --left-right --count @{u}...HEAD`: `<behind>\t<ahead>`.
export function parseAheadBehind(stdout: string): { ahead: number; behind: number } | undefined {
  const m = /^(\d+)\s+(\d+)/.exec(stdout.trim())
  return m ? { behind: Number(m[1]), ahead: Number(m[2]) } : undefined
}

// `↑2 ↓1`, `↑2`, `even`, `no upstream`.
export function drift(t: Worktree): string {
  if (t.ahead === undefined || t.behind === undefined) return 'no upstream'
  if (!t.ahead && !t.behind) return 'even'
  return [t.ahead ? `↑${t.ahead}` : '', t.behind ? `↓${t.behind}` : ''].filter(Boolean).join(' ')
}

async function run($: EngineInterface, argv: string[]) {
  return $.process
    .run(argv, { timeoutMs: GIT_MS })
    .then(r => (r.exitCode === 0 ? r.stdout : undefined))
    .catch(() => undefined)
}

export async function refreshTrees($: EngineInterface) {
  if (await read($, treesBusy)) return
  await update($, treesBusy, () => true)
  try {
    const [list, top] = await Promise.all([run($, ['git', 'worktree', 'list', '--porcelain']), run($, ['git', 'rev-parse', '--show-toplevel'])])
    const found = list ? parseWorktrees(list) : []
    const read1 = async (t: { path: string; branch: string | null }): Promise<Worktree> => {
      const git = (...args: string[]) => run($, ['git', '-C', t.path, ...args])
      const [status, counts, last] = await Promise.all([
        git('status', '--porcelain'),
        git('rev-list', '--left-right', '--count', '@{u}...HEAD'),
        git('log', '-1', '--format=%ct'),
      ])
      const ab = counts === undefined ? undefined : parseAheadBehind(counts)
      return {
        ...t,
        isCurrent: t.path === top?.trim(),
        ...(status === undefined ? {} : { dirty: countDirty(status) }),
        ...(ab ?? {}),
        ...(last?.trim() ? { lastCommit: Number(last.trim()) } : {}),
      }
    }
    const next = await Promise.all(found.map(t => read1(t)))
    await update($, trees, () => next)
    await update($, treesAt, () => Date.now())
  } finally {
    await update($, treesBusy, () => false)
  }
}

// Called at session.start: a reload in the middle of a reading leaves `treesBusy` set for good.
export async function settleTrees($: EngineInterface) {
  await update($, treesBusy, () => false)
}

export async function toggleWorktrees($: EngineInterface) {
  if (await togglePane($, WORKTREES, 'Worktrees')) await refreshTrees($)
}

// Moves the pick and scrolls the pane just enough to keep that row in view.
async function moveTree($: EngineInterface, dir: -1 | 1) {
  const all = (await read($, trees)) ?? []
  let to = 0
  await update($, treeSel, at => (to = Math.max(0, Math.min(all.length - 1, at + dir))))
  const path = all[to]?.path
  if (path) await $.ui.scroll({ in: WORKTREES, to: { key: `tree-row-${path}` }, block: 'nearest' })
}

export function registerWorktrees(on: On) {
  on('ui.render', { component: 'Pane', requestId: WORKTREES }, async ($, e) => {
    const [all, at, busy, rawSel] = await Promise.all([read($, trees), read($, treesAt), read($, treesBusy), read($, treeSel), read($, tick)])
    // A worktree removed since the pick was made: the pick falls back to the last row.
    const sel = Math.max(0, Math.min(rawSel, (all?.length ?? 1) - 1))
    const { Box, Button, Text } = $.ui.resolve(e)
    const now = Date.now()
    const branch = Math.max(16, Math.min(BRANCH, e.props.bodyColumns - 52))
    const header = (
      <Box>
        <Box flexGrow={1}>
          <Text bold color="text">{`Worktrees${all ? ` (${all.length})` : ''}`}</Text>
          <Text color="subtle">{busy ? '   reading…' : at ? `   read ${ago(at, now)} ago` : ''}</Text>
        </Box>
        <Button key="refresh" plain hotkey="r" label="refresh" onPress={() => refreshTrees($)} />
        <Text>{'   '}</Text>
        <Button key="close" plain hotkey="x" label="close" role="dismiss" onPress={() => toggleWorktrees($)} />
      </Box>
    )
    if (!all) return <Box flexDirection="column">{header}<Text color="subtle">Reading the worktrees…</Text></Box>
    return (
      <Box flexDirection="column">
        {header}
        <Text color="inactive">{'─'.repeat(Math.max(10, e.props.bodyColumns))}</Text>
        {e.props.isFocused ? <Text>{' '}</Text> : <Text color="warning">Click inside the pane (or ctrl+x tab) to use its keys.</Text>}
        <Box>
          <Text bold color="text">{`   ${cell('branch', branch)}`}</Text>
          <Text bold color="text">{`${cell('changed', 9)}${cell('upstream', 13)}${cell('last commit', 13)}`}</Text>
        </Box>
        {all.map((t, i) => {
          return (
          <Box key={`tree-${t.path}`}>
            <Text color="suggestion">{i === sel ? '› ' : '  '}</Text>
            {/* One text per Button: the pointer inverts all of it. */}
            <Button key={`tree-row-${t.path}`} plain onPress={() => update($, treeSel, () => i)}>
              <Text color={t.isCurrent ? 'remember' : i === sel ? 'suggestion' : 'text'}>{`${t.isCurrent ? '●' : ' '}${fit(t.branch ?? '(detached)', branch - 1)}`}</Text>
            </Button>
            <Text>{' '.repeat(Math.max(1, branch - fit(t.branch ?? '(detached)', branch - 1).length))}</Text>
            <Text color={t.dirty ? 'warning' : 'inactive'}>{cell(t.dirty === undefined ? '?' : t.dirty ? `${t.dirty}` : '—', 9)}</Text>
            <Text color={t.behind ? 'warning' : 'subtle'}>{cell(drift(t), 13)}</Text>
            <Text color="subtle">{cell(t.lastCommit ? `${ago(t.lastCommit * 1000, now)} ago` : '', 13)}</Text>
            <Text color="subtle">{t.isCurrent ? 'here' : ''}</Text>
          </Box>
          )
        })}
        <Box>
          <Button key="tree-up" plain hotkey="k" label="up" onPress={() => moveTree($, -1)} />
          <Text>{'   '}</Text>
          <Button key="tree-down" plain hotkey="j" label="down" onPress={() => moveTree($, 1)} />
          <Text color="inactive">{`   ${sel + 1}/${all.length}`}</Text>
        </Box>
      </Box>
    )
  })
}
