export type LinkSegment =
  | { type: "text"; value: string }
  | { type: "link"; value: string; href: string };

const HTTP_URL_CANDIDATE = /https?:\/\/[^\s<>"'`]+/gi;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;
const SIMPLE_TRAILING_PUNCT = /[.,;:!?]/;

/**
 * Validates that a candidate string is strictly an absolute HTTP or HTTPS URL
 * with a non-empty hostname, no embedded credentials, no backslashes, and no control characters.
 */
export function isSafeHttpUrl(raw: string): string | null {
  if (!raw || raw.length > 2048 || CONTROL_CHAR_PATTERN.test(raw) || raw.includes("\\")) {
    return null;
  }
  const schemeSep = raw.indexOf("://");
  if (schemeSep < 4) return null;
  const scheme = raw.slice(0, schemeSep).toLowerCase();
  if (scheme !== "http" && scheme !== "https") return null;

  const afterScheme = raw.slice(schemeSep + 3);
  if (!afterScheme || afterScheme.startsWith("/")) return null;
  const authority = afterScheme.split(/[/?#]/, 1)[0] ?? "";
  if (!authority || authority.includes("@")) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname || parsed.username || parsed.password) return null;
    const normalized = parsed.toString();
    return normalized.length <= 2048 ? normalized : null;
  } catch {
    return null;
  }
}

function stripTrailingPunctuation(candidate: string): { url: string; trailing: string } {
  let end = candidate.length;
  while (end > 0) {
    const ch = candidate[end - 1];
    if (SIMPLE_TRAILING_PUNCT.test(ch)) {
      end -= 1;
      continue;
    }
    if (ch === ")" || ch === "]" || ch === "}") {
      const open = ch === ")" ? "(" : ch === "]" ? "[" : "{";
      const slice = candidate.slice(0, end);
      let openCount = 0;
      let closeCount = 0;
      for (const c of slice) {
        if (c === open) openCount += 1;
        else if (c === ch) closeCount += 1;
      }
      if (closeCount > openCount) {
        end -= 1;
        continue;
      }
    }
    break;
  }
  return {
    url: candidate.slice(0, end),
    trailing: candidate.slice(end),
  };
}

/**
 * Splits notification or chat text into safe plain-text and clickable HTTP(S) link segments.
 * Any non-HTTP scheme (javascript:, file:, data:, vbscript:, mailto:, etc.) or malformed URL
 * remains plain inert text.
 */
export function parseSafeLinks(text: string): LinkSegment[] {
  if (!text) return [];
  const segments: LinkSegment[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.type === "text") {
      prev.value += value;
    } else {
      segments.push({ type: "text", value });
    }
  };

  HTTP_URL_CANDIDATE.lastIndex = 0;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = HTTP_URL_CANDIDATE.exec(text)) !== null) {
    const start = match.index;
    const rawMatch = match[0];
    if (start > cursor) {
      pushText(text.slice(cursor, start));
    }

    const { url, trailing } = stripTrailingPunctuation(rawMatch);
    const safeHref = isSafeHttpUrl(url);
    if (safeHref) {
      segments.push({ type: "link", value: url, href: safeHref });
      pushText(trailing);
    } else {
      pushText(rawMatch);
    }

    cursor = start + rawMatch.length;
  }

  if (cursor < text.length) {
    pushText(text.slice(cursor));
  }

  return segments;
}
