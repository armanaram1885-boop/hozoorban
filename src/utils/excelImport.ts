import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { normalizeDigits, normalizePersianText } from './persian';
import { isRtfFile, readStudentRowsFromRtf } from './rtfImport';

export interface ParsedStudent {
  number: string;
  firstName?: string;
  lastName?: string;
  name: string;
  phone: string;
}

type StudentColumn = 'NUMBER' | 'FIRST' | 'LAST' | 'FULL' | 'PHONE';

interface HeaderMapResult {
  cols: Partial<Record<StudentColumn, number>>;
  fullHeaderIsLastFirst: boolean;
}

function headerKey(value: string): string {
  return normalizePersianText(value)
    .replace(/[\s_\-\u200C:：]+/g, '')
    .toLowerCase();
}

const METADATA_HEADER_BLACKLIST = [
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
  'ردیف',
  'تحصیلات',
  'تکمیلی',
  'تاریخ',
  'ساعت',
  'کلاس',
  'نیمسال',
  'وضعیت',
  'ملی',
  'radif',
  'rowid',
  'national',
  'meli',
  'melli',
] as const;

function classifyHeader(raw: string): StudentColumn | null {
  const trimmed = raw.trim().replace(/[:：]+$/, '').trim();
  if (!trimmed || trimmed.length > 45 || trimmed.includes(':') || trimmed.includes('：')) {
    return null;
  }
  const h = headerKey(trimmed);
  if (!h) return null;
  if (METADATA_HEADER_BLACKLIST.some((word) => h.includes(word))) {
    return null;
  }
  if (
    ['تماس', 'تلفن', 'موبایل', 'همراه', 'phone', 'mobile', 'tel', 'cell'].some((k) =>
      h.includes(k),
    )
  ) {
    return 'PHONE';
  }
  const nameMatches = h.match(/نام/g);
  const nameCount = nameMatches ? nameMatches.length : 0;
  if (
    h.includes('خانوادگی') ||
    h.includes('فامیل') ||
    h.includes('شهرت') ||
    h.includes('lastname') ||
    h.includes('surname') ||
    h.includes('family') ||
    h === 'lname' ||
    h === 'famili' ||
    h === 'famil'
  ) {
    const hasFirstWord =
      nameCount >= 2 || h.includes('اسم') || (h.includes('نام') && h.includes('فامیل'));
    return hasFirstWord ? 'FULL' : 'LAST';
  }
  if (
    h.includes('fullname') ||
    h.includes('namefamily') ||
    h.includes('stname') ||
    h.includes('stdname') ||
    h.includes('studentname')
  ) {
    return 'FULL';
  }
  if (h.includes('نام') || h === 'اسم' || h.startsWith('اسمدانشجو')) {
    return h.includes('دانشجو') ? 'FULL' : 'FIRST';
  }
  if (
    h.includes('firstname') ||
    h === 'name' ||
    h === 'fname' ||
    h.includes('first')
  ) {
    return 'FIRST';
  }
  if (
    [
      'شماره',
      'دانشجو',
      'کد',
      'شناسه',
      'student',
      'number',
      'stno',
      'stdno',
      'stcode',
      'stdcode',
      'stuid',
      'stdid',
      'shomare',
    ].some((k) => h.includes(k)) ||
    h === 'id' ||
    h === 'code'
  ) {
    return 'NUMBER';
  }
  return null;
}

function mapHeader(header: string[]): HeaderMapResult | null {
  const cols: Partial<Record<StudentColumn, number>> = {};
  let fullHeaderIsLastFirst = false;

  header.forEach((value, index) => {
    const col = classifyHeader(value);
    if (col !== null && cols[col] === undefined) {
      cols[col] = index;
      if (col === 'FULL') {
        const hk = headerKey(value);
        fullHeaderIsLastFirst =
          hk.startsWith('نامخانوادگی') || hk.startsWith('فامیل') || hk.startsWith('شهرت');
      }
    }
  });

  // If a separate LAST column exists (e.g., "نام خانوادگی") and "نام دانشجو" was tentatively
  // marked FULL while FIRST is absent, treat "نام دانشجو" as FIRST.
  if (cols.LAST !== undefined && cols.FIRST === undefined && cols.FULL !== undefined) {
    const hk = headerKey(header[cols.FULL] ?? '');
    const isCombinedFull =
      hk.includes('خانوادگی') ||
      hk.includes('فامیل') ||
      hk.includes('family') ||
      hk.includes('full');
    if (!isCombinedFull) {
      cols.FIRST = cols.FULL;
      delete cols.FULL;
    }
  }

  const hasName = cols.FIRST !== undefined || cols.LAST !== undefined || cols.FULL !== undefined;
  return cols.NUMBER !== undefined && hasName ? { cols, fullHeaderIsLastFirst } : null;
}

function formatFullColumnToLastFirst(
  rawFull: string,
  headerIsLastFirst: boolean,
): { firstName?: string; lastName?: string; name: string } {
  const cleaned = normalizePersianText(rawFull);
  if (!cleaned) return { name: '' };

  // Handle "رضایی، علی" or "رضایی, علی"
  const commaParts = cleaned
    .split(/[،,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (commaParts.length === 2) {
    const lastName = commaParts[0];
    const firstName = commaParts[1];
    return {
      firstName,
      lastName,
      name: normalizePersianText(`${lastName} ${firstName}`),
    };
  }

  if (!headerIsLastFirst) {
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length === 2) {
      const firstName = words[0];
      const lastName = words[1];
      return {
        firstName,
        lastName,
        name: normalizePersianText(`${lastName} ${firstName}`),
      };
    }
  }

  return { name: cleaned };
}

const PHONE_LIKE = /^\+?\d{9,13}$/;

function extractMappedStudents(
  dataRows: string[][],
  headerLen: number,
  mapped: HeaderMapResult,
  fromEnd: boolean,
): { parsed: ParsedStudent[]; skipped: number } {
  const { cols, fullHeaderIsLastFirst } = mapped;
  const resolve = (row: string[], colIdx: number | undefined): string => {
    if (colIdx === undefined) return '';
    const idx = fromEnd ? row.length - 1 - (headerLen - 1 - colIdx) : colIdx;
    if (idx < 0 || idx >= row.length) return '';
    return row[idx] ?? '';
  };

  const result: ParsedStudent[] = [];
  let skipped = 0;

  for (const row of dataRows) {
    const rawNumber = resolve(row, cols.NUMBER);
    const number = normalizeDigits(rawNumber).replace(/\s+/g, '');
    const full = resolve(row, cols.FULL);
    const first = normalizePersianText(resolve(row, cols.FIRST));
    const last = normalizePersianText(resolve(row, cols.LAST));

    let firstName: string | undefined;
    let lastName: string | undefined;
    let name = '';

    if (last || first) {
      firstName = first || undefined;
      lastName = last || undefined;
      name = normalizePersianText(`${last} ${first}`);
    } else if (full.trim().length > 0) {
      const formatted = formatFullColumnToLastFirst(full, fullHeaderIsLastFirst);
      firstName = formatted.firstName;
      lastName = formatted.lastName;
      name = formatted.name;
    }

    let phone = normalizeDigits(resolve(row, cols.PHONE)).replace(/\s+/g, '');

    // Ignore non-student footer/sub-header/metadata rows (e.g. "ملاحظات : ...", "شماره گروه", or dates/times)
    if (number.length === 0 && name.length === 0) continue;
    if (
      name.includes('ملاحظات') ||
      name.includes('خودداری') ||
      name.includes('نام درس') ||
      name.includes('نام استاد') ||
      name.includes('کد مشخصه') ||
      name.includes('شماره گروه') ||
      name.includes('تاریخ') ||
      name.includes('ساعت') ||
      name.includes('امتحان') ||
      name.includes('تشکیل کلاس') ||
      name.includes('نیمسال') ||
      name.includes('لیست حضور')
    ) {
      continue;
    }
    if (!/\d/.test(number) || number.includes(':') || number.includes('/')) continue;

    if (name.length === 0 || /^\d+$/.test(name.replace(/\s+/g, ''))) {
      skipped++;
      continue;
    }
    if (/^9\d{9}$/.test(phone)) {
      phone = `0${phone}`;
    }
    result.push({ number, firstName, lastName, name, phone });
  }

  return { parsed: result, skipped };
}

export function parseStudentRows(rows: string[][]): { parsed: ParsedStudent[]; skipped: number } {
  if (rows.length === 0) return { parsed: [], skipped: 0 };

  let headerIdx = -1;
  let mappedHeader: HeaderMapResult | null = null;
  const scanLimit = Math.min(rows.length, 40);

  for (let i = 0; i < scanLimit; i++) {
    const candidate = mapHeader(rows[i]);
    if (candidate !== null) {
      headerIdx = i;
      mappedHeader = candidate;
      break;
    }
  }

  if (mappedHeader !== null && headerIdx >= 0) {
    const headerRow = rows[headerIdx];
    const dataRows = rows.slice(headerIdx + 1);
    const forward = extractMappedStudents(dataRows, headerRow.length, mappedHeader, false);
    const backward = extractMappedStudents(dataRows, headerRow.length, mappedHeader, true);
    return backward.parsed.length > forward.parsed.length ? backward : forward;
  }

  const firstRow = rows[0];
  const firstCell = normalizeDigits(firstRow[0] ?? '').trim();
  const hasHeader = !(firstCell.length > 0 && /^\d+$/.test(firstCell));
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const numberIdx = 0;
  let lastIdx: number | undefined = 1;
  let firstIdx: number | undefined = 2;
  let fullIdx: number | undefined = undefined;
  let phoneIdx: number | undefined = 3;

  const third = dataRows
    .map((r) => r[2])
    .filter((v): v is string => v !== undefined)
    .map((v) => normalizeDigits(v).replace(/\s+/g, ''))
    .filter((v) => v.length > 0);
  const fourthUsed = dataRows.some((r) => (r[3] ?? '').trim().length > 0);
  if (
    !fourthUsed &&
    third.length > 0 &&
    third.filter((v) => PHONE_LIKE.test(v)).length * 2 >= third.length
  ) {
    lastIdx = undefined;
    firstIdx = undefined;
    fullIdx = 1;
    phoneIdx = 2;
  }

  const cell = (row: string[], index: number | undefined): string =>
    index === undefined ? '' : (row[index] ?? '');

  const result: ParsedStudent[] = [];
  let skipped = 0;
  for (const row of dataRows) {
    const number = normalizeDigits(cell(row, numberIdx)).replace(/\s+/g, '');
    const full = cell(row, fullIdx);
    const last = normalizePersianText(cell(row, lastIdx));
    const first = normalizePersianText(cell(row, firstIdx));

    let firstName: string | undefined;
    let lastName: string | undefined;
    let name = '';
    if (full.trim().length > 0) {
      const formatted = formatFullColumnToLastFirst(full, false);
      firstName = formatted.firstName;
      lastName = formatted.lastName;
      name = formatted.name;
    } else {
      firstName = first || undefined;
      lastName = last || undefined;
      name = normalizePersianText(`${last} ${first}`);
    }

    let phone = normalizeDigits(cell(row, phoneIdx)).replace(/\s+/g, '');
    if (number.length === 0 && name.length === 0) continue;
    if (number.length === 0 || name.length === 0) {
      skipped++;
      continue;
    }
    if (/^9\d{9}$/.test(phone)) {
      phone = `0${phone}`;
    }
    result.push({ number, firstName, lastName, name, phone });
  }
  return { parsed: result, skipped };
}

function parseXml(xmlText: string): Document {
  return new DOMParser().parseFromString(xmlText, 'application/xml');
}

function directChildren(el: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < el.childNodes.length; i++) {
    const node = el.childNodes[i];
    if (node.nodeType === 1 && (node as Element).localName === localName) {
      out.push(node as Element);
    }
  }
  return out;
}

function descendants(el: Element, localName: string): Element[] {
  return Array.from(el.getElementsByTagNameNS('*', localName));
}

function richText(el: Element): string {
  const directT = directChildren(el, 't')
    .map((t) => t.textContent ?? '')
    .join('');
  const runT = directChildren(el, 'r')
    .map((r) =>
      directChildren(r, 't')
        .map((t) => t.textContent ?? '')
        .join(''),
    )
    .join('');
  return directT + runT;
}

function columnIndex(ref: string): number {
  let index = 0;
  for (let i = 0; i < ref.length; i++) {
    const ch = ref[i];
    if (/[a-zA-Z]/.test(ch)) {
      index = index * 26 + (ch.toUpperCase().charCodeAt(0) - 64);
    } else {
      break;
    }
  }
  return Math.max(0, index - 1);
}

/** Converts numeric strings including scientific notation (e.g. 9.9E+9) to plain non-scientific string. */
function plainNumber(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  if (/^[+-]?\d+(\.\d+)?[eE][+-]?\d+$/.test(v)) {
    const num = Number(v);
    if (!Number.isFinite(num)) return v;
    const match = v.match(/^([+-]?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/);
    if (match) {
      const sign = match[1] === '-' ? '-' : '';
      const intPart = match[2];
      const fracPart = match[3] ?? '';
      const exp = Number.parseInt(match[4], 10);
      const digits = intPart + fracPart;
      const pointPos = intPart.length + exp;
      let plain: string;
      if (pointPos <= 0) {
        plain = `0.${'0'.repeat(-pointPos)}${digits}`;
      } else if (pointPos >= digits.length) {
        plain = `${digits}${'0'.repeat(pointPos - digits.length)}`;
      } else {
        plain = `${digits.slice(0, pointPos)}.${digits.slice(pointPos)}`;
      }
      if (plain.includes('.')) {
        plain = plain.replace(/\.?0+$/, '');
      }
      return sign + plain;
    }
  }
  if (v.includes('.')) {
    return v.replace(/\.0+$/, '').replace(/(\.\d*?[1-9])0+$/, '$1');
  }
  return v;
}

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function firstSheetPath(files: Record<string, string>): string | null {
  const workbook = files['xl/workbook.xml'];
  const rels = files['xl/_rels/workbook.xml.rels'];
  if (workbook && rels) {
    const wbDoc = parseXml(workbook);
    const sheet = descendants(wbDoc.documentElement, 'sheet')[0];
    const rid = sheet?.getAttributeNS(REL_NS, 'id') || sheet?.getAttribute('r:id') || '';
    if (rid) {
      const relsDoc = parseXml(rels);
      const relEl = descendants(relsDoc.documentElement, 'Relationship').find(
        (r) => r.getAttribute('Id') === rid,
      );
      const target = relEl?.getAttribute('Target') ?? '';
      if (target) {
        const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
        if (files[path]) return path;
      }
    }
  }
  const sheetKeys = Object.keys(files)
    .filter((k) => k.startsWith('xl/worksheets/') && k.endsWith('.xml'))
    .sort();
  return sheetKeys[0] ?? null;
}

export async function readStudentRowsFromXlsx(file: File): Promise<string[][]> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const files: Record<string, string> = {};

  const entries = Object.keys(zip.files);
  for (const name of entries) {
    const wanted =
      name === 'xl/workbook.xml' ||
      name === 'xl/_rels/workbook.xml.rels' ||
      name === 'xl/sharedStrings.xml' ||
      (name.startsWith('xl/worksheets/') && name.endsWith('.xml'));
    if (wanted && !zip.files[name].dir) {
      files[name] = await zip.files[name].async('string');
    }
  }

  const sheetPath = firstSheetPath(files);
  if (!sheetPath) {
    throw new Error(
      'فایل انتخاب‌شده XLSX معتبر نیست. اگر فایل قدیمی (XLS) است، با «Save As» آن را به XLSX تبدیل کنید.',
    );
  }

  const sharedStrings = files['xl/sharedStrings.xml']
    ? directChildren(parseXml(files['xl/sharedStrings.xml']).documentElement, 'si').map((si) =>
        richText(si),
      )
    : [];

  const sheetDoc = parseXml(files[sheetPath]);
  const rows: string[][] = [];

  for (const row of descendants(sheetDoc.documentElement, 'row')) {
    const values = new Map<number, string>();
    let maxCol = -1;
    let fallbackCol = 0;

    for (const cell of directChildren(row, 'c')) {
      const ref = cell.getAttribute('r') ?? '';
      const col = ref ? columnIndex(ref) : fallbackCol;
      fallbackCol = col + 1;
      const raw = directChildren(cell, 'v')[0]?.textContent ?? '';
      const type = cell.getAttribute('t');
      let value = '';
      if (type === 's') {
        const idx = Number.parseInt(raw.trim(), 10);
        value = Number.isNaN(idx) ? '' : (sharedStrings[idx] ?? '');
      } else if (type === 'inlineStr') {
        const isEl = directChildren(cell, 'is')[0];
        value = isEl ? richText(isEl) : '';
      } else if (type === 'str' || type === 'b') {
        value = raw;
      } else if (type === 'e') {
        value = '';
      } else {
        value = plainNumber(raw);
      }
      values.set(col, value);
      if (col > maxCol) maxCol = col;
    }

    if (maxCol >= 0) {
      const arr: string[] = [];
      for (let i = 0; i <= maxCol; i++) {
        arr.push(values.get(i) ?? '');
      }
      rows.push(arr);
    }
  }

  return rows;
}

export async function readStudentRowsFromFile(file: File): Promise<string[][]> {
  if (await isRtfFile(file)) {
    return await readStudentRowsFromRtf(file);
  }
  try {
    return await readStudentRowsFromXlsx(file);
  } catch {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      throw new Error('فایل اکسل خالی یا نامعتبر است.');
    }
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheet], {
      header: 1,
      raw: false,
      defval: '',
    });
    return rawRows.map((row) =>
      Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : [],
    );
  }
}
