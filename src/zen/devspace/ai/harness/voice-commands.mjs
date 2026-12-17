/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export const VOICE_FAST_COMMANDS = Object.freeze([
  "scroll down",
  "scroll up",
  "page down",
  "page up",
]);

function cleanText(value, max = 4000) {
  let output = "";
  for (const character of String(value ?? "")) {
    const code = character.codePointAt(0);
    output +=
      (code < 32 || code === 127) && !/\s/.test(character) ? " " : character;
  }
  return output.replace(/\s+/g, " ").trim().slice(0, max);
}

export function matchVoiceCommand(value) {
  const text = cleanText(value)
    .toLowerCase()
    .replace(/[.!?,;:]+$/g, "")
    .trim();
  if (!text) {
    return null;
  }
  if (
    /^(?:scroll|page) down$/.test(text) ||
    /^scroll down (?:a bit|a little|one screen)$/.test(text)
  ) {
    return {
      id: "scroll-down",
      tool: "browser_scroll",
      args: { direction: "down", ref: "" },
      label: "Scrolled down",
    };
  }
  if (
    /^(?:scroll|page) up$/.test(text) ||
    /^scroll up (?:a bit|a little|one screen)$/.test(text)
  ) {
    return {
      id: "scroll-up",
      tool: "browser_scroll",
      args: { direction: "up", ref: "" },
      label: "Scrolled up",
    };
  }
  return null;
}
