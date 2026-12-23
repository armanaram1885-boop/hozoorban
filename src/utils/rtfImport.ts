import JSZip from 'jszip';
import { normalizeDigits, normalizePersianText } from './persian';

interface GroupState {
  uc: number;
  fontId: number;
  skip: boolean;
  inShpTxt: boolean;
  posX: number | null;
  posY: number | null;
  isPositioned: boolean;
}

interface PositionedFragment {
  x: number;
  y: number;
  text: string;
}

interface TableRowRecord {
  cells: string[];
  cellXs: number[];
}

interface RowBuffer {
  cells: string[];
  cellXs: number[];
  defXs: number[];
  currentCell: string;
  sawContent: boolean;
}

interface DetectedCols {
  rowIdx?: number;
  numberIdx?: number;
  lastIdx?: number;
  firstIdx?: number;
  fullIdx?: number;
  phoneIdx?: number;
  numberX?: number;
  lastX?: number;
  firstX?: number;
  fullX?: number;
  phoneX?: number;
  fullIsLastFirst: boolean;
  headerLen: number;
  hasXs: boolean;
}

interface ExtractedStudentRow {
  number: string;
  lastName: string;
  firstName: string;
  phone: string;
}

// Keep header/headerl/headerr/headerf/shprslt because reporting tools (SSRS/Crystal/FastReport)
// often place the repeated column headers (ردیف / کد دانشجو / نام خانوادگی / نام) inside \header
// or the fallback table inside \shprslt.
const SKIP_DESTINATIONS = new Set([
  'fonttbl',
  'colortbl',
  'expandedcolortbl',
  'stylesheet',
  'listtable',
  'listoverridetable',
  'rsidtbl',
  'revtbl',
  'info',
  'pict',
  'shppict',
  'nonshppict',
  'object',
  'objdata',
  'objclass',
  'objname',
  'blipuid',
  'themedata',
  'colorschememapping',
  'datastore',
  'latentstyles',
  'xmlnstbl',
  'mmathPr',
  'generator',
  'operator',
  'author',
  'title',
  'subject',
  'keywords',
  'comment',
  'company',
  'category',
  'manager',
  'creatim',
  'revtim',
  'printim',
  'buptim',
  'footer',
  'footerl',
  'footerr',
  'footerf',
  'footnote',
  'annotation',
  'atnid',
  'atnauthor',
  'atnref',
  'atntime',
  'bkmkstart',
  'bkmkend',
  'fldinst',
  'pntext',
  'pnseclvl',
  'pn',
  'listtext',
  'pgdsctbl',
  'defchp',
  'defpap',
  'userprops',
  'template',
  'panose',
  'falt',
  'sv',
  'sn',
  'sp',
  'nesttableprops',
]);

const ROW_NOISE_KEYWORDS = [
  'ملاحظات',
  'خودداری',
  'نام درس',
  'کد درس',
  'کد مشخصه',
  'شماره گروه',
  'نام استاد',
  'تاریخ چاپ',
  'ساعت چاپ',
  'تاریخ و ساعت',
  'امتحان',
  'تشکیل کلاس',
  'زمان تشکیل',
  'نیمسال',
  'لیست حضور',
  'تعداد واحد',
  'واحد تئوری',
  'واحد عملی',
  'رشته ایجاد',
  'صفحه :',
  'صفحه:',
  'پایان ترم',
  'استاد گرامی',
  'بصورت دستی',
];

const HEADER_SKIP_WORDS = [
  'درس',
  'استاد',
  'مشخصه',
  'گروه',
  'واحد',
  'رشته',
  'امتحان',
  'تشکیل',
  'چاپ',
  'ملاحظات',
  'تحصیلات',
  'تکمیلی',
  'تاریخ',
  'ساعت',
  'کلاس',
  'نیمسال',
  'وضعیت',
  'ملی',
  'national',
  'meli',
  'melli',
];

const ARABIC_CHAR_RE = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function cleanCellText(value: string): string {
  // NFKC converts Arabic Presentation Forms-A/B (U+FB50..U+FEFF) emitted by old
  // Crystal Reports / FastReport RTF exports back into standard base Arabic/Persian chars.
  const normalized = value.normalize('NFKC');
  return normalizePersianText(
    normalized
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\u00A0/g, ' ')
      .replace(/\u0640/g, '')
      .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, ''),
  );
}

function headerKey(value: string): string {
  return cleanCellText(value)
    .replace(/[\s_\-\u200C:：]+/g, '')
    .toLowerCase();
}

function isNoiseLine(text: string): boolean {
  const norm = cleanCellText(text);
  if (!norm) return true;
  return ROW_NOISE_KEYWORDS.some((kw) => norm.includes(kw));
}

function createDecoder(label: string): TextDecoder {
  try {
    return new TextDecoder(label, { fatal: false });
  } catch {
    return new TextDecoder('windows-1252', { fatal: false });
  }
}

function decodeHexBytes(
  bytes: number[],
  encoding: 'windows-1256' | 'windows-1252' | 'utf-8',
  dec1256: TextDecoder,
  dec1252: TextDecoder,
  decUtf8: TextDecoder,
): string {
  if (bytes.length === 0) return '';
  const arr = new Uint8Array(bytes);
  if (encoding === 'utf-8') return decUtf8.decode(arr);
  if (encoding === 'windows-1256') return dec1256.decode(arr);
  if (bytes.length >= 2 && bytes.some((b) => b >= 0xc2 && b <= 0xdf)) {
    try {
      const strict = new TextDecoder('utf-8', { fatal: true }).decode(arr);
      if (ARABIC_CHAR_RE.test(strict)) return strict;
    } catch {
      // fall back to declared encoding
    }
  }
  return dec1252.decode(arr);
}

function parseFontCharsets(rawLatin1: string): {
  fontCharsets: Map<number, number>;
  hasArabicFont: boolean;
  ansicpg: number | null;
} {
  const fontCharsets = new Map<number, number>();
  let hasArabicFont = false;

  const cpgMatch = rawLatin1.match(/\\ansicpg(\d+)/);
  const ansicpg = cpgMatch ? Number.parseInt(cpgMatch[1], 10) : null;

  const fontTblStart = rawLatin1.indexOf('\\fonttbl');
  if (fontTblStart >= 0) {
    let start = fontTblStart;
    while (start > 0 && rawLatin1[start] !== '{') start--;
    let depth = 0;
    let end = start;
    for (let i = start; i < rawLatin1.length && i < start + 128000; i++) {
      const ch = rawLatin1[i];
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    const fontTblStr = rawLatin1.slice(
      start,
      end > start ? end : Math.min(rawLatin1.length, start + 32000),
    );
    const entryRe = /\\f(\d+)\b([^;{}]*)/g;
    let m: RegExpExecArray | null;
    while ((m = entryRe.exec(fontTblStr)) !== null) {
      const fontId = Number.parseInt(m[1], 10);
      const body = m[2];
      const cpgFont = body.match(/\\cpg(\d+)/);
      const csMatch = body.match(/\\fcharset(\d+)/);
      if (cpgFont && Number.parseInt(cpgFont[1], 10) === 1256) {
        fontCharsets.set(fontId, 178);
        hasArabicFont = true;
      } else if (csMatch) {
        const charset = Number.parseInt(csMatch[1], 10);
        fontCharsets.set(fontId, charset);
        if (charset === 178) hasArabicFont = true;
      } else if (
        /arabic|persian|farsi|nazanin|mitra|zar|badr|titr|koodak|roya|yagut|yekan|vazir|iransans|tahoma|lotus|trafic|traffic|nazli|bnazanin/i.test(
          body,
        )
      ) {
        fontCharsets.set(fontId, 178);
        hasArabicFont = true;
      }
    }
  }

  return { fontCharsets, hasArabicFont, ansicpg };
}

function isHexDigit(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 70) ||
    (code >= 97 && code <= 102)
  );
}

function makeRowBuffer(): RowBuffer {
  return { cells: [], cellXs: [], defXs: [], currentCell: '', sawContent: false };
}

function parseRtfDocument(
  rawBytes: Uint8Array,
  forcePersian1256: boolean,
): {
  tableRows: TableRowRecord[];
  nestedRows: TableRowRecord[];
  positionedFragments: PositionedFragment[];
  plainText: string;
  hasArabicText: boolean;
} {
  let raw = '';
  const chunkSize = 8192;
  for (let i = 0; i < rawBytes.length; i += chunkSize) {
    const slice = rawBytes.subarray(i, Math.min(i + chunkSize, rawBytes.length));
    raw += String.fromCharCode(...slice);
  }

  const { fontCharsets, hasArabicFont, ansicpg } = parseFontCharsets(raw);
  const defaultEncoding: 'windows-1256' | 'windows-1252' | 'utf-8' = forcePersian1256
    ? 'windows-1256'
    : ansicpg === 65001
      ? 'utf-8'
      : ansicpg === 1256 || hasArabicFont
        ? 'windows-1256'
        : ansicpg === 1252
          ? 'windows-1252'
          : 'windows-1256';

  const dec1256 = createDecoder('windows-1256');
  const dec1252 = createDecoder('windows-1252');
  const decUtf8 = createDecoder('utf-8');

  const tableRows: TableRowRecord[] = [];
  const nestedRows: TableRowRecord[] = [];
  const outerBuf = makeRowBuffer();
  const innerBuf = makeRowBuffer();
  const positionedFragments: PositionedFragment[] = [];

  let plainText = '';
  let currentFragText = '';
  let currentFragX: number | null = null;
  let currentFragY: number | null = null;
  let inTable = false;
  let pendingSkipChars = 0;
  let hexBuffer: number[] = [];
  let hasArabicText = false;
  let lastWasNestDef = false;

  const stack: GroupState[] = [
    {
      uc: 1,
      fontId: 0,
      skip: false,
      inShpTxt: false,
      posX: null,
      posY: null,
      isPositioned: false,
    },
  ];

  const currentState = () => stack[stack.length - 1];

  const resolveActiveEncoding = (fontId: number): 'windows-1256' | 'windows-1252' | 'utf-8' => {
    if (forcePersian1256) return 'windows-1256';
    if (ansicpg === 65001) return 'utf-8';
    const cs = fontCharsets.get(fontId);
    if (cs === 178) return 'windows-1256';
    if (cs === 0 || cs === 238 || cs === 162 || cs === 161 || cs === 177 || cs === 204) {
      return defaultEncoding === 'windows-1256' && !hasArabicFont ? 'windows-1252' : defaultEncoding;
    }
    return defaultEncoding;
  };

  const emitText = (txt: string) => {
    if (!txt) return;
    const st = currentState();
    if (st.skip) return;
    if (!hasArabicText && ARABIC_CHAR_RE.test(txt)) hasArabicText = true;
    outerBuf.currentCell += txt;
    innerBuf.currentCell += txt;
    if (txt.trim().length > 0) {
      outerBuf.sawContent = true;
      innerBuf.sawContent = true;
    }
    plainText += txt;
    if (st.isPositioned || st.inShpTxt) {
      currentFragText += txt;
      if (st.posX !== null) currentFragX = st.posX;
      if (st.posY !== null) currentFragY = st.posY;
    }
  };

  const flushHex = () => {
    if (hexBuffer.length === 0) return;
    const enc = resolveActiveEncoding(currentState().fontId);
    const decoded = decodeHexBytes(hexBuffer, enc, dec1256, dec1252, decUtf8);
    hexBuffer = [];
    emitText(decoded);
  };

  const flushPositionedFrag = () => {
    const cleaned = cleanCellText(currentFragText);
    if (cleaned && currentFragY !== null) {
      positionedFragments.push({ x: currentFragX ?? 0, y: currentFragY, text: cleaned });
    }
    currentFragText = '';
  };

  const pushRow = (target: TableRowRecord[], buf: RowBuffer) => {
    if (buf.cells.some((c) => c.length > 0)) {
      target.push({ cells: [...buf.cells], cellXs: [...buf.cellXs] });
    }
    buf.cells = [];
    buf.cellXs = [];
    buf.currentCell = '';
    buf.sawContent = false;
  };

  const pushCell = (buf: RowBuffer) => {
    const idx = buf.cells.length;
    buf.cells.push(cleanCellText(buf.currentCell));
    buf.cellXs.push(buf.defXs[idx] ?? -1);
    buf.currentCell = '';
    buf.sawContent = false;
  };

  const len = raw.length;
  let i = 0;

  while (i < len) {
    const ch = raw.charCodeAt(i);

    if (ch === 92 /* '\\' */) {
      i++;
      if (i >= len) break;
      const next = raw.charCodeAt(i);

      // Hex escape \'xx
      if (next === 39 /* '\'' */) {
        if (
          i + 2 < len &&
          isHexDigit(raw.charCodeAt(i + 1)) &&
          isHexDigit(raw.charCodeAt(i + 2))
        ) {
          const byte = Number.parseInt(raw.slice(i + 1, i + 3), 16);
          i += 3;
          if (pendingSkipChars > 0) {
            pendingSkipChars--;
            continue;
          }
          if (!currentState().skip) hexBuffer.push(byte);
          continue;
        }
        i++;
        continue;
      }

      if (next === 123 || next === 125 || next === 92) {
        i++;
        flushHex();
        if (pendingSkipChars > 0) {
          pendingSkipChars--;
          continue;
        }
        emitText(String.fromCharCode(next));
        continue;
      }

      if (next === 42 /* '*' */) {
        flushHex();
        pendingSkipChars = 0;
        i++;
        let p = i;
        while (p < len && (raw.charCodeAt(p) === 32 || raw.charCodeAt(p) === 10 || raw.charCodeAt(p) === 13)) {
          p++;
        }
        const peek = raw.slice(p, p + 18);
        if (!/^\\(shpinst|shptxt|nesttableprops)\b/.test(peek)) {
          currentState().skip = true;
        }
        if (/^\\nesttableprops\b/.test(peek)) {
          lastWasNestDef = true;
        }
        continue;
      }

      if (next === 126 /* '~' */) {
        flushHex();
        pendingSkipChars = 0;
        i++;
        emitText(' ');
        continue;
      }
      if (next === 95 /* '_' */) {
        flushHex();
        pendingSkipChars = 0;
        i++;
        emitText('-');
        continue;
      }
      if (next === 45 /* '-' */) {
        flushHex();
        i++;
        continue;
      }
      if (next === 10 || next === 13) {
        flushHex();
        pendingSkipChars = 0;
        i++;
        emitText('\n');
        continue;
      }

      if ((next >= 65 && next <= 90) || (next >= 97 && next <= 122)) {
        let wordEnd = i;
        while (wordEnd < len) {
          const c = raw.charCodeAt(wordEnd);
          if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) wordEnd++;
          else break;
        }
        const word = raw.slice(i, wordEnd);
        i = wordEnd;

        let param: number | null = null;
        if (
          i < len &&
          (raw.charCodeAt(i) === 45 || (raw.charCodeAt(i) >= 48 && raw.charCodeAt(i) <= 57))
        ) {
          let numEnd = i;
          if (raw.charCodeAt(numEnd) === 45) numEnd++;
          while (numEnd < len && raw.charCodeAt(numEnd) >= 48 && raw.charCodeAt(numEnd) <= 57) {
            numEnd++;
          }
          const numStr = raw.slice(i, numEnd);
          if (numStr !== '-') param = Number.parseInt(numStr, 10);
          i = numEnd;
        }
        if (i < len && raw.charCodeAt(i) === 32) i++;

        const st = currentState();

        if (word === 'u' && param !== null) {
          flushHex();
          pendingSkipChars = 0;
          if (!st.skip) {
            const codeUnit = param < 0 ? param + 65536 : param;
            emitText(String.fromCharCode(codeUnit));
            pendingSkipChars = st.uc;
          }
          continue;
        }

        flushHex();

        // Reset Unicode fallback skip counter on any structural or formatting control word
        // so \u1605\cell never eats the first digit of the next cell!
        if (
          word === 'cell' ||
          word === 'nestcell' ||
          word === 'row' ||
          word === 'nestrow' ||
          word === 'trowd' ||
          word === 'par' ||
          word === 'line' ||
          word === 'tab' ||
          word === 'sect' ||
          word === 'page' ||
          word === 'pard' ||
          word === 'cellx'
        ) {
          pendingSkipChars = 0;
        }

        if (word === 'uc' && param !== null) {
          st.uc = Math.max(0, param);
          continue;
        }
        if (word === 'f' && param !== null) {
          st.fontId = param;
          continue;
        }
        if (word === 'nesttableprops') {
          lastWasNestDef = true;
          st.skip = false;
          continue;
        }
        if (SKIP_DESTINATIONS.has(word)) {
          st.skip = true;
          continue;
        }
        if (word === 'fldrslt' || word === 'shprslt') {
          st.skip = false;
          continue;
        }
        if (word === 'shptxt') {
          st.inShpTxt = true;
          st.skip = false;
          continue;
        }
        if (word === 'cellx' && param !== null) {
          if (lastWasNestDef) {
            innerBuf.defXs.push(param);
          } else {
            outerBuf.defXs.push(param);
          }
          continue;
        }
        if (word === 'posx' && param !== null) {
          st.posX = param;
          st.isPositioned = true;
          continue;
        }
        if (word === 'posy' && param !== null) {
          if (
            currentFragText.trim().length > 0 &&
            currentFragY !== null &&
            Math.abs(param - currentFragY) > 10
          ) {
            flushPositionedFrag();
          }
          st.posY = param;
          st.isPositioned = true;
          continue;
        }
        if (word === 'zwnj') {
          emitText('\u200C');
          continue;
        }
        if (word === 'zwj') {
          emitText('\u200D');
          continue;
        }
        if (word === 'emspace' || word === 'enspace' || word === 'qmspace') {
          emitText(' ');
          continue;
        }
        if (word === 'lquote' || word === 'rquote') {
          emitText("'");
          continue;
        }
        if (word === 'ldblquote' || word === 'rdblquote') {
          emitText('"');
          continue;
        }
        if (word === 'endash' || word === 'emdash') {
          emitText('-');
          continue;
        }
        if (word === 'tab') {
          emitText('\t');
          continue;
        }
        if (word === 'line') {
          if (st.isPositioned || st.inShpTxt) {
            flushPositionedFrag();
            if (st.posY !== null) st.posY += 240;
          }
          emitText('\n');
          continue;
        }
        if (word === 'par' || word === 'sect' || word === 'page') {
          if (st.isPositioned || st.inShpTxt) flushPositionedFrag();
          if (!st.skip) {
            if (inTable) {
              outerBuf.currentCell += ' ';
              innerBuf.currentCell += ' ';
            }
            plainText += '\n';
          }
          continue;
        }
        if (word === 'pard') {
          if (currentFragText.trim().length > 0) flushPositionedFrag();
          st.posX = null;
          st.posY = null;
          st.isPositioned = false;
          continue;
        }
        if (word === 'trowd') {
          if (lastWasNestDef) {
            innerBuf.defXs = [];
          } else if (!st.skip) {
            if (outerBuf.cells.some((c) => c.length > 0)) {
              pushRow(tableRows, outerBuf);
            }
            outerBuf.defXs = [];
            outerBuf.currentCell = '';
            outerBuf.sawContent = false;
            inTable = true;
          }
          continue;
        }
        if (word === 'nestcell') {
          if (!st.skip) {
            pushCell(innerBuf);
            // Reset outer cell text so nested cells don't concatenate into the outer cell!
            outerBuf.currentCell = '';
            outerBuf.sawContent = false;
            plainText += '\t';
          }
          continue;
        }
        if (word === 'nestrow') {
          if (!st.skip) {
            if (innerBuf.sawContent && cleanCellText(innerBuf.currentCell).length > 0) {
              pushCell(innerBuf);
            }
            pushRow(nestedRows, innerBuf);
            outerBuf.currentCell = '';
            outerBuf.sawContent = false;
            plainText += '\n';
          }
          lastWasNestDef = false;
          continue;
        }
        if (word === 'cell') {
          if (!st.skip) {
            pushCell(outerBuf);
            innerBuf.currentCell = '';
            innerBuf.sawContent = false;
            plainText += '\t';
          }
          continue;
        }
        if (word === 'row') {
          if (!st.skip) {
            if (outerBuf.sawContent && cleanCellText(outerBuf.currentCell).length > 0) {
              pushCell(outerBuf);
            }
            pushRow(tableRows, outerBuf);
            innerBuf.currentCell = '';
            innerBuf.sawContent = false;
            plainText += '\n';
            inTable = false;
          }
          lastWasNestDef = false;
          continue;
        }
        if (word === 'intbl') {
          if (!st.skip) inTable = true;
          continue;
        }
        continue;
      }

      flushHex();
      i++;
      continue;
    }

    if (ch === 123 /* '{' */) {
      flushHex();
      pendingSkipChars = 0;
      const parent = currentState();
      stack.push({
        uc: parent.uc,
        fontId: parent.fontId,
        skip: parent.skip,
        inShpTxt: parent.inShpTxt,
        posX: parent.posX,
        posY: parent.posY,
        isPositioned: parent.isPositioned,
      });
      i++;
      continue;
    }

    if (ch === 125 /* '}' */) {
      flushHex();
      pendingSkipChars = 0;
      const popped = stack.length > 1 ? stack.pop()! : currentState();
      if (popped.inShpTxt && currentFragText.trim().length > 0) flushPositionedFrag();
      lastWasNestDef = false;
      i++;
      continue;
    }

    if (ch === 10 || ch === 13) {
      i++;
      continue;
    }

    flushHex();
    if (pendingSkipChars > 0) {
      pendingSkipChars--;
      i++;
      continue;
    }
    if (ch >= 0x20 && ch <= 0x7e) {
      emitText(String.fromCharCode(ch));
    } else if (ch >= 0x80) {
      if (!currentState().skip) hexBuffer.push(ch);
    }
    i++;
  }

  flushHex();
  if (currentFragText.trim().length > 0) flushPositionedFrag();
  if (innerBuf.cells.length > 0) pushRow(nestedRows, innerBuf);
  if (outerBuf.cells.length > 0) pushRow(tableRows, outerBuf);

  return { tableRows, nestedRows, positionedFragments, plainText, hasArabicText };
}

function groupPositionedFragmentsIntoRows(fragments: PositionedFragment[]): TableRowRecord[] {
  if (fragments.length === 0) return [];
  const sorted = [...fragments].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: { y: number; items: PositionedFragment[] }[] = [];

  for (const frag of sorted) {
    const existing = rows.find((r) => Math.abs(r.y - frag.y) <= 140);
    if (existing) {
      existing.items.push(frag);
      existing.y = (existing.y + frag.y) / 2;
    } else {
      rows.push({ y: frag.y, items: [frag] });
    }
  }

  return rows
    .sort((a, b) => a.y - b.y)
    .map((r) => {
      const items = r.items.sort((a, b) => a.x - b.x);
      return { cells: items.map((it) => it.text), cellXs: items.map((it) => it.x) };
    })
    .filter((r) => r.cells.some((c) => c.length > 0));
}

function detectColumnsInHeader(row: TableRowRecord): DetectedCols | null {
  const cells = row.cells;
  const cols: DetectedCols = {
    fullIsLastFirst: false,
    headerLen: cells.length,
    hasXs: row.cellXs.some((x) => x > 0),
  };

  for (let i = 0; i < cells.length; i++) {
    const raw = cleanCellText(cells[i]);
    if (!raw || raw.length > 50 || raw.includes(':') || raw.includes('：')) continue;
    const h = headerKey(raw);
    if (!h) continue;

    if (h === 'ردیف' || h === 'radif' || h === 'rowid' || h === 'no' || h === 'شمارهردیف') {
      if (cols.rowIdx === undefined) cols.rowIdx = i;
      continue;
    }
    if (HEADER_SKIP_WORDS.some((w) => h.includes(w))) continue;

    if (['تماس', 'تلفن', 'موبایل', 'همراه', 'phone', 'mobile', 'tel'].some((k) => h.includes(k))) {
      if (cols.phoneIdx === undefined) {
        cols.phoneIdx = i;
        cols.phoneX = row.cellXs[i];
      }
      continue;
    }

    const nameCount = (h.match(/نام/g) ?? []).length;
    if (
      h.includes('خانوادگی') ||
      h.includes('فامیل') ||
      h.includes('شهرت') ||
      h.includes('lastname') ||
      h.includes('surname') ||
      h.includes('family') ||
      h === 'lname'
    ) {
      const isCombined =
        nameCount >= 2 || h.includes('اسم') || (h.includes('نام') && h.includes('فامیل'));
      if (isCombined) {
        if (cols.fullIdx === undefined) {
          cols.fullIdx = i;
          cols.fullX = row.cellXs[i];
          cols.fullIsLastFirst =
            h.startsWith('نامخانوادگی') || h.startsWith('فامیل') || h.startsWith('شهرت');
        }
      } else if (cols.lastIdx === undefined) {
        cols.lastIdx = i;
        cols.lastX = row.cellXs[i];
      }
      continue;
    }

    if (
      h.includes('fullname') ||
      h.includes('namefamily') ||
      h.includes('studentname') ||
      h.includes('stname')
    ) {
      if (cols.fullIdx === undefined) {
        cols.fullIdx = i;
        cols.fullX = row.cellXs[i];
      }
      continue;
    }

    if (h === 'نام' || h === 'اسم' || h === 'نامدانشجو' || h === 'firstname' || h === 'fname') {
      if (cols.firstIdx === undefined) {
        cols.firstIdx = i;
        cols.firstX = row.cellXs[i];
      }
      continue;
    }

    if (
      [
        'کددانشجو',
        'شمارهدانشجو',
        'شمارهدانشجویی',
        'کددانشجویی',
        'دانشجو',
        'studentcode',
        'studentno',
        'studentid',
        'stcode',
        'stdcode',
        'stno',
        'stdno',
        'stuid',
        'stdid',
      ].some((k) => h.includes(k)) ||
      h === 'کد' ||
      h === 'code' ||
      h === 'id'
    ) {
      if (cols.numberIdx === undefined) {
        cols.numberIdx = i;
        cols.numberX = row.cellXs[i];
      }
    }
  }

  const hasName =
    cols.firstIdx !== undefined || cols.lastIdx !== undefined || cols.fullIdx !== undefined;
  return cols.numberIdx !== undefined && hasName ? cols : null;
}

function resolveCellByMode(
  row: TableRowRecord,
  colIdx: number | undefined,
  colX: number | undefined,
  headerLen: number,
  mode: 'x' | 'start' | 'end',
): string {
  if (colIdx === undefined) return '';
  if (mode === 'x' && colX !== undefined && colX > 0 && row.cellXs.some((x) => x > 0)) {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < row.cellXs.length; i++) {
      if (row.cellXs[i] <= 0) continue;
      const dist = Math.abs(row.cellXs[i] - colX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestDist <= 280) {
      return cleanCellText(row.cells[bestIdx] ?? '');
    }
  }
  const idx = mode === 'end' ? row.cells.length - 1 - (headerLen - 1 - colIdx) : colIdx;
  if (idx < 0 || idx >= row.cells.length) return '';
  return cleanCellText(row.cells[idx] ?? '');
}

function isValidStudentCode(raw: string): boolean {
  const norm = normalizeDigits(raw).replace(/\s+/g, '');
  if (!norm) return false;
  if (norm.includes(':') || norm.includes('/') || norm.includes('：')) return false;
  return /^\d{3,16}$/.test(norm);
}

function isValidNameText(raw: string): boolean {
  const norm = cleanCellText(raw);
  if (!norm || norm.length < 2) return false;
  if (isNoiseLine(norm)) return false;
  if (/^\d+$/.test(normalizeDigits(norm).replace(/\s+/g, ''))) return false;
  if (norm.includes(':') || norm.includes('：')) return false;
  return /[A-Za-z\u0600-\u06FF]/.test(norm);
}

function extractStudentsFromRows(rows: TableRowRecord[]): ExtractedStudentRow[] {
  const out: ExtractedStudentRow[] = [];
  const seenNumbers = new Set<string>();
  let activeCols: DetectedCols | null = null;
  let activeMode: 'x' | 'start' | 'end' = 'start';

  const tryRowWithMode = (
    row: TableRowRecord,
    cols: DetectedCols,
    mode: 'x' | 'start' | 'end',
  ): ExtractedStudentRow | null => {
    const rawNum = resolveCellByMode(row, cols.numberIdx, cols.numberX, cols.headerLen, mode);
    const number = normalizeDigits(rawNum).replace(/\s+/g, '');
    if (!isValidStudentCode(number)) return null;

    let lastName = resolveCellByMode(row, cols.lastIdx, cols.lastX, cols.headerLen, mode);
    let firstName = resolveCellByMode(row, cols.firstIdx, cols.firstX, cols.headerLen, mode);
    const full = resolveCellByMode(row, cols.fullIdx, cols.fullX, cols.headerLen, mode);
    let phone = normalizeDigits(
      resolveCellByMode(row, cols.phoneIdx, cols.phoneX, cols.headerLen, mode),
    ).replace(/\s+/g, '');

    if (!lastName && !firstName && full) {
      const cleaned = cleanCellText(full);
      const commaParts = cleaned
        .split(/[،,]/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (commaParts.length === 2) {
        lastName = commaParts[0];
        firstName = commaParts[1];
      } else {
        const words = cleaned.split(/\s+/).filter(Boolean);
        if (words.length >= 2) {
          if (cols.fullIsLastFirst) {
            lastName = words[0];
            firstName = words.slice(1).join(' ');
          } else {
            firstName = words[0];
            lastName = words.slice(1).join(' ');
          }
        } else {
          lastName = cleaned;
        }
      }
    }

    const joined = `${lastName} ${firstName}`.trim();
    if (!isValidNameText(joined)) return null;
    if (/^9\d{9}$/.test(phone)) phone = `0${phone}`;
    if (phone && !/^\+?\d{7,15}$/.test(phone)) phone = '';
    return { number, lastName, firstName, phone };
  };

  for (const row of rows) {
    if (row.cells.length === 0) continue;
    const maybeHeader = detectColumnsInHeader(row);
    if (maybeHeader) {
      activeCols = maybeHeader;
      activeMode = maybeHeader.hasXs ? 'x' : 'start';
      continue;
    }

    if (!activeCols) continue;
    if (isNoiseLine(row.cells.join(' '))) continue;

    const modes: ('x' | 'start' | 'end')[] = [activeMode, 'x', 'end', 'start'];
    let student: ExtractedStudentRow | null = null;
    for (const m of modes) {
      if (m === 'x' && !activeCols.hasXs) continue;
      const res = tryRowWithMode(row, activeCols, m);
      if (res) {
        student = res;
        activeMode = m;
        break;
      }
    }

    if (student && !seenNumbers.has(student.number)) {
      seenNumbers.add(student.number);
      out.push(student);
    }
  }

  return out;
}

function extractStudentsHeuristically(rows: TableRowRecord[]): ExtractedStudentRow[] {
  const out: ExtractedStudentRow[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (row.cells.length < 3) continue;
    if (isNoiseLine(row.cells.join(' '))) continue;

    const cells = row.cells.map((c) => cleanCellText(c)).filter((c) => c.length > 0);
    if (cells.length < 3) continue;

    let candidate: ExtractedStudentRow | null = null;
    for (let i = 0; i < cells.length; i++) {
      const code = normalizeDigits(cells[i]).replace(/\s+/g, '');
      if (!/^\d{3,16}$/.test(code)) continue;
      if (/^1[34]\d{2}$/.test(code)) continue; // skip standalone Jalali year like 1405

      const prev1 = cells[i - 1] ?? '';
      const prev2 = cells[i - 2] ?? '';
      const next1 = cells[i + 1] ?? '';
      const next2 = cells[i + 2] ?? '';

      const prevIsRowNum = /^\d{1,3}$/.test(normalizeDigits(prev1).replace(/\s+/g, ''));
      const nextIsRowNum = /^\d{1,3}$/.test(normalizeDigits(next1).replace(/\s+/g, ''));

      if (prevIsRowNum && isValidNameText(next1) && isValidNameText(next2)) {
        candidate = { number: code, lastName: next1, firstName: next2, phone: '' };
        break;
      }
      if (nextIsRowNum && isValidNameText(prev1) && isValidNameText(prev2)) {
        candidate = { number: code, lastName: prev1, firstName: prev2, phone: '' };
        break;
      }
      if (code.length >= 4 && isValidNameText(next1) && isValidNameText(next2)) {
        candidate = { number: code, lastName: next1, firstName: next2, phone: '' };
        break;
      }
      if (code.length >= 4 && isValidNameText(prev1) && isValidNameText(prev2)) {
        candidate = { number: code, lastName: prev1, firstName: prev2, phone: '' };
        break;
      }
    }

    if (candidate && !seen.has(candidate.number)) {
      seen.add(candidate.number);
      out.push(candidate);
    }
  }

  return out;
}

/**
 * Fallback for Crystal Reports / PDF-to-RTF files where each table cell is emitted
 * on its own paragraph/line instead of inside \cell...\row.
 */
function extractStudentsFromTokenStream(text: string): ExtractedStudentRow[] {
  const tokens = text
    .split(/[\r\n\t]+/)
    .map((t) => cleanCellText(t))
    .filter((t) => t.length > 0 && !isNoiseLine(t));

  const out: ExtractedStudentRow[] = [];
  const seen = new Set<string>();

  for (let i = 0; i + 3 < tokens.length; i++) {
    const a = normalizeDigits(tokens[i]).replace(/\s+/g, '');
    const b = normalizeDigits(tokens[i + 1]).replace(/\s+/g, '');
    const c = tokens[i + 2];
    const d = tokens[i + 3];

    // Pattern A: [rowNum, code, lastName, firstName]
    if (
      /^\d{1,3}$/.test(a) &&
      /^\d{4,16}$/.test(b) &&
      isValidNameText(c) &&
      isValidNameText(d)
    ) {
      if (!seen.has(b)) {
        seen.add(b);
        out.push({ number: b, lastName: c, firstName: d, phone: '' });
      }
      i += 3;
      continue;
    }

    // Pattern B: [firstName, lastName, code, rowNum]
    const cCode = normalizeDigits(c).replace(/\s+/g, '');
    const dRow = normalizeDigits(d).replace(/\s+/g, '');
    if (
      isValidNameText(tokens[i]) &&
      isValidNameText(tokens[i + 1]) &&
      /^\d{4,16}$/.test(cCode) &&
      /^\d{1,3}$/.test(dRow)
    ) {
      if (!seen.has(cCode)) {
        seen.add(cCode);
        out.push({ number: cCode, lastName: tokens[i + 1], firstName: tokens[i], phone: '' });
      }
      i += 3;
    }
  }

  return out;
}

function parseXmlOrHtmlTables(text: string): TableRowRecord[] {
  const parser = new DOMParser();
  const isHtml = /<html|<table|<body/i.test(text);
  const doc = parser.parseFromString(text, isHtml ? 'text/html' : 'application/xml');
  const rows: TableRowRecord[] = [];

  // HTML <tr>
  const trs = Array.from(doc.getElementsByTagName('tr'));
  for (const tr of trs) {
    const cells = Array.from(tr.children)
      .filter((el) => el.tagName === 'TD' || el.tagName === 'TH' || el.localName === 'td' || el.localName === 'th')
      .map((el) => cleanCellText(el.textContent ?? ''));
    if (cells.some((c) => c.length > 0)) rows.push({ cells, cellXs: [] });
  }

  // WordprocessingML <w:tr>
  if (rows.length === 0) {
    const wTrs = Array.from(doc.getElementsByTagNameNS('*', 'tr'));
    for (const tr of wTrs) {
      const cells = Array.from(tr.getElementsByTagNameNS('*', 'tc')).map((tc) =>
        cleanCellText(tc.textContent ?? ''),
      );
      if (cells.some((c) => c.length > 0)) rows.push({ cells, cellXs: [] });
    }
  }

  // SpreadsheetML <Row><Cell>
  if (rows.length === 0) {
    const sRows = Array.from(doc.getElementsByTagNameNS('*', 'Row'));
    for (const r of sRows) {
      const cells = Array.from(r.getElementsByTagNameNS('*', 'Cell')).map((c) =>
        cleanCellText(c.textContent ?? ''),
      );
      if (cells.some((c) => c.length > 0)) rows.push({ cells, cellXs: [] });
    }
  }

  return rows;
}

async function parseDocxMisnamedAsRtf(bytes: Uint8Array): Promise<TableRowRecord[]> {
  const zip = await JSZip.loadAsync(bytes);
  const docXml = zip.files['word/document.xml'];
  if (!docXml) return [];
  const xmlText = await docXml.async('string');
  return parseXmlOrHtmlTables(xmlText);
}

function formatResult(students: ExtractedStudentRow[]): string[][] {
  return [
    ['کد دانشجو', 'نام خانوادگی', 'نام', 'شماره تماس'],
    ...students.map((s) => [s.number, s.lastName, s.firstName, s.phone]),
  ];
}

function pickBestStudents(
  candidateGroups: TableRowRecord[][],
  plainText?: string,
): ExtractedStudentRow[] {
  let best: ExtractedStudentRow[] = [];

  for (const rows of candidateGroups) {
    if (rows.length === 0) continue;
    const extracted = extractStudentsFromRows(rows);
    if (extracted.length > best.length) best = extracted;
  }

  if (best.length === 0) {
    for (const rows of candidateGroups) {
      if (rows.length === 0) continue;
      const heuristic = extractStudentsHeuristically(rows);
      if (heuristic.length > best.length) best = heuristic;
    }
  }

  if (best.length === 0 && plainText) {
    const streamed = extractStudentsFromTokenStream(plainText);
    if (streamed.length > best.length) best = streamed;
  }

  return best;
}

export async function isRtfFile(file: File): Promise<boolean> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.rtf')) return true;
  if (file.type.toLowerCase().includes('rtf')) return true;
  try {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const text = String.fromCharCode(...head).trimStart();
    return text.startsWith('{\\rtf');
  } catch {
    return false;
  }
}

export async function readStudentRowsFromRtf(file: File): Promise<string[][]> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const headText = String.fromCharCode(...bytes.subarray(0, Math.min(256, bytes.length))).trimStart();

  // Case 1: University portal renamed a DOCX (ZIP) as .rtf
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    const docxRows = await parseDocxMisnamedAsRtf(bytes);
    const students = pickBestStudents([docxRows]);
    if (students.length > 0) return formatResult(students);
    throw new Error('فایل انتخاب‌شده قالب Word/DOCX دارد اما جدول دانشجویان در آن پیدا نشد.');
  }

  // Case 2: University portal renamed an HTML/XML table as .rtf
  if (!headText.startsWith('{\\rtf') && (headText.startsWith('<') || /<html|<table|<\?xml/i.test(headText))) {
    let text = '';
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      text = createDecoder('utf-16le').decode(bytes);
    } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      text = createDecoder('utf-16be').decode(bytes);
    } else {
      const utf8 = createDecoder('utf-8').decode(bytes);
      text = ARABIC_CHAR_RE.test(utf8) ? utf8 : createDecoder('windows-1256').decode(bytes);
    }
    const htmlRows = parseXmlOrHtmlTables(text);
    const students = pickBestStudents([htmlRows], text);
    if (students.length > 0) return formatResult(students);
    throw new Error('فایل انتخاب‌شده قالب HTML/XML دارد اما جدول دانشجویان در آن پیدا نشد.');
  }

  // Case 3: Real RTF file
  let parsed = parseRtfDocument(bytes, false);
  if (!parsed.hasArabicText) {
    const retry = parseRtfDocument(bytes, true);
    if (retry.hasArabicText) parsed = retry;
  }

  const posRows = groupPositionedFragmentsIntoRows(parsed.positionedFragments);
  const lineRows: TableRowRecord[] = parsed.plainText
    .split(/\r?\n/)
    .map((line) => ({
      cells: line
        .split(/\t+/)
        .map((c) => cleanCellText(c))
        .filter(Boolean),
      cellXs: [],
    }))
    .filter((r) => r.cells.length > 0);

  const candidates: TableRowRecord[][] = [
    parsed.nestedRows,
    parsed.tableRows,
    // Combine outer + nested rows in case headers are in outer table and students in nested table
    [...parsed.tableRows, ...parsed.nestedRows],
    posRows,
    lineRows,
  ].filter((g) => g.length > 0);

  const bestStudents = pickBestStudents(candidates, parsed.plainText);
  if (bestStudents.length > 0) {
    return formatResult(bestStudents);
  }

  const diag = [
    `سطرهای جدول: ${parsed.tableRows.length}`,
    `جدول تو در تو: ${parsed.nestedRows.length}`,
    `متن فارسی: ${parsed.hasArabicText ? 'بله' : 'خیر'}`,
  ].join('، ');
  throw new Error(
    `جدول دانشجویان در فایل RTF شناسایی نشد (${diag}). اگر فایل خروجی سایت دانشگاه است، لطفاً آن را در Word با فرمت XLSX یا CSV ذخیره کنید و دوباره امتحان کنید.`,
  );
}
