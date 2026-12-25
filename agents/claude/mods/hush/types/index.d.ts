export type Mode = 'cards' | 'lines' | 'group'
export type Toggle = 'prompt' | 'thinking' | 'outlines' | 'previews' | 'spinner' | 'narration' | 'tight'
// Partial: a toggle missing from an older saved value reads as its default.
export type Toggles = Partial<Record<Toggle, boolean>>
export type Target = 'assistant' | 'tool'
// Each target's background: a preset name or `#rrggbb`; absent is off.
export type Backgrounds = Partial<Record<Target, string>>

// One tool call in the CLI's ledger (`core/ledger.ts`); the mod keeps only `CallSeen`.
export type CallEntry = {
  id: string;
  // Absent on the main loop.
  agentId?: string;
  tool: string;
  label: string;
  what: string;
  at: number;
  ms: number;
  ok: boolean;
  bytes: number;
  files: string[];
  // First line of a failure.
  err?: string;
  // The failure was a refusal (permission, policy), not the tool's own error.
  denied?: boolean;
  // A hash of the call's exact arguments: guards and open failures key on it, not on `what`.
  sig?: string;
};

// A call as its row needs it: when it started and what the row says.
export type CallSeen = Pick<CallEntry, 'id' | 'label' | 'what' | 'at'>

export type TurnStats = { calls: number; failed: number; edited: string[]; agents: number; saved: number };

declare module 'claude-code' {
  interface PluginState {
    hush: {
      mode: Shaped<Mode>
      toggles: Toggles
      lastPrompt: string | null
      thought: string | null
      // tool_use_ids (and `say-…` ids of folded text) unfolded in place.
      expanded: string[]
      // Text of main-loop steps that ended in tool calls (flattened), the last 200.
      narration: string[]
      // Answers that followed a turn's tool calls (flattened), the last 200.
      finals: string[]
      backgrounds: Backgrounds
      // Tool calls the session saw, the last 300: each row's start time, a background task's label.
      trace: CallSeen[]
    }
  }
}