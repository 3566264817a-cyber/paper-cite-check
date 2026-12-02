import type { CitationFormat, ParsedCitation } from './types.ts';

const DOI_REGEX = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/i;

/**
 * Clean common LaTeX accent escapes and wrapping braces from BibTeX values.
 */
export function cleanLatex(input: string): string {
  return input
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\_/g, '_')
    .replace(/\\"/g, '')
    .replace(/\\'/g, '')
    .replace(/\\`/g, '')
    .replace(/\\~/g, '')
    .replace(/\\=/g, '')
    .replace(/\\\^/g, '')
    .replace(/\\textendash/g, '-')
    .replace(/--/g, '-')
    .replace(/~/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract and normalize a DOI string from arbitrary citation text.
 */
export function extractDoi(text: string): string | null {
  if (!text) return null;
  const urlMatch = text.match(/https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/[^\s,\]}>"']+)/i);
  if (urlMatch?.[1]) {
    return urlMatch[1].replace(/[.,;)\]}]+$/g, '').trim();
  }
  const explicitMatch = text.match(/\bdoi\s*[:=]\s*\{?\s*(10\.\d{4,9}\/[^\s,\]}>"']+)\s*\}?/i);
  if (explicitMatch?.[1]) {
    return explicitMatch[1].replace(/[.,;)\]}]+$/g, '').trim();
  }
  const bareMatch = text.match(DOI_REGEX);
  if (bareMatch?.[1]) {
    return bareMatch[1].replace(/[.,;)\]}]+$/g, '').trim();
  }
  return null;
}

/**
 * Extract the most plausible publication year (1900–2030) from citation text.
 */
export function extractYear(text: string): number | null {
  // Prefer year inside parentheses like (2023) or after comma `, 2023`
  const parenMatch = text.match(/[（(]((?:19|20)\d{2})[a-z]?[）)]/);
  if (parenMatch?.[1]) {
    const y = Number(parenMatch[1]);
    if (y >= 1900 && y <= 2030) return y;
  }
  const commaMatch = text.match(/[,，.\s]((?:19|20)\d{2})(?=[\s,，.;:)]|$)/);
  if (commaMatch?.[1]) {
    const y = Number(commaMatch[1]);
    if (y >= 1900 && y <= 2030) return y;
  }
  const allYears = text.match(/\b((?:19|20)\d{2})\b/g);
  if (allYears && allYears.length > 0) {
    // Avoid picking years embedded in DOI prefixes if another year exists
    const cleanTextWithoutDoi = text.replace(/10\.\d{4,9}\/\S+/g, '');
    const nonDoiYears = cleanTextWithoutDoi.match(/\b((?:19|20)\d{2})\b/g);
    const pool = nonDoiYears && nonDoiYears.length > 0 ? nonDoiYears : allYears;
    for (const token of pool) {
      const y = Number(token);
      if (y >= 1900 && y <= 2030) return y;
    }
  }
  return null;
}

/**
 * Split author lists across BibTeX (`and`), GB/T 7714 (`, ` / `，`), IEEE (`and`), and APA (`&`).
 */
export function splitAuthors(rawAuthors: string): string[] {
  const cleaned = cleanLatex(rawAuthors)
    .replace(/\bet\s+al\.?/gi, '')
    .replace(/[，,]\s*等\.?$/g, '')
    .replace(/\s+等\.?$/g, '')
    .trim();

  if (!cleaned) return [];

  // BibTeX style uses ` and ` as explicit separator
  if (/\sand\s/i.test(cleaned) && !cleaned.includes('，')) {
    // Handle IEEE "A. B. Smith, C. D. Jones, and E. F. Lee"
    const byAnd = cleaned.split(/\s+and\s+/i);
    const out: string[] = [];
    for (const part of byAnd) {
      const trimmed = part.replace(/,\s*$/, '').trim();
      if (!trimmed) continue;
      // Check if comma-separated multiple authors like "A. Smith, B. Jones" vs single "Smith, A."
      const commaParts = trimmed.split(/\s*,\s*/).filter(Boolean);
      if (commaParts.length >= 2 && commaParts.every((p) => p.split(/\s+/).length >= 2)) {
        out.push(...commaParts);
      } else {
        out.push(trimmed);
      }
    }
    return out.map((a) => a.replace(/\.+$/, '').trim()).filter(Boolean);
  }

  // APA style with ` & ` and `Surname, I., Surname2, I.`
  if (cleaned.includes('&')) {
    const normalized = cleaned.replace(/,\s*&\s*/g, '; ').replace(/\s*&\s*/g, '; ');
    // Detect "Surname, A. B., Surname2, C. D."
    const apaRegex = /([^,;]+,\s*(?:[A-Z]\.\s*)+)/g;
    const apaMatches = normalized.match(apaRegex);
    if (apaMatches && apaMatches.length >= 2) {
      return apaMatches.map((m) => m.trim().replace(/,$/, ''));
    }
    return normalized
      .split(/[;；]/)
      .flatMap((seg) => seg.split(/,\s*(?=[A-Z\u4e00-\u9fa5])/))
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // Semicolon separated
  if (/[;；]/.test(cleaned)) {
    return cleaned
      .split(/[;；]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // Comma separated: check whether it's "Surname, Given" (single author) vs "Author1, Author2"
  const commaParts = cleaned.split(/\s*[,，、]\s*/).filter(Boolean);
  if (commaParts.length === 2 && /^[A-Z]\.?(\s*[A-Z]\.?)*$/.test(commaParts[1])) {
    return [`${commaParts[0]}, ${commaParts[1]}`];
  }
  if (commaParts.length >= 4 && commaParts.every((_, idx) => idx % 2 === 0 || /^[A-Z]\.?(\s*[A-Z]\.?)*$/.test(commaParts[idx]))) {
    const paired: string[] = [];
    for (let i = 0; i < commaParts.length; i += 2) {
      paired.push(commaParts[i + 1] ? `${commaParts[i]}, ${commaParts[i + 1]}` : commaParts[i]);
    }
    return paired;
  }

  return commaParts.map((s) => s.trim()).filter(Boolean);
}

/**
 * Parse one or more BibTeX entries safely, supporting nested braces and multiline values.
 */
export function parseBibtexEntries(text: string): ParsedCitation[] {
  const results: ParsedCitation[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const atIndex = text.indexOf('@', cursor);
    if (atIndex === -1) break;

    const headerMatch = text.slice(atIndex).match(/^@([a-zA-Z]+)\s*([{(])/);
    if (!headerMatch) {
      cursor = atIndex + 1;
      continue;
    }

    const entryType = headerMatch[1].toLowerCase();
    const openChar = headerMatch[2];
    const closeChar = openChar === '{' ? '}' : ')';

    // Ignore @comment, @preamble, @string
    const bodyStart = atIndex + headerMatch[0].length;
    let depth = 1;
    let pos = bodyStart;
    while (pos < text.length && depth > 0) {
      const ch = text[pos];
      if (ch === openChar) depth++;
      else if (ch === closeChar) depth--;
      pos++;
    }

    const rawEntry = text.slice(atIndex, pos).trim();
    cursor = pos;

    if (['comment', 'preamble', 'string'].includes(entryType)) continue;

    const inner = text.slice(bodyStart, Math.max(bodyStart, pos - 1));
    const firstComma = inner.indexOf(',');
    if (firstComma === -1) continue;

    const citeKey = inner.slice(0, firstComma).trim();
    const fieldsStr = inner.slice(firstComma + 1);
    const fields = parseBibtexFields(fieldsStr);

    const rawTitle = fields.title ? cleanLatex(fields.title) : '';
    const rawAuthor = fields.author || fields.editor || '';
    const authors = splitAuthors(rawAuthor);
    const year = fields.year ? extractYear(fields.year) : extractYear(rawEntry);
    const journal = cleanLatex(
      fields.journal || fields.booktitle || fields.publisher || fields.howpublished || '',
    );
    const doi = extractDoi(fields.doi || fields.url || rawEntry);

    results.push({
      id: `cit-bib-${results.length + 1}`,
      index: results.length + 1,
      format: 'BibTeX',
      citeKey: citeKey || `ref_${results.length + 1}`,
      entryType,
      raw: rawEntry,
      title: rawTitle || '(未解析出标题)',
      authors,
      year,
      journal,
      volume: fields.volume ? cleanLatex(fields.volume) : undefined,
      issue: fields.number ? cleanLatex(fields.number) : undefined,
      pages: fields.pages ? cleanLatex(fields.pages) : undefined,
      doi,
      url: fields.url ? cleanLatex(fields.url) : undefined,
    });
  }

  return results;
}

function parseBibtexFields(fieldsStr: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let i = 0;
  const n = fieldsStr.length;

  while (i < n) {
    while (i < n && /[\s,]/.test(fieldsStr[i])) i++;
    if (i >= n) break;

    const keyStart = i;
    while (i < n && /[a-zA-Z0-9_-]/.test(fieldsStr[i])) i++;
    const key = fieldsStr.slice(keyStart, i).toLowerCase();
    while (i < n && /\s/.test(fieldsStr[i])) i++;

    if (!key || fieldsStr[i] !== '=') {
      while (i < n && fieldsStr[i] !== ',' && fieldsStr[i] !== '\n') i++;
      continue;
    }
    i++; // skip '='
    while (i < n && /\s/.test(fieldsStr[i])) i++;

    let value = '';
    if (fieldsStr[i] === '{') {
      let depth = 1;
      i++;
      const valStart = i;
      while (i < n && depth > 0) {
        if (fieldsStr[i] === '{') depth++;
        else if (fieldsStr[i] === '}') depth--;
        i++;
      }
      value = fieldsStr.slice(valStart, Math.max(valStart, i - 1));
    } else if (fieldsStr[i] === '"') {
      i++;
      const valStart = i;
      while (i < n) {
        if (fieldsStr[i] === '"' && fieldsStr[i - 1] !== '\\') break;
        i++;
      }
      value = fieldsStr.slice(valStart, i);
      if (fieldsStr[i] === '"') i++;
    } else {
      const valStart = i;
      while (i < n && fieldsStr[i] !== ',' && fieldsStr[i] !== '\n') i++;
      value = fieldsStr.slice(valStart, i);
    }

    fields[key] = value.trim();
  }

  return fields;
}

/**
 * Parse a single non-BibTeX reference line (GB/T 7714, IEEE, APA, or Markdown/Plaintext).
 */
export function parseTextCitationLine(rawLine: string, index: number): ParsedCitation {
  // Strip markdown bullet/list prefix and formatting symbols (*, _, markdown links)
  const cleanedLine = rawLine
    .trim()
    .replace(/^[-*+]\s+/, '')
    .replace(/^\[\d+\]\s*/, '')
    .replace(/^\(\d+\)\s*/, '')
    .replace(/^\d+[.)、]\s*/, '')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 $2')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .trim();

  const doi = extractDoi(cleanedLine);
  const year = extractYear(cleanedLine);

  // Strip trailing DOI/URL segment before structural parsing
  const bodyWithoutDoi = cleanedLine
    .replace(/\s*(?:https?:\/\/(?:dx\.)?doi\.org\/\S+|doi\s*[:=]\s*\S+)\.?/gi, '')
    .trim();

  // 1. GB/T 7714 detection: `[J]`, `[M]`, `[C]`, `[D]`, `[EB/OL]`, `[A]`, `[R]`, `[J/OL]`
  const gbtMatch = bodyWithoutDoi.match(
    /^(.+?)[.。]\s*(.+?)\s*[\[【]\s*(?:J|M|C|D|A|R|S|P|N|EB)(?:\/OL)?\s*[\]】]\s*[.。]?\s*(.*)$/i,
  );
  if (gbtMatch) {
    const authors = splitAuthors(gbtMatch[1]);
    const title = gbtMatch[2].trim().replace(/[。.]$/, '');
    const rest = gbtMatch[3].trim();
    const journalPart = rest.split(/[,，]/)[0]?.trim() || '';
    return buildTextCitation({
      index,
      format: 'GB/T 7714',
      raw: rawLine.trim(),
      title,
      authors,
      year,
      journal: journalPart,
      doi,
    });
  }

  // 2. IEEE detection: Authors, "Title," Journal, vol. X, pp. Y, Year.
  const ieeeMatch = bodyWithoutDoi.match(
    /^(.+?)[,，]\s*[“"](.+?)[,.，。]?[”"]\s*(.+)$/,
  );
  if (ieeeMatch) {
    const authors = splitAuthors(ieeeMatch[1]);
    const title = ieeeMatch[2].trim().replace(/[,，.]$/, '');
    const rest = ieeeMatch[3].trim();
    const journalPart = rest
      .replace(/^in\s+/i, '')
      .split(/,\s*(?:vol\.|no\.|pp\.|\d{4})/i)[0]
      ?.replace(/[,.]$/, '')
      .trim() || '';
    return buildTextCitation({
      index,
      format: 'IEEE',
      raw: rawLine.trim(),
      title,
      authors,
      year,
      journal: journalPart,
      doi,
    });
  }

  // 3. APA detection: Authors (Year). Title. Journal, Vol(Issue), Pages.
  const apaMatch = bodyWithoutDoi.match(
    /^(.+?)\s*[（(]((?:19|20)\d{2})[a-z]?[）)]\s*[.。]?\s*(.+)$/,
  );
  if (apaMatch) {
    const authors = splitAuthors(apaMatch[1]);
    const apaYear = Number(apaMatch[2]);
    const afterYear = apaMatch[3].trim();
    // Split Title and Journal by sentence period; preserve multi-part titles (e.g. "Part 1.—...")
    const sentences = afterYear
      .split(/(?<=[a-zA-Z0-9\u4e00-\u9fa5])[.。?!]\s+/)
      .filter(Boolean);
    const title = (
      sentences.length >= 2 ? sentences.slice(0, -1).join('. ') : sentences[0] || afterYear
    )
      .replace(/[.。]$/, '')
      .trim();
    const journalRaw = sentences.length >= 2 ? sentences[sentences.length - 1] : '';
    const journal = journalRaw.split(/[,，]/)[0]?.replace(/[.。]$/, '').trim() || '';
    return buildTextCitation({
      index,
      format: 'APA',
      raw: rawLine.trim(),
      title,
      authors,
      year: apaYear || year,
      journal,
      doi,
    });
  }

  // 4. Fallback Markdown / Plaintext heuristic
  const parts = bodyWithoutDoi.split(/[.。]\s+/).filter(Boolean);
  let authors: string[] = [];
  let title = bodyWithoutDoi;
  let journal = '';

  if (parts.length >= 2) {
    authors = splitAuthors(parts[0]);
    title = parts[1].replace(/[.。]$/, '').trim();
    journal = (parts[2] || '').split(/[,，]/)[0]?.trim() || '';
  }

  return buildTextCitation({
    index,
    format: 'Markdown/Plaintext',
    raw: rawLine.trim(),
    title,
    authors,
    year,
    journal,
    doi,
  });
}

function buildTextCitation(params: {
  index: number;
  format: CitationFormat;
  raw: string;
  title: string;
  authors: string[];
  year: number | null;
  journal: string;
  doi: string | null;
}): ParsedCitation {
  const firstSurname = extractPrimarySurname(params.authors[0] || 'ref');
  const yearPart = params.year ? String(params.year) : 'nd';
  const citeKey = `${firstSurname}${yearPart}_${params.index}`.replace(/[^a-zA-Z0-9_]/g, '');

  return {
    id: `cit-txt-${params.index}`,
    index: params.index,
    format: params.format,
    citeKey: citeKey || `ref_${params.index}`,
    entryType: 'article',
    raw: params.raw,
    title: params.title || '(未解析出标题)',
    authors: params.authors,
    year: params.year,
    journal: params.journal,
    doi: params.doi,
  };
}

export function extractPrimarySurname(author: string): string {
  const trimmed = author.trim();
  if (!trimmed) return 'unknown';
  // If Chinese characters present, keep cleaned Chinese name
  if (/[\u4e00-\u9fa5]/.test(trimmed)) {
    return trimmed.replace(/\s+/g, '');
  }
  // "Flory, P. J." or "de Gennes, P. G." -> "flory" / "degennes"
  if (trimmed.includes(',')) {
    return trimmed
      .split(',')[0]
      .trim()
      .toLowerCase()
      .replace(/[^a-z-]/g, '');
  }
  // GB/T 7714 uppercase surname-first style: "FLORY P J", "DE GENNES P G", "DASENBROCK-GAMMON N"
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length >= 2) {
    let trailingInitials = 0;
    for (let i = tokens.length - 1; i >= 1; i--) {
      if (/^[A-Z]\.?$/.test(tokens[i])) {
        trailingInitials++;
      } else {
        break;
      }
    }
    if (trailingInitials > 0) {
      const surnameParts = tokens.slice(0, tokens.length - trailingInitials);
      if (surnameParts.every((p) => /^[A-Z][A-Z'-]+$/.test(p))) {
        return surnameParts
          .join('')
          .toLowerCase()
          .replace(/[^a-z-]/g, '');
      }
    }
  }
  // "P. G. de Gennes" -> handle nobiliary particle
  const lowerTokens = tokens.map((t) => t.toLowerCase().replace(/[^a-z'-]/g, '')).filter(Boolean);
  if (
    lowerTokens.length >= 2 &&
    ['de', 'van', 'von', 'la', 'del', 'da'].includes(lowerTokens[lowerTokens.length - 2])
  ) {
    return `${lowerTokens[lowerTokens.length - 2]}${lowerTokens[lowerTokens.length - 1]}`;
  }
  return lowerTokens[lowerTokens.length - 1] || 'unknown';
}

/**
 * Main entry point: parses dirty input that may contain BibTeX, GB/T 7714,
 * IEEE, APA, Markdown lists, or mixed formats in a single document.
 */
export function parseCitations(rawInput: string): ParsedCitation[] {
  const text = rawInput.replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const citations: ParsedCitation[] = [];

  // Extract BibTeX blocks first, replacing them with blank placeholders so we can parse any remaining text lines cleanly
  let remaining = text;
  if (/@[a-zA-Z]+\s*[{(]/.test(text)) {
    const bibEntries = parseBibtexEntries(text);
    for (const entry of bibEntries) {
      citations.push(entry);
      remaining = remaining.replace(entry.raw, '\n');
    }
  }

  // Parse remaining non-BibTeX lines
  const lines = remaining.split('\n');
  const candidateLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    // Ignore Markdown headings, comments, horizontal rules
    if (/^#{1,6}\s/.test(trimmed)) continue;
    if (/^(%|\/\/|<!--|---+$|\*\*\*+$)/.test(trimmed)) continue;
    if (/^(references|参考文献|bibliography)\s*[:：]?$/i.test(trimmed)) continue;

    // If a line starts with continuation text (e.g. standalone DOI line right after a citation), merge it with previous line
    if (
      candidateLines.length > 0 &&
      (/^(?:doi\s*[:=]|https?:\/\/(?:dx\.)?doi\.org\/)/i.test(trimmed) ||
        (!/^(\[\d+\]|\(\d+\)|\d+[.)、]|[-*+]\s)/.test(trimmed) && trimmed.length < 48 && !/[.。]/.test(trimmed)))
    ) {
      candidateLines[candidateLines.length - 1] += ` ${trimmed}`;
      continue;
    }

    // Filter out tiny stray noise lines
    if (trimmed.length < 14 && !DOI_REGEX.test(trimmed)) continue;
    candidateLines.push(trimmed);
  }

  for (const line of candidateLines) {
    citations.push(parseTextCitationLine(line, citations.length + 1));
  }

  // Re-index sequentially
  return citations.map((c, idx) => ({
    ...c,
    index: idx + 1,
    id: `cit-${idx + 1}`,
  }));
}
