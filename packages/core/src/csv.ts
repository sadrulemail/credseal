/** RFC 4180 CSV parser: quoted fields, escaped quotes, CRLF or LF line ends, an optional BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const char = input[i]!;
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && field === '') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

/** Header names reduced to compare loosely: `Learner ID`, `learner_id` and `learnerId` all match. */
export function headerKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Rows as objects keyed by `headerKey` of the first row. */
export function csvToRecords(text: string): { headers: string[]; records: Record<string, string>[] } {
  const [headerRow, ...rows] = parseCsv(text);
  if (!headerRow) return { headers: [], records: [] };
  const keys = headerRow.map(headerKey);
  return {
    headers: headerRow.map((header) => header.trim()),
    records: rows.map((cells) =>
      Object.fromEntries(keys.map((key, index) => [key, (cells[index] ?? '').trim()])),
    ),
  };
}

/** Quotes a value for CSV output when needed, and neutralises spreadsheet formula injection. */
export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
