# hush

Compact transcript rows for Claude Code. The mod only draws: it changes nothing the model reads and no tool result. The `hush` CLI in `bin/` is a separate layer for agent history (transcripts, a call ledger, digests). Roadmap and measurements: `PLAN.md`.

## In Claude Code (the mod)

`/hush` opens the panel. `/hush cards | lines | group | cycle` picks how tool rows draw, `/hush collapse` folds every unfolded row, and `/hush bg assistant|tool <preset>|#rrggbb` sets a background.

| Toggle (key) | What it draws | Default |
| --- | --- | --- |
| Last prompt (`p`) | Your latest prompt above the editor while a turn runs. | on |
| Thinking (`t`) | The first and last sentence of the latest thought above the editor. | on |
| Spinner (`s`) | The engine's animated working line. | off |
| Fold narration (`n`) | Text between tool calls as one line; a click unfolds it. | on |
| Tight rows (`g`) | Experimental: tool rows and folded lines drawn over the blank line above them. | off |
| Previews (`v`) | A few lines of each result under its row; off folds a call to its row. | off |
| Outlines (`d`) | Declarations of reads and writes, and what an edit touched. Needs Previews. | on |

A click on a row's label unfolds the call in place: its input, then its output. ctrl+o still shows the engine's own transcript.

## Everywhere else (`hush` CLI, `~/Dotfiles/bin/hush`)

```
hush replay <session> --agents        a transcript (Claude, pi, OMP) as compact rows
hush stats --recent 20                habits, failures per tool, savings estimate
hush analyze --project ~/Projects/x   + hot files, failing commands, suggestions
hush tree <session> [--full]          span tree from the ledger
hush board --hours 6                  sessions active across projects/worktrees
hush digest --days 7                  weekly note into ~/wiki/raw/hush
hush mcp                              stdio MCP server: trace, tree, board, analyze
hush brief --project ~/Projects/x     calls that keep failing there
hush lessons --project ~/Projects/x   failures recurring across sessions, as rules; --accept 1,3 adds them to its CLAUDE.md
hush effect [--project DIR]           sessions by feature held out: tokens/call, fail %, repeat-fail %, subagent re-reads
hush context --recent 30              first-call context; enabled plugins, MCP servers, skills by use (0 = cut candidate)
hush corrections --recent 100         your prompts that corrected the agent
hush refusals [--project DIR]         policy/classifier refusals by reason
hush gc                               drop trimmed outputs >14d, ledgers >90d (digest runs it)
```

Claude Code sessions no longer write the ledger, so `trace`, `tree`, `board`, `brief` and `effect` cover pi and OMP sessions and older Claude ones. `replay`, `stats` and `analyze` read transcripts and still cover Claude.

## Other harnesses

pi and OMP write the same ledger through `hush log`: `agents/pi/agent/extensions/hush-ledger.ts` and
`agents/omp/agent/hooks/pre/hush-ledger.ts`. So `trace`, `tree`, `board` and `brief` cover them live.

## Weekly digest timer (not enabled)

```
ln -s ~/Dotfiles/config/hush/hush-digest.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now hush-digest.timer
```