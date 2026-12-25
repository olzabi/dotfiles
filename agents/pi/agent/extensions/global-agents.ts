// Append ~/.agents/AGENTS.md (shared by all agents): pi reads one global AGENTS.md and has no @imports.
import { readFileSync } from "node:fs";

export default function (pi) {
  pi.on("before_agent_start", (event) => {
    try {
      const text = readFileSync(`${process.env.HOME}/.agents/AGENTS.md`, "utf8");
      return { systemPrompt: `${event.systemPrompt}\n\n${text}` };
    } catch {
      // Missing rules must never block the session.
    }
  });
}
