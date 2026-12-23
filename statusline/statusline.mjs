#!/usr/bin/env node
import { readFileSync } from "node:fs";

const RESET = "\x1b[0m";
const accent = (text) => `\x1b[1;38;5;173m${text}${RESET}`;
const muted = (text) => `\x1b[90m${text}${RESET}`;
const alarm = (text) => `\x1b[1;31m${text}${RESET}`;

const ALARM_PERCENT = 90;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
const MS_PER_MINUTE = 60_000;

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
const heat = (percent, text) => (percent >= ALARM_PERCENT ? alarm(text) : text);

function readSession() {
  try {
    return JSON.parse(readFileSync(0, "utf8")) ?? {};
  } catch {
    return {};
  }
}

function humanTokens(tokens) {
  if (tokens < 1000) return String(tokens);
  if (tokens < 1_000_000) return `${Math.round(tokens / 1000)}k`;
  return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

function contextPart({ context_window: context }) {
  const percent = context?.used_percentage;
  const size = context?.context_window_size;
  if (!isNumber(percent)) return "";
  const used = context.total_input_tokens;
  const detail =
    isNumber(size) && isNumber(used) ? muted(` ${humanTokens(used)}/${humanTokens(size)}`) : "";
  return `${heat(percent, `${Math.round(percent)}%`)}${detail}`;
}

function modelPart({ model, effort }) {
  if (!model?.display_name) return "";
  const level = effort?.level;
  return `${accent(model.display_name)}${level ? muted(` ${level}`) : ""}`;
}

function timeLeft(resetsAt, now) {
  const minutes = Math.floor((resetsAt * 1000 - now) / MS_PER_MINUTE);
  if (minutes >= MINUTES_PER_DAY)
    return `${Math.floor(minutes / MINUTES_PER_DAY)}d${Math.floor((minutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR)}h`;
  if (minutes >= MINUTES_PER_HOUR)
    return `${Math.floor(minutes / MINUTES_PER_HOUR)}h${String(minutes % MINUTES_PER_HOUR).padStart(2, "0")}m`;
  return `${Math.max(1, minutes)}m`;
}

function limitPart(label, window, now) {
  const percent = window?.used_percentage;
  if (!isNumber(percent)) return "";
  const resetsAt = window.resets_at;
  const reset =
    isNumber(resetsAt) && resetsAt * 1000 > now ? muted(` ↻ ${timeLeft(resetsAt, now)}`) : "";
  return `${muted(label)} ${heat(percent, `${Math.round(percent)}%`)}${reset}`;
}

const session = readSession();
const now = Date.now();
const limits = [
  limitPart("5h", session.rate_limits?.five_hour, now),
  limitPart("7d", session.rate_limits?.seven_day, now),
]
  .filter(Boolean)
  .join(muted(" · "));

process.stdout.write(
  [contextPart(session), modelPart(session), limits].filter(Boolean).join(muted(" · ")),
);
