const IGNORED_DESTINATIONS = new Set([
  'fonttbl',
  'colortbl',
  'stylesheet',
  'info',
  'pict',
  'object',
  'header',
  'footer',
  'headerl',
  'headerr',
  'headerf',
  'footerl',
  'footerr',
  'footerf',
  'footnote',
  'listtable',
  'listoverridetable',
  'rsidtbl',
  'generator',
  'xmlnstbl',
  'fldinst',
  'latentstyles',
  'datastore',
  'themedata',
  'colorschememapping',
  'shprslt',
  'shpinst',
  'sp',
  'pnseclvl',
  'revtbl',
  'pgdsctbl',
  'aftnsep',
  'aftnsepc',
  'aftncn',
  'ftnsep',
  'ftnsepc',
  'ftncn',
  'bkmkstart',
  'bkmkend',
  'datafield',
  'template',
  'userprops',
  'mmathPr',
]);

interface RtfGroupState {
  uc: number;
  skipGroup: boolean;
}

interface PositionedText {
  posx: number;
  posy: number;
  text: string;
}

function decodeHexBytes(bytes: number[]): string {
  if (bytes.length === 0) return '';
  const arr = new Uint8Array(bytes);
  try {
    return new TextDecoder('windows-1256').decode(arr);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(arr);
  }
}

function cleanCellText(raw: string): string {
  return raw
    .replace(/\u200F/g, '')
    .replace(/\u200E/g, '')
    .replace(/\r/g, '')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function groupPositionedItems(items: PositionedText[]): string[][] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.posy - b.posy || a.posx - b.posx);
  const lines: PositionedText[][] = [];

  for (const item of sorted) {
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(item.posy - lastLine[0].posy) <= 80) {
      lastLine.push(item);
    } else {
      lines.push([item]);
    }
  }

  return lines
    .map((line) =>
      line
        .sort((a, b) => a.posx - b.posx)
        .map((item) => cleanCellText(item.text))
        .filter((t) => t.length > 0),
    )
    .filter((row) => row.length > 0);
}

/**
 * Extracts tabular rows from an RTF document (supports standard \trowd/\cell/\row tables,
 * Windows-1256 hex escapes, Unicode \uN escapes, Crystal/Stimulsoft positioned text boxes,
 * and tab-delimited paragraphs).
 */
export function parseRtfToRows(rtfText: string): string[][] {
  const stack: RtfGroupState[] = [{ uc: 1, skipGroup: false }];
  let byteBuffer: number[] = [];
  let skipChars = 0;

  let currentText = '';
  let currentRow: string[] = [];
  const tableRows: string[][] = [];

  let currentPosX: number | null = null;
  let currentPosY: number | null = null;
  let hasTableCells = false;
  const positionedItems: PositionedText[] = [];
  const tabRows: string[][] = [];

  const flushBytes = () => {
    if (byteBuffer.length > 0) {
      currentText += decodeHexBytes(byteBuffer);
      byteBuffer = [];
    }
  };

  const finishParagraph = () => {
    flushBytes();
    const trimmed = cleanCellText(currentText.replace(/\t/g, ' \t '));
    if (trimmed.length > 0) {
      if (currentPosX !== null && currentPosY !== null) {
        positionedItems.push({ posx: currentPosX, posy: currentPosY, text: trimmed });
      }
      if (currentText.includes('\t')) {
        const parts = currentText.split('\t').map(cleanCellText);
        if (parts.some((p) => p.length > 0)) {
          tabRows.push(parts);
        }
      } else {
        tabRows.push([cleanCellText(currentText)]);
      }
    }
    currentText = '';
    currentPosX = null;
    currentPosY = null;
  };

  const len = rtfText.length;
  let i = 0;

  while (i < len) {
    const top = stack[stack.length - 1];
    const ch = rtfText[i];

    if (ch === '{') {
      flushBytes();
      skipChars = 0;
      stack.push({ uc: top.uc, skipGroup: top.skipGroup });
      i++;
      continue;
    }

    if (ch === '}') {
      flushBytes();
      skipChars = 0;
      if (stack.length > 1) stack.pop();
      i++;
      continue;
    }

    if (top.skipGroup) {
      if (ch === '\\' && i + 1 < len) {
        i += 2;
      } else {
        i++;
      }
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      i++;
      continue;
    }

    if (ch === '\\') {
      if (i + 1 >= len) break;
      const next = rtfText[i + 1];

      // Hex escape \'hh
      if (next === "'" && i + 3 < len) {
        const hex = rtfText.slice(i + 2, i + 4);
        const byteVal = Number.parseInt(hex, 16);
        i += 4;
        if (skipChars > 0) {
          skipChars--;
          continue;
        }
        if (!Number.isNaN(byteVal)) {
          byteBuffer.push(byteVal);
        }
        continue;
      }

      flushBytes();

      // Ignorable destination \*
      if (next === '*') {
        top.skipGroup = true;
        skipChars = 0;
        i += 2;
        continue;
      }

      // Escaped literal characters
      if (next === '\\' || next === '{' || next === '}') {
        i += 2;
        if (skipChars > 0) {
          skipChars--;
        } else {
          currentText += next;
        }
        continue;
      }
      if (next === '~') {
        i += 2;
        if (skipChars > 0) {
          skipChars--;
        } else {
          currentText += ' ';
        }
        continue;
      }
      if (next === '_') {
        i += 2;
        if (skipChars > 0) {
          skipChars--;
        } else {
          currentText += '-';
        }
        continue;
      }
      if (next === '-') {
        i += 2;
        continue;
      }
      if (next === '\r' || next === '\n') {
        i += 2;
        currentText += ' ';
        continue;
      }

      // Control word \[a-zA-Z]+(-?\d+)? ?
      if (/[a-zA-Z]/.test(next)) {
        skipChars = 0;
        let j = i + 1;
        while (j < len && /[a-zA-Z]/.test(rtfText[j])) j++;
        const word = rtfText.slice(i + 1, j);

        let paramStr = '';
        if (j < len && (rtfText[j] === '-' || /[0-9]/.test(rtfText[j]))) {
          let k = j;
          if (rtfText[k] === '-') k++;
          while (k < len && /[0-9]/.test(rtfText[k])) k++;
          paramStr = rtfText.slice(j, k);
          j = k;
        }
        const param = paramStr.length > 0 ? Number.parseInt(paramStr, 10) : null;

        // Consume single space delimiter after control word
        if (j < len && rtfText[j] === ' ') j++;
        i = j;

        if (IGNORED_DESTINATIONS.has(word)) {
          top.skipGroup = true;
          continue;
        }

        if (word === 'uc' && param !== null) {
          top.uc = Math.max(0, param);
        } else if (word === 'u' && param !== null) {
          const code = param < 0 ? param + 65536 : param;
          currentText += String.fromCharCode(code);
          skipChars = top.uc;
        } else if (word === 'tab') {
          currentText += '\t';
        } else if (word === 'emdash') {
          currentText += '—';
        } else if (word === 'endash') {
          currentText += '–';
        } else if (word === 'lquote' || word === 'rquote') {
          currentText += "'";
        } else if (word === 'ldblquote' || word === 'rdblquote') {
          currentText += '"';
        } else if (word === 'line') {
          currentText += ' ';
        } else if (word === 'pard') {
          if (!hasTableCells && currentText.trim().length > 0) {
            finishParagraph();
          }
          currentPosX = null;
          currentPosY = null;
        } else if (word === 'posx' && param !== null) {
          currentPosX = param;
        } else if (word === 'posy' && param !== null) {
          currentPosY = param;
        } else if (word === 'cell' || word === 'nestcell') {
          hasTableCells = true;
          currentRow.push(cleanCellText(currentText));
          currentText = '';
          currentPosX = null;
          currentPosY = null;
        } else if (word === 'row' || word === 'nestrow') {
          if (currentText.trim().length > 0) {
            currentRow.push(cleanCellText(currentText));
            currentText = '';
          }
          if (currentRow.some((c) => c.length > 0)) {
            tableRows.push(currentRow);
          }
          currentRow = [];
        } else if (word === 'par') {
          if (!hasTableCells) {
            finishParagraph();
          } else {
            currentText += ' ';
          }
        }
        continue;
      }

      // Unknown symbol escape
      i += 2;
      continue;
    }

    // Plain character
    flushBytes();
    i++;
    if (skipChars > 0) {
      skipChars--;
      continue;
    }
    currentText += ch;
  }

  flushBytes();
  if (currentRow.some((c) => c.length > 0)) {
    tableRows.push(currentRow);
  }
  if (!hasTableCells && currentText.trim().length > 0) {
    finishParagraph();
  }

  if (tableRows.length > 0) {
    return tableRows;
  }

  const posRows = groupPositionedItems(positionedItems);
  if (posRows.length > 0) {
    return posRows;
  }

  return tabRows;
}

export async function readStudentRowsFromRtf(file: File): Promise<string[][]> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let rawText = new TextDecoder('utf-8').decode(bytes);
  if (rawText.includes('\uFFFD')) {
    rawText = new TextDecoder('latin1').decode(bytes);
  }
  if (!rawText.trimStart().startsWith('{\\rtf')) {
    throw new Error('فایل انتخاب‌شده RTF معتبر نیست.');
  }
  const rows = parseRtfToRows(rawText);
  if (rows.length === 0) {
    throw new Error('جدولی از دانشجویان در فایل RTF پیدا نشد.');
  }
  return rows;
}
