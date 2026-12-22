// Run with: node --test tests/usage.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatReset, parseClaude, parseCodex, parseGemini } from "../mods/fellowship-status/usage.js";

const claude = (...lines) => JSON.stringify({ result: ["You are currently using your subscription", "", ...lines].join("\n") });

test("Claude's /usage text", () => {
  const out = claude(
    "Current session: 4% used · 21m of 5h · resets Dec 22 at 1:40am (America/Sao_Paulo)",
    "Current week (all models): 8% used · day 1 of 7 · resets Dec 28 at 5am (America/Sao_Paulo)",
  );
  assert.deepEqual(parseClaude(out), {
    session: { percent: 4, resets: "Dec 22 at 1:40am" },
    week: { percent: 8, resets: "Dec 28 at 5am" },
  });
});

test("Claude without a subscription has no limits", () => {
  assert.deepEqual(parseClaude(claude("Total cost: $0.00")), { session: null, week: null });
});

test("Codex limits are told apart by their window, not their position", () => {
  const reply = (rateLimits) => `{"id":1,"result":{}}\n{"id":2,"result":${JSON.stringify({ rateLimits })}}\n`;
  const week = { usedPercent: 11, windowDurationMins: 10080, resetsAt: null };
  assert.deepEqual(parseCodex(reply({ primary: { usedPercent: 4, windowDurationMins: 300, resetsAt: null }, secondary: week })), {
    session: { percent: 4, resets: null },
    week: { percent: 11, resets: null },
  });
  assert.deepEqual(parseCodex(reply({ primary: week, secondary: null })), { session: null, week: { percent: 11, resets: null } });
});

test("Codex signed out or silent is an error", () => {
  assert.throws(() => parseCodex('{"id":2,"error":{"code":-1,"message":"authentication required"}}'), /authentication required/);
  assert.throws(() => parseCodex('{"id":1,"result":{}}'), /did not answer/);
});

test("Gemini's remaining share becomes a used percentage", () => {
  const groups = [
    { buckets: [{ id: "gemini-weekly", remaining_fraction: 0.8134 }, { id: "gemini-5h", remaining_fraction: 1 }] },
    { buckets: [{ id: "3p-weekly", remaining_fraction: 0.5 }] },
  ];
  assert.deepEqual(parseGemini(JSON.stringify({ command: { data: { groups } } })), {
    session: { percent: 0, resets: null },
    week: { percent: 19, resets: null },
  });
});

test("reset times read like Claude's", () => {
  assert.equal(formatReset(new Date(2026, 11, 22, 1, 40)), "Dec 22 at 1:40am");
  assert.equal(formatReset(new Date(2026, 11, 28, 17, 0)), "Dec 28 at 5pm");
  assert.equal(formatReset(new Date(2026, 0, 2, 0, 5)), "Jan 2 at 12:05am");
});
