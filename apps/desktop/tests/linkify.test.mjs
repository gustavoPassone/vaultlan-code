import assert from "node:assert/strict";
import test from "node:test";
import { isSafeHttpUrl, parseSafeLinks } from "../src/lan/linkify.ts";

test("parseSafeLinks extracts valid http and https URLs cleanly", () => {
  const segments = parseSafeLinks(
    "Confira em https://vaultlan.com/docs e http://example.org/item?id=42.",
  );
  assert.deepEqual(segments, [
    { type: "text", value: "Confira em " },
    { type: "link", value: "https://vaultlan.com/docs", href: "https://vaultlan.com/docs" },
    { type: "text", value: " e " },
    {
      type: "link",
      value: "http://example.org/item?id=42",
      href: "http://example.org/item?id=42",
    },
    { type: "text", value: "." },
  ]);
});

test("parseSafeLinks preserves balanced parentheses and trims unbalanced trailing punctuation", () => {
  const segments = parseSafeLinks(
    "(veja https://en.wikipedia.org/wiki/Rust_(programming_language))!",
  );
  assert.deepEqual(segments, [
    { type: "text", value: "(veja " },
    {
      type: "link",
      value: "https://en.wikipedia.org/wiki/Rust_(programming_language)",
      href: "https://en.wikipedia.org/wiki/Rust_(programming_language)",
    },
    { type: "text", value: ")!" },
  ]);
});

test("parseSafeLinks strictly rejects dangerous and non-HTTP schemes", () => {
  const dangerous = [
    "javascript:alert(1)",
    "file:///C:/Windows/System32/cmd.exe",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "ftp://files.example.com/a.zip",
    "mailto:user@example.com",
    "https://user:pass@example.com/secret",
    "https://account@example.com/login",
    "https:///example.com",
    "https://example.com\\path",
  ];
  for (const candidate of dangerous) {
    assert.equal(isSafeHttpUrl(candidate), null, `Expected rejection for ${candidate}`);
    const parsed = parseSafeLinks(`Test ${candidate} end`);
    assert.equal(
      parsed.some((seg) => seg.type === "link"),
      false,
      `Expected no clickable link segment for ${candidate}`,
    );
  }
});

test("parseSafeLinks preserves emojis inside user messages", () => {
  const rocket = String.fromCodePoint(0x1f680);
  const fire = String.fromCodePoint(0x1f525);
  const segments = parseSafeLinks(`Pai ${rocket} mandou https://vaultlan.com/pt ${fire}`);
  assert.deepEqual(segments, [
    { type: "text", value: `Pai ${rocket} mandou ` },
    { type: "link", value: "https://vaultlan.com/pt", href: "https://vaultlan.com/pt" },
    { type: "text", value: ` ${fire}` },
  ]);
});
