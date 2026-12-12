import JSZip from 'jszip';
import { normalizeDigits, normalizePersianText } from './persian';
import { readStudentRowsFromRtf } from './rtfImport';

export interface ParsedStudent {
  number: string;
  name: string;
  phone: string;
}

type StudentColumn = 'NUMBER' | 'FIRST' | 'LAST' | 'FULL' | 'PHONE';

function headerKey(value: string): string {
  return normalizePersianText(value).replace(/ /g, '').replace(/\u200C/g, '').toLowerCase();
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
] as const;

function classifyHeader(raw: string): StudentColumn | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 35 || trimmed.includes(':')) return null;
  const h = headerKey(trimmed);
  if (!h) return null;
  if (METADATA_HEADER_BLACKLIST.some((word) => h.includes(word))) {
    return null;
  }
  if (['تماس', 'تلفن', 'موبایل', 'همراه', 'phone', 'mobile', 'tel'].some((k) => h.includes(k))) {
    return 'PHONE';
  }
  const nameMatches = h.match(/نام/g);
  const nameCount = nameMatches ? nameMatches.length : 0;
  if (
    h.includes('خانوادگی') ||
    h.includes('lastname') ||
    h.includes('surname') ||
    h.includes('family')
  ) {
    return nameCount >= 2 ? 'FULL' : 'LAST';
  }
  if (h.includes('fullname')) return 'FULL';
  if (h.includes('نام')) return h.includes('دانشجو') ? 'FULL' : 'FIRST';
  if (h.includes('firstname') || h === 'name' || h.includes('first')) return 'FIRST';
  if (['شماره', 'دانشجو', 'کد', 'شناسه', 'student', 'number', 'id'].some((k) => h.includes(k))) {
    return 'NUMBER';
  }
  return null;
}

function mapHeader(header: string[]): Partial<Record<StudentColumn, number>> | null {
  const map: Partial<Record<StudentColumn, number>> = {};
  header.forEach((value, index) => {
    const col = classifyHeader(value);
    if (col !== null && map[col] === undefined) {
      map[col] = index;
    }
  });
  const hasName = map.FIRST !== undefined || map.LAST !== undefined || map.FULL !== undefined;
  return map.NUMBER !== undefined && hasName ? map : null;
}

const PHONE_LIKE = /^\+?\d{9,13}$/;

function extractMappedStudents(
  dataRows: string[][],
  headerLen: number,
  mapped: Partial<Record<StudentColumn, number>>,
  fromEnd: boolean,
): { parsed: ParsedStudent[]; skipped: number } {
  const resolve = (row: string[], colIdx: number | undefined): string => {
    if (colIdx === undefined) return '';
    const idx = fromEnd ? row.length - 1 - (headerLen - 1 - colIdx) : colIdx;
    if (idx < 0 || idx >= row.length) return '';
    return row[idx] ?? '';
  };

  const result: ParsedStudent[] = [];
  let skipped = 0;

  for (const row of dataRows) {
    const rawNumber = resolve(row, mapped.NUMBER);
    const number = normalizeDigits(rawNumber).replace(/\s+/g, '');
    const full = resolve(row, mapped.FULL);
    const first = resolve(row, mapped.FIRST);
    const last = resolve(row, mapped.LAST);
    const name = normalizePersianText(full.trim().length > 0 ? full : `${first} ${last}`);
    let phone = normalizeDigits(resolve(row, mapped.PHONE)).replace(/\s+/g, '');

    // Ignore non-student footer/sub-header rows (e.g. "ملاحظات : ..." or "1 2 3 ... 14")
    if (number.length === 0 && name.length === 0) continue;
    if (name.includes('ملاحظات') || name.includes('خودداری')) continue;
    if (!/\d/.test(number)) continue;

    if (name.length === 0 || /^\d+$/.test(name.replace(/\s+/g, ''))) {
      skipped++;
      continue;
    }
    if (/^9\d{9}$/.test(phone)) {
      phone = `0${phone}`;
    }
    result.push({ number, name, phone });
  }

  return { parsed: result, skipped };
}

export function parseStudentRows(rows: string[][]): { parsed: ParsedStudent[]; skipped: number } {
  if (rows.length === 0) return { parsed: [], skipped: 0 };

  let headerIdx = -1;
  let mappedHeader: Partial<Record<StudentColumn, number>> | null = null;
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
  let firstIdx: number | undefined = 1;
  let lastIdx: number | undefined = 2;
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
    firstIdx = undefined;
    lastIdx = undefined;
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
    const name = normalizePersianText(
      full.trim().length > 0 ? full : `${cell(row, firstIdx)} ${cell(row, lastIdx)}`,
    );
    let phone = normalizeDigits(cell(row, phoneIdx)).replace(/\s+/g, '');
    if (number.length === 0 && name.length === 0) continue;
    if (number.length === 0 || name.length === 0) {
      skipped++;
      continue;
    }
    if (/^9\d{9}$/.test(phone)) {
      phone = `0${phone}`;
    }
    result.push({ number, name, phone });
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
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const isZip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  const headerAscii = new TextDecoder('latin1').decode(bytes.subarray(0, 64)).trimStart();
  const isRtf = headerAscii.startsWith('{\\rtf');
  const lowerName = file.name.toLowerCase();

  if (isRtf || lowerName.endsWith('.rtf')) {
    return readStudentRowsFromRtf(file);
  }
  if (isZip || lowerName.endsWith('.xlsx')) {
    return readStudentRowsFromXlsx(file);
  }
  return readStudentRowsFromXlsx(file);
}
