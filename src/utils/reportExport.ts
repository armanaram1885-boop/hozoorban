import JSZip from 'jszip';
import { AttendanceRecord, ClassSession, Student, StudentReport } from '../types';
import {
  ExportActionMode,
  SaveActionResult,
  saveBinaryWithLocationChoice,
  saveBinaryWithMode,
} from './fileSave';
import { persianDate, toPersianDigits } from './persian';

export interface TableColumnDef {
  title: string;
  widthChars: number;
  pdfWeight: number;
  align?: 'center' | 'right';
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetValue(value: string): string {
  if (value.length > 0 && ['=', '+', '-', '@'].includes(value[0])) {
    return `'${value}`;
  }
  return value;
}

function colRef(colIndex: number): string {
  let n = colIndex + 1;
  let ref = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    ref = String.fromCharCode(65 + rem) + ref;
    n = Math.floor((n - 1) / 26);
  }
  return ref;
}

function sanitizeSheetTitle(name: string): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim();
  return (cleaned || 'گزارش').slice(0, 31);
}

function sanitizeFileSlug(name: string): string {
  return name
    .replace(/[\\/?*[\]:()"«»]/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

export async function buildXlsxBytes(options: {
  sheetName: string;
  titleLine: string;
  subtitleLine: string;
  columns: TableColumnDef[];
  rows: string[][];
}): Promise<Uint8Array> {
  const zip = new JSZip();

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews>
    <workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="15000"/>
  </bookViews>
  <sheets>
    <sheet name="${xmlEscape(sanitizeSheetTitle(options.sheetName))}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  // Styles: 0=default, 1=title bold, 2=header shaded bold, 3=body right-wrap, 4=body center-wrap, 5=alt body right-wrap, 6=alt body center-wrap
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><name val="Tahoma"/></font>
    <font><b/><sz val="13"/><color rgb="FF0F6A52"/><name val="Tahoma"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Tahoma"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF4F9F7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCF5EC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD0D7E2"/></left>
      <right style="thin"><color rgb="FFD0D7E2"/></right>
      <top style="thin"><color rgb="FFD0D7E2"/></top>
      <bottom style="thin"><color rgb="FFD0D7E2"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

  const colsXml = options.columns
    .map(
      (c, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${c.widthChars}" customWidth="1"/>`,
    )
    .join('');

  const lastCol = colRef(Math.max(0, options.columns.length - 1));
  const rowXmlParts: string[] = [];

  // Row 1: Title (fill merged span cells so borders render cleanly across merged range)
  const titleSpanCells = options.columns
    .map((_, idx) =>
      idx === 0
        ? `<c r="A1" t="inlineStr" s="1"><is><t>${xmlEscape(sanitizeSheetValue(options.titleLine))}</t></is></c>`
        : `<c r="${colRef(idx)}1" s="1"/>`,
    )
    .join('');
  rowXmlParts.push(`<row r="1" ht="28" customHeight="1">${titleSpanCells}</row>`);

  // Row 2: Subtitle
  const subtitleSpanCells = options.columns
    .map((_, idx) =>
      idx === 0
        ? `<c r="A2" t="inlineStr" s="3"><is><t>${xmlEscape(sanitizeSheetValue(options.subtitleLine))}</t></is></c>`
        : `<c r="${colRef(idx)}2" s="3"/>`,
    )
    .join('');
  rowXmlParts.push(`<row r="2" ht="22" customHeight="1">${subtitleSpanCells}</row>`);

  // Row 3: Blank spacer
  rowXmlParts.push(`<row r="3" ht="10" customHeight="1"/>`);

  // Row 4: Table header
  const headerCells = options.columns
    .map(
      (col, idx) =>
        `<c r="${colRef(idx)}4" t="inlineStr" s="2"><is><t>${xmlEscape(col.title)}</t></is></c>`,
    )
    .join('');
  rowXmlParts.push(`<row r="4" ht="28" customHeight="1">${headerCells}</row>`);

  // Data rows starting at row 5
  options.rows.forEach((row, rIdx) => {
    const excelRowNum = rIdx + 5;
    const isAlt = rIdx % 2 === 1;
    const cellsXml = options.columns
      .map((col, cIdx) => {
        const val = sanitizeSheetValue(row[cIdx] ?? '');
        const isCenter = col.align === 'center';
        const styleId = isAlt ? (isCenter ? 6 : 5) : isCenter ? 4 : 3;
        return `<c r="${colRef(cIdx)}${excelRowNum}" t="inlineStr" s="${styleId}"><is><t>${xmlEscape(val)}</t></is></c>`;
      })
      .join('');
    rowXmlParts.push(`<row r="${excelRowNum}">${cellsXml}</row>`);
  });

  const lastRowNum = Math.max(4, options.rows.length + 4);
  const mergeCellsXml =
    options.columns.length > 1
      ? `<mergeCells count="2"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/></mergeCells>`
      : '';

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastCol}${lastRowNum}"/>
  <sheetViews>
    <sheetView tabSelected="1" rightToLeft="1" workbookViewId="0">
      <selection activeCell="A1" sqref="A1"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowXmlParts.join('')}</sheetData>
  ${mergeCellsXml}
</worksheet>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', relsXml);
  zip.file('xl/_rels/workbook.xml.rels', workbookRelsXml);
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/styles.xml', stylesXml);
  zip.file('xl/worksheets/sheet1.xml', sheetXml);

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

function wrapRtlLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const clean = text.trim();
  if (!clean) return ['—'];
  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          // Break unusually long token by characters
          let slice = '';
          for (const ch of word) {
            if (ctx.measureText(slice + ch).width > maxWidth && slice) {
              lines.push(slice);
              slice = ch;
            } else {
              slice += ch;
            }
          }
          current = slice;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : ['—'];
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = dataUrl.slice(commaIdx + 1);
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function buildPdfFromJpegPages(pages: Array<{ jpeg: Uint8Array; width: number; height: number }>): Uint8Array {
  // A4 in points: 595.28 x 841.89
  const pagePtW = 595.28;
  const pagePtH = 841.89;
  const encoder = new TextEncoder();

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0
  let bytePos = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    bytePos += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(encoder.encode(s));

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object numbering:
  // 1 = Catalog, 2 = Pages
  // For page i (0..n-1):
  //   pageObjId = 3 + i * 3
  //   contentObjId = 4 + i * 3
  //   imageObjId = 5 + i * 3
  const pageObjIds = pages.map((_, idx) => 3 + idx * 3);

  // Obj 1: Catalog
  offsets.push(bytePos);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(bytePos);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );

  pages.forEach((p, idx) => {
    const pageId = 3 + idx * 3;
    const contentId = 4 + idx * 3;
    const imageId = 5 + idx * 3;
    const contentStream = `q\n${pagePtW.toFixed(2)} 0 0 ${pagePtH.toFixed(2)} 0 0 cm\n/Im${idx} Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    // Page object
    offsets.push(bytePos);
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pagePtW.toFixed(2)} ${pagePtH.toFixed(2)}] /Resources << /XObject << /Im${idx} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );

    // Content stream object
    offsets.push(bytePos);
    pushStr(`${contentId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('\nendstream\nendobj\n');

    // Image XObject
    offsets.push(bytePos);
    pushStr(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
    );
    pushBytes(p.jpeg);
    pushStr('\nendstream\nendobj\n');
  });

  const xrefOffset = bytePos;
  const totalObjs = offsets.length;
  let xref = `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
  for (let i = 1; i < totalObjs; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  pushStr(xref);

  const result = new Uint8Array(bytePos);
  let cursor = 0;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  return result;
}

async function buildRtlTablePdfBytes(options: {
  title: string;
  subtitle: string;
  summaryLine: string;
  columns: TableColumnDef[];
  rows: string[][];
}): Promise<Uint8Array> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with available font
    }
  }

  const pageW = 1240;
  const pageH = 1754;
  const marginX = 56;
  const marginTop = 58;
  const footerH = 54;
  const tableW = pageW - marginX * 2;
  const totalWeight = options.columns.reduce((s, c) => s + c.pdfWeight, 0);
  const colWidths = options.columns.map((c) => (c.pdfWeight / totalWeight) * tableW);

  // Measure column right edges in RTL (column 0 on far right)
  const colRightEdges: number[] = [];
  let cursorRight = pageW - marginX;
  for (const w of colWidths) {
    colRightEdges.push(cursorRight);
    cursorRight -= w;
  }

  const fontStack = '"Vazirmatn", Tahoma, Arial, sans-serif';
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = pageW;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('ساخت بوم PDF ناموفق بود.');
  mCtx.font = `400 20px ${fontStack}`;
  mCtx.direction = 'rtl';

  const cellPadX = 12;
  const cellPadY = 12;
  const lineHeight = 28;
  const headerRowH = 54;

  // Prepare wrapped rows with heights
  const preparedRows = options.rows.map((row) => {
    const wrappedCells = options.columns.map((_, cIdx) => {
      const maxTextW = Math.max(24, colWidths[cIdx] - cellPadX * 2);
      return wrapRtlLines(mCtx, row[cIdx] ?? '', maxTextW);
    });
    const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
    const rowH = Math.max(46, maxLines * lineHeight + cellPadY * 2);
    return { wrappedCells, rowH };
  });

  // Paginate rows
  const firstPageHeaderH = 166;
  const nextPageHeaderH = 74;
  const pageSlices: Array<Array<{ rowIdx: number; wrappedCells: string[][]; rowH: number }>> = [];
  let currentSlice: Array<{ rowIdx: number; wrappedCells: string[][]; rowH: number }> = [];
  let availableH = pageH - marginTop - firstPageHeaderH - headerRowH - footerH;

  preparedRows.forEach((item, idx) => {
    if (currentSlice.length > 0 && item.rowH > availableH) {
      pageSlices.push(currentSlice);
      currentSlice = [];
      availableH = pageH - marginTop - nextPageHeaderH - headerRowH - footerH;
    }
    currentSlice.push({ rowIdx: idx, ...item });
    availableH -= item.rowH;
  });
  if (currentSlice.length > 0 || pageSlices.length === 0) {
    pageSlices.push(currentSlice);
  }

  const totalPages = pageSlices.length;
  const jpegPages: Array<{ jpeg: Uint8Array; width: number; height: number }> = [];

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ساخت صفحه PDF ناموفق بود.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageW, pageH);
    ctx.direction = 'rtl';

    let y = marginTop;

    if (pIdx === 0) {
      // Header banner card
      ctx.fillStyle = '#ECFDF5';
      ctx.fillRect(marginX, y, tableW, 144);
      ctx.strokeStyle = '#99F6E4';
      ctx.lineWidth = 2;
      ctx.strokeRect(marginX, y, tableW, 144);

      ctx.fillStyle = '#064E43';
      ctx.textAlign = 'right';
      let titleSize = 29;
      ctx.font = `700 ${titleSize}px ${fontStack}`;
      while (titleSize > 19 && ctx.measureText(options.title).width > tableW - 44) {
        titleSize -= 2;
        ctx.font = `700 ${titleSize}px ${fontStack}`;
      }
      ctx.fillText(options.title, pageW - marginX - 22, y + 48);

      ctx.fillStyle = '#334155';
      ctx.font = `500 20px ${fontStack}`;
      ctx.fillText(options.subtitle, pageW - marginX - 22, y + 88);

      ctx.fillStyle = '#0F766E';
      ctx.font = `600 19px ${fontStack}`;
      ctx.fillText(options.summaryLine, pageW - marginX - 22, y + 124);

      y += firstPageHeaderH;
    } else {
      ctx.fillStyle = '#064E43';
      ctx.textAlign = 'right';
      let contTitleSize = 22;
      ctx.font = `700 ${contTitleSize}px ${fontStack}`;
      while (contTitleSize > 16 && ctx.measureText(options.title).width > tableW) {
        contTitleSize -= 1;
        ctx.font = `700 ${contTitleSize}px ${fontStack}`;
      }
      ctx.fillText(options.title, pageW - marginX, y + 32);
      y += nextPageHeaderH;
    }

    // Draw table header row
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(marginX, y, tableW, headerRowH);
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(marginX, y, tableW, headerRowH);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 19px ${fontStack}`;
    options.columns.forEach((col, cIdx) => {
      const rightX = colRightEdges[cIdx];
      const w = colWidths[cIdx];
      if (cIdx > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.moveTo(rightX, y);
        ctx.lineTo(rightX, y + headerRowH);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.fillText(col.title, rightX - w / 2, y + 34);
    });
    y += headerRowH;

    // Draw data rows
    const slice = pageSlices[pIdx];
    for (const item of slice) {
      const isAlt = item.rowIdx % 2 === 1;
      ctx.fillStyle = isAlt ? '#F4F6FA' : '#FFFFFF';
      ctx.fillRect(marginX, y, tableW, item.rowH);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.strokeRect(marginX, y, tableW, item.rowH);

      options.columns.forEach((col, cIdx) => {
        const rightX = colRightEdges[cIdx];
        const w = colWidths[cIdx];
        if (cIdx > 0) {
          ctx.strokeStyle = '#CBD5E1';
          ctx.beginPath();
          ctx.moveTo(rightX, y);
          ctx.lineTo(rightX, y + item.rowH);
          ctx.stroke();
        }

        const lines = item.wrappedCells[cIdx];
        ctx.fillStyle = '#1D2228';
        ctx.font = `400 19px ${fontStack}`;

        const totalTextH = lines.length * lineHeight;
        let textY = y + Math.max(cellPadY + 20, (item.rowH - totalTextH) / 2 + 21);

        if (col.align === 'center') {
          ctx.textAlign = 'center';
          for (const line of lines) {
            ctx.fillText(line, rightX - w / 2, textY);
            textY += lineHeight;
          }
        } else {
          ctx.textAlign = 'right';
          for (const line of lines) {
            ctx.fillText(line, rightX - cellPadX, textY);
            textY += lineHeight;
          }
        }
      });

      y += item.rowH;
    }

    // Footer
    ctx.fillStyle = '#64748B';
    ctx.font = `400 17px ${fontStack}`;
    ctx.textAlign = 'right';
    ctx.fillText('تهیه شده توسط سامانه حضوربان', pageW - marginX, pageH - 22);
    ctx.textAlign = 'left';
    ctx.fillText(
      `صفحه ${toPersianDigits(pIdx + 1)} از ${toPersianDigits(totalPages)}`,
      marginX,
      pageH - 22,
    );

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    jpegPages.push({
      jpeg: dataUrlToBytes(jpegDataUrl),
      width: pageW,
      height: pageH,
    });
  }

  return buildPdfFromJpegPages(jpegPages);
}

function buildStudentTermNotesMap(
  sessions: ClassSession[],
  courseAttendance: AttendanceRecord[],
): Map<number, string> {
  const sessionById = new Map<number, ClassSession>();
  sessions.forEach((s) => sessionById.set(s.id, s));

  const perStudent = new Map<number, Array<{ dateMillis: number; label: string }>>();
  for (const rec of courseAttendance) {
    const trimmedNote = rec.note.trim();
    if (!trimmedNote) continue;
    const ses = sessionById.get(rec.sessionId);
    if (!ses) continue;
    const statusText =
      rec.status === 'PRESENT'
        ? 'حاضر'
        : rec.status === 'LATE'
          ? 'تأخیر'
          : rec.absenceType === 'EXCUSED'
            ? 'غایب موجه'
            : 'غایب غیرموجه';
    const entry = `جلسه ${toPersianDigits(ses.sessionNumber)} (${toPersianDigits(
      persianDate(ses.dateMillis),
    )} - ${statusText}): ${trimmedNote}`;
    const list = perStudent.get(rec.studentId) ?? [];
    list.push({ dateMillis: ses.dateMillis, label: entry });
    perStudent.set(rec.studentId, list);
  }

  const out = new Map<number, string>();
  for (const [studentId, items] of perStudent.entries()) {
    items.sort((a, b) => a.dateMillis - b.dateMillis);
    out.set(studentId, items.map((i) => i.label).join(' | '));
  }
  return out;
}

const COURSE_SUMMARY_COLUMNS: TableColumnDef[] = [
  { title: 'ردیف', widthChars: 7, pdfWeight: 0.6, align: 'center' },
  { title: 'کد دانشجو', widthChars: 15, pdfWeight: 1.3, align: 'center' },
  { title: 'نام خانوادگی و نام', widthChars: 24, pdfWeight: 2.1, align: 'right' },
  { title: 'حاضر', widthChars: 8, pdfWeight: 0.7, align: 'center' },
  { title: 'غایب', widthChars: 8, pdfWeight: 0.7, align: 'center' },
  { title: 'موجه/غیرموجه', widthChars: 13, pdfWeight: 1.05, align: 'center' },
  { title: 'تأخیر', widthChars: 8, pdfWeight: 0.7, align: 'center' },
  { title: 'امتیاز', widthChars: 8, pdfWeight: 0.75, align: 'center' },
  { title: 'نرخ حضور', widthChars: 10, pdfWeight: 0.85, align: 'center' },
  { title: 'وضعیت امتحان', widthChars: 14, pdfWeight: 1.1, align: 'center' },
  { title: 'توضیحات ثبت‌شده در کلاس', widthChars: 34, pdfWeight: 2.5, align: 'right' },
];

function buildCourseSummaryRows(
  reports: StudentReport[],
  sessions: ClassSession[],
  courseAttendance: AttendanceRecord[],
  maxAbsences = 3,
): string[][] {
  const activeSessions = sessions.filter((s) => s.sessionType !== 'CANCELLED');
  const notesMap = buildStudentTermNotesMap(activeSessions, courseAttendance);
  return reports.map((r, idx) => {
    const total = r.presentCount + r.absentCount + r.lateCount;
    const percent = total === 0 ? 100 : Math.round(((r.presentCount + r.lateCount) * 100) / total);
    const excUnexc =
      r.absentCount === 0
        ? '—'
        : `${toPersianDigits(r.excusedCount)} / ${toPersianDigits(r.unexcusedCount)}`;
    const scoreText =
      r.totalScore === 0
        ? '—'
        : r.totalScore > 0
          ? `+${toPersianDigits(r.totalScore)}`
          : toPersianDigits(r.totalScore);
    const examStatus =
      maxAbsences <= 0
        ? '—'
        : r.unexcusedCount > maxAbsences
          ? 'محروم از امتحان'
          : r.unexcusedCount === maxAbsences
            ? 'مرز محرومیت'
            : 'مجاز';
    return [
      toPersianDigits(idx + 1),
      toPersianDigits(r.studentNumber),
      r.fullName,
      toPersianDigits(r.presentCount),
      toPersianDigits(r.absentCount),
      excUnexc,
      toPersianDigits(r.lateCount),
      scoreText,
      `${toPersianDigits(percent)}٪`,
      examStatus,
      notesMap.get(r.studentId) ?? '—',
    ];
  });
}

export async function exportCourseSummaryXlsx(
  courseLabel: string,
  reports: StudentReport[],
  sessions: ClassSession[],
  courseAttendance: AttendanceRecord[],
  maxAbsences = 3,
  mode: ExportActionMode = 'picker',
): Promise<SaveActionResult> {
  const rows = buildCourseSummaryRows(reports, sessions, courseAttendance, maxAbsences);
  const dateStr = toPersianDigits(persianDate(Date.now()));
  const slug = sanitizeFileSlug(courseLabel) || 'کلاس';
  const activeCount = sessions.filter((s) => s.sessionType !== 'CANCELLED').length;
  const bytes = await buildXlsxBytes({
    sheetName: `گزارش ${courseLabel}`,
    titleLine: `گزارش وضعیت ترم دانشجویان — کلاس ${courseLabel}`,
    subtitleLine: `تعداد دانشجویان: ${toPersianDigits(reports.length)} نفر · تعداد جلسات دایر: ${toPersianDigits(activeCount)} جلسه${maxAbsences > 0 ? ` · سقف غیبت مجاز: ${toPersianDigits(maxAbsences)} جلسه` : ''} · تاریخ خروجی: ${dateStr}`,
    columns: COURSE_SUMMARY_COLUMNS,
    rows,
  });

  return saveBinaryWithMode({
    mode,
    filename: `گزارش-کلی-${slug}-${persianDate(Date.now()).replace(/\//g, '-')}.xlsx`,
    bytes,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
    description: 'فایل اکسل (XLSX)',
    dialogTitle: 'ذخیره یا اشتراک‌گذاری فایل اکسل گزارش',
    pickerId: 'hozorban-report-export',
    startIn: 'documents',
  });
}

export async function exportCourseSummaryPdf(
  courseLabel: string,
  reports: StudentReport[],
  sessions: ClassSession[],
  courseAttendance: AttendanceRecord[],
  maxAbsences = 3,
  mode: ExportActionMode = 'picker',
): Promise<SaveActionResult> {
  const rows = buildCourseSummaryRows(reports, sessions, courseAttendance, maxAbsences);
  const dateStr = toPersianDigits(persianDate(Date.now()));
  const slug = sanitizeFileSlug(courseLabel) || 'کلاس';
  const activeCount = sessions.filter((s) => s.sessionType !== 'CANCELLED').length;
  const bytes = await buildRtlTablePdfBytes({
    title: `گزارش وضعیت ترم دانشجویان — کلاس ${courseLabel}`,
    subtitle: `تاریخ تهیه گزارش: ${dateStr}${maxAbsences > 0 ? ` · ملاک منع از امتحان: بیش از ${toPersianDigits(maxAbsences)} غیبت غیرموجه` : ''}`,
    summaryLine: `تعداد کل دانشجویان: ${toPersianDigits(reports.length)} نفر   |   تعداد جلسات دایر: ${toPersianDigits(activeCount)} جلسه`,
    columns: COURSE_SUMMARY_COLUMNS,
    rows,
  });

  return saveBinaryWithMode({
    mode,
    filename: `گزارش-کلی-${slug}-${persianDate(Date.now()).replace(/\//g, '-')}.pdf`,
    bytes,
    mimeType: 'application/pdf',
    extension: 'pdf',
    description: 'فایل PDF',
    dialogTitle: 'ذخیره یا اشتراک‌گذاری فایل PDF گزارش',
    pickerId: 'hozorban-report-export',
    startIn: 'documents',
  });
}

const SESSION_REPORT_COLUMNS: TableColumnDef[] = [
  { title: 'ردیف', widthChars: 7, pdfWeight: 0.65, align: 'center' },
  { title: 'کد دانشجو', widthChars: 16, pdfWeight: 1.4, align: 'center' },
  { title: 'نام خانوادگی و نام', widthChars: 26, pdfWeight: 2.3, align: 'right' },
  { title: 'وضعیت', widthChars: 11, pdfWeight: 0.95, align: 'center' },
  { title: 'نوع غیبت', widthChars: 13, pdfWeight: 1.1, align: 'center' },
  { title: 'امتیاز', widthChars: 9, pdfWeight: 0.75, align: 'center' },
  { title: 'توضیحات', widthChars: 34, pdfWeight: 2.6, align: 'right' },
];

function sessionTypeTag(session: ClassSession): string {
  if (session.sessionType === 'CANCELLED') return ' (تعطیل/کنسل)';
  if (session.sessionType === 'MAKEUP') return ' (جبرانی)';
  return '';
}

export async function exportSessionReportXlsx(
  courseLabel: string,
  session: ClassSession,
  rowsData: Array<{
    student: Student;
    statusLabel: string;
    absenceLabel: string;
    note: string;
    score?: number;
  }>,
  mode: ExportActionMode = 'picker',
): Promise<SaveActionResult> {
  const rows = rowsData.map((r, idx) => [
    toPersianDigits(idx + 1),
    toPersianDigits(r.student.studentNumber),
    r.student.fullName,
    r.statusLabel,
    r.absenceLabel,
    r.score ? (r.score > 0 ? `+${toPersianDigits(r.score)}` : toPersianDigits(r.score)) : '—',
    r.note.trim() || '—',
  ]);
  const dateStr = persianDate(session.dateMillis).replace(/\//g, '-');
  const slug = sanitizeFileSlug(courseLabel) || 'کلاس';
  const bytes = await buildXlsxBytes({
    sheetName: `جلسه ${session.sessionNumber}`,
    titleLine: `گزارش جلسه ${toPersianDigits(session.sessionNumber)}${sessionTypeTag(session)} — کلاس ${courseLabel}`,
    subtitleLine: `تاریخ جلسه: ${toPersianDigits(persianDate(session.dateMillis))}${session.note.trim() ? ` · یادداشت: ${session.note.trim()}` : ''}`,
    columns: SESSION_REPORT_COLUMNS,
    rows,
  });

  return saveBinaryWithMode({
    mode,
    filename: `گزارش-جلسه-${session.sessionNumber}-${slug}-${dateStr}.xlsx`,
    bytes,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
    description: 'فایل اکسل (XLSX)',
    dialogTitle: 'ذخیره یا اشتراک‌گذاری گزارش جلسه',
    pickerId: 'hozorban-report-export',
    startIn: 'documents',
  });
}

export async function exportSessionReportPdf(
  courseLabel: string,
  session: ClassSession,
  rowsData: Array<{
    student: Student;
    statusLabel: string;
    absenceLabel: string;
    note: string;
    score?: number;
  }>,
  mode: ExportActionMode = 'picker',
): Promise<SaveActionResult> {
  const rows = rowsData.map((r, idx) => [
    toPersianDigits(idx + 1),
    toPersianDigits(r.student.studentNumber),
    r.student.fullName,
    r.statusLabel,
    r.absenceLabel,
    r.score ? (r.score > 0 ? `+${toPersianDigits(r.score)}` : toPersianDigits(r.score)) : '—',
    r.note.trim() || '—',
  ]);
  const dateStr = persianDate(session.dateMillis).replace(/\//g, '-');
  const slug = sanitizeFileSlug(courseLabel) || 'کلاس';
  const bytes = await buildRtlTablePdfBytes({
    title: `گزارش حضور و غیاب جلسه ${toPersianDigits(session.sessionNumber)}${sessionTypeTag(session)} — کلاس ${courseLabel}`,
    subtitle: `تاریخ جلسه: ${toPersianDigits(persianDate(session.dateMillis))}`,
    summaryLine: `تعداد دانشجویان: ${toPersianDigits(rowsData.length)} نفر${session.note.trim() ? `   |   توضیحات جلسه: ${session.note.trim()}` : ''}`,
    columns: SESSION_REPORT_COLUMNS,
    rows,
  });

  return saveBinaryWithMode({
    mode,
    filename: `گزارش-جلسه-${session.sessionNumber}-${slug}-${dateStr}.pdf`,
    bytes,
    mimeType: 'application/pdf',
    extension: 'pdf',
    description: 'فایل PDF',
    dialogTitle: 'ذخیره یا اشتراک‌گذاری PDF جلسه',
    pickerId: 'hozorban-report-export',
    startIn: 'documents',
  });
}

const TIMELINE_REPORT_COLUMNS: TableColumnDef[] = [
  { title: 'بخش', widthChars: 20, pdfWeight: 1.4, align: 'center' },
  { title: 'دوره / تاریخ', widthChars: 18, pdfWeight: 1.4, align: 'center' },
  { title: 'تعداد', widthChars: 12, pdfWeight: 0.9, align: 'center' },
  { title: 'جزئیات و غایبین', widthChars: 48, pdfWeight: 3.6, align: 'right' },
];

function buildTimelineRows(
  monthlyCounts: Array<{ monthKey: string; count: number }>,
  sessionAbsences: Array<{ session: ClassSession; absentStudents: Student[] }>,
): string[][] {
  return [
    ...monthlyCounts.map((m) => [
      'جلسات ماهانه',
      toPersianDigits(m.monthKey),
      `${toPersianDigits(m.count)} جلسه`,
      'تعداد جلسات برگزارشده در این ماه',
    ]),
    ...sessionAbsences.map((item) => [
      `جلسه ${toPersianDigits(item.session.sessionNumber)}${sessionTypeTag(item.session)}`,
      toPersianDigits(persianDate(item.session.dateMillis)),
      item.session.sessionType === 'CANCELLED'
        ? 'تعطیل'
        : `${toPersianDigits(item.absentStudents.length)} غایب`,
      item.session.sessionType === 'CANCELLED'
        ? item.session.note.trim() || 'کلاس تشکیل نشد'
        : item.absentStudents
            .map((s) => `${s.fullName} (${toPersianDigits(s.studentNumber)})`)
            .join('، ') || 'بدون غایب',
    ]),
  ];
}

export async function exportTimelineReportXlsx(
  courseLabel: string,
  monthlyCounts: Array<{ monthKey: string; count: number }>,
  sessionAbsences: Array<{ session: ClassSession; absentStudents: Student[] }>,
  mode: ExportActionMode = 'picker',
): Promise<SaveActionResult> {
  const rows = buildTimelineRows(monthlyCounts, sessionAbsences);
  const slug = sanitizeFileSlug(courseLabel) || 'کلاس';
  const bytes = await buildXlsxBytes({
    sheetName: 'گزارش زمانی',
    titleLine: `گزارش زمانی و غیبت‌های جلسات — کلاس ${courseLabel}`,
    subtitleLine: `تعداد کل جلسات: ${toPersianDigits(sessionAbsences.length)} جلسه · تاریخ خروجی: ${toPersianDigits(persianDate(Date.now()))}`,
    columns: TIMELINE_REPORT_COLUMNS,
    rows,
  });

  return saveBinaryWithMode({
    mode,
    filename: `گزارش-زمانی-${slug}-${persianDate(Date.now()).replace(/\//g, '-')}.xlsx`,
    bytes,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
    description: 'فایل اکسل (XLSX)',
    dialogTitle: 'ذخیره یا اشتراک‌گذاری گزارش زمانی',
    pickerId: 'hozorban-report-export',
    startIn: 'documents',
  });
}

export async function exportTimelineReportPdf(
  courseLabel: string,
  monthlyCounts: Array<{ monthKey: string; count: number }>,
  sessionAbsences: Array<{ session: ClassSession; absentStudents: Student[] }>,
  mode: ExportActionMode = 'picker',
): Promise<SaveActionResult> {
  const rows = buildTimelineRows(monthlyCounts, sessionAbsences);
  const slug = sanitizeFileSlug(courseLabel) || 'کلاس';
  const bytes = await buildRtlTablePdfBytes({
    title: `گزارش زمانی و غیبت‌های جلسات — کلاس ${courseLabel}`,
    subtitle: `تاریخ تهیه گزارش: ${toPersianDigits(persianDate(Date.now()))}`,
    summaryLine: `مجموع جلسات ثبت‌شده: ${toPersianDigits(sessionAbsences.length)} جلسه`,
    columns: TIMELINE_REPORT_COLUMNS,
    rows,
  });

  return saveBinaryWithMode({
    mode,
    filename: `گزارش-زمانی-${slug}-${persianDate(Date.now()).replace(/\//g, '-')}.pdf`,
    bytes,
    mimeType: 'application/pdf',
    extension: 'pdf',
    description: 'فایل PDF',
    dialogTitle: 'ذخیره یا اشتراک‌گذاری PDF گزارش زمانی',
    pickerId: 'hozorban-report-export',
    startIn: 'documents',
  });
}

export async function buildStudentTemplateXlsxBytes(): Promise<Uint8Array> {
  const zip = new JSZip();

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews>
    <workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="15000"/>
  </bookViews>
  <sheets>
    <sheet name="${xmlEscape(sanitizeSheetTitle('لیست دانشجویان'))}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  // Styles: 0=default, 1=header, 2=text(@) center, 3=text(@) right
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Tahoma"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Tahoma"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1D2B4F"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD0D7E2"/></left>
      <right style="thin"><color rgb="FFD0D7E2"/></right>
      <top style="thin"><color rgb="FFD0D7E2"/></top>
      <bottom style="thin"><color rgb="FFD0D7E2"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

  const headers = ['کد دانشجو', 'نام خانوادگی', 'نام', 'شماره تماس'];
  const headerCells = headers
    .map(
      (title, idx) =>
        `<c r="${colRef(idx)}1" t="inlineStr" s="1"><is><t>${xmlEscape(title)}</t></is></c>`,
    )
    .join('');

  const rowsXml: string[] = [`<row r="1" ht="28" customHeight="1">${headerCells}</row>`];
  for (let r = 2; r <= 60; r++) {
    rowsXml.push(
      `<row r="${r}" ht="22" customHeight="1"><c r="A${r}" s="2"/><c r="B${r}" s="3"/><c r="C${r}" s="3"/><c r="D${r}" s="2"/></row>`,
    );
  }

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:D60"/>
  <sheetViews>
    <sheetView tabSelected="1" rightToLeft="1" workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A2" sqref="A2"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>
    <col min="1" max="1" width="20" style="2" customWidth="1"/>
    <col min="2" max="2" width="24" style="3" customWidth="1"/>
    <col min="3" max="3" width="20" style="3" customWidth="1"/>
    <col min="4" max="4" width="20" style="2" customWidth="1"/>
  </cols>
  <sheetData>${rowsXml.join('')}</sheetData>
</worksheet>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('xl/_rels/workbook.xml.rels', workbookRelsXml);
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/styles.xml', stylesXml);
  zip.file('xl/worksheets/sheet1.xml', sheetXml);

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function exportStudentsTemplateExcel(): Promise<'saved' | 'cancelled'> {
  const bytes = await buildStudentTemplateXlsxBytes();
  return saveBinaryWithLocationChoice({
    filename: 'hozorban-students-template.xlsx',
    bytes,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
    description: 'فایل نمونه اکسل استاندارد دانشجویان (XLSX)',
    dialogTitle: 'فایل نمونه اکسل را کجا ذخیره می‌کنید؟',
    pickerId: 'hozorban-excel-template',
    startIn: 'documents',
  });
}
