import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  Packer,
  PageBorderDisplay,
  PageBorderOffsetFrom,
  PageBorderZOrder,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type ITableCellBorders,
} from 'docx';
import type { QuestionBankItem } from '../types';
import { persianDate, toPersianDigits } from './persian';
import {
  DEFAULT_EXAM_INSTRUCTIONS_TITLE,
  DEFAULT_QUESTIONS_HEADING,
  buildExamInstructionsLines,
  type ExamPaperConfig,
} from './printTemplates';

const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const PAGE_MARGIN_TWIPS = 567; // ~10mm
const CONTENT_WIDTH_TWIPS = A4_WIDTH_TWIPS - PAGE_MARGIN_TWIPS * 2; // 10772
const FONT_FAMILY = 'B Nazanin';
const OPTION_LABELS = ['الف', 'ب', 'ج', 'د'];

interface LoadedImageInfo {
  data: Uint8Array;
  type: 'png' | 'jpg' | 'gif' | 'bmp';
  width: number;
  height: number;
}

function detectImageType(src: string, mime?: string): 'png' | 'jpg' | 'gif' | 'bmp' {
  const m = (mime || '').toLowerCase();
  const s = src.toLowerCase();
  if (m.includes('jpeg') || m.includes('jpg') || s.startsWith('data:image/jpeg') || s.endsWith('.jpg') || s.endsWith('.jpeg')) {
    return 'jpg';
  }
  if (m.includes('gif') || s.startsWith('data:image/gif') || s.endsWith('.gif')) {
    return 'gif';
  }
  if (m.includes('bmp') || s.startsWith('data:image/bmp') || s.endsWith('.bmp')) {
    return 'bmp';
  }
  return 'png';
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
  const match = dataUrl.match(/^data:([^;,]+);base64,(.+)$/);
  if (!match) return null;
  try {
    const mime = match[1];
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, mime };
  } catch {
    return null;
  }
}

async function measureImage(bytes: Uint8Array, mime: string): Promise<{ width: number; height: number }> {
  const blobUrl = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: mime }));
  try {
    return await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve({
          width: img.naturalWidth || img.width || 100,
          height: img.naturalHeight || img.height || 100,
        });
      img.onerror = () => resolve({ width: 100, height: 100 });
      img.src = blobUrl;
    });
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

async function convertToPngBytes(bytes: Uint8Array, mime: string): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const blobUrl = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: mime || 'image/png' }));
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = blobUrl;
    });
    if (!img) return null;
    const width = img.naturalWidth || img.width || 100;
    const height = img.naturalHeight || img.height || 100;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) return null;
    return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), width, height };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

async function loadImageForDocx(src?: string): Promise<LoadedImageInfo | null> {
  if (!src) return null;
  try {
    let bytes: Uint8Array;
    let mime: string;

    if (src.startsWith('data:image/')) {
      const decoded = dataUrlToBytes(src);
      if (!decoded) return null;
      bytes = decoded.bytes;
      mime = decoded.mime;
    } else {
      const resp = await fetch(src);
      if (!resp.ok) return null;
      mime = resp.headers.get('content-type') || 'image/png';
      bytes = new Uint8Array(await resp.arrayBuffer());
    }

    const lowerMime = mime.toLowerCase();
    // Convert WebP or unknown formats to PNG so Word accepts them reliably
    if (lowerMime.includes('webp') || (!lowerMime.includes('png') && !lowerMime.includes('jpeg') && !lowerMime.includes('jpg') && !lowerMime.includes('gif') && !lowerMime.includes('bmp'))) {
      const converted = await convertToPngBytes(bytes, mime);
      if (!converted) return null;
      return {
        data: converted.bytes,
        type: 'png',
        width: converted.width,
        height: converted.height,
      };
    }

    const dims = await measureImage(bytes, mime);
    return {
      data: bytes,
      type: detectImageType(src, mime),
      width: dims.width,
      height: dims.height,
    };
  } catch {
    return null;
  }
}

function fitDimensions(
  srcW: number,
  srcH: number,
  maxW: number,
  maxH: number,
): { width: number; height: number } {
  if (srcW <= 0 || srcH <= 0) return { width: maxW, height: maxH };
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    width: Math.max(1, Math.round(srcW * ratio)),
    height: Math.max(1, Math.round(srcH * ratio)),
  };
}

function faRun(
  text: string,
  options?: {
    bold?: boolean;
    size?: number; // half-points (e.g., 26 = 13pt)
    color?: string;
  },
): TextRun {
  const size = options?.size ?? 24;
  return new TextRun({
    text,
    bold: options?.bold ?? false,
    size,
    color: options?.color ?? '000000',
    rightToLeft: true,
    font: {
      ascii: FONT_FAMILY,
      hAnsi: FONT_FAMILY,
      cs: FONT_FAMILY,
      eastAsia: FONT_FAMILY,
    },
  });
}

function formatFaNumber(value: number): string {
  return toPersianDigits(Math.round(value * 100) / 100);
}

const NO_BORDERS: ITableCellBorders = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

function buildHeaderTable(
  titleText: string,
  subtitleText: string | undefined,
  logoRight: LoadedImageInfo | null,
  customHeader: LoadedImageInfo | null,
): Table {
  if (customHeader) {
    const fitted = fitDimensions(customHeader.width, customHeader.height, 680, 140);
    const rows: TableRow[] = [
      new TableRow({
        children: [
          new TableCell({
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            borders: {
              ...NO_BORDERS,
              bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000' },
            },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    data: customHeader.data,
                    type: customHeader.type,
                    transformation: fitted,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ];
    if (titleText) {
      rows.push(
        new TableRow({
          children: [
            new TableCell({
              width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' },
              borders: {
                ...NO_BORDERS,
                bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000' },
              },
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              children: [
                new Paragraph({
                  bidirectional: true,
                  alignment: AlignmentType.CENTER,
                  children: [faRun(titleText, { bold: true, size: 28 })],
                }),
                ...(subtitleText
                  ? [
                      new Paragraph({
                        bidirectional: true,
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 40 },
                        children: [faRun(subtitleText, { size: 22, color: '1F2937' })],
                      }),
                    ]
                  : []),
              ],
            }),
          ],
        }),
      );
    }
    return new Table({
      width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
      columnWidths: [CONTENT_WIDTH_TWIPS],
      layout: TableLayoutType.FIXED,
      visuallyRightToLeft: true,
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      rows,
    });
  }

  const sideColW = 1480;
  const centerColW = CONTENT_WIDTH_TWIPS - sideColW * 2;
  const rightFitted = logoRight ? fitDimensions(logoRight.width, logoRight.height, 72, 72) : null;

  const headerBottomBorder = {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.DOUBLE, size: 10, color: '000000' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };

  return new Table({
    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
    columnWidths: [sideColW, centerColW, sideColW],
    layout: TableLayoutType.FIXED,
    visuallyRightToLeft: true,
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.DOUBLE, size: 10, color: '000000' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    },
    rows: [
      new TableRow({
        children: [
          // Right cell (Persian logo in visuallyRightToLeft table)
          new TableCell({
            width: { size: sideColW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: headerBottomBorder,
            margins: { top: 70, bottom: 70, left: 60, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children:
                  logoRight && rightFitted
                    ? [
                        new ImageRun({
                          data: logoRight.data,
                          type: logoRight.type,
                          transformation: rightFitted,
                        }),
                      ]
                    : [],
              }),
            ],
          }),
          // Center cell (Exam Title)
          new TableCell({
            width: { size: centerColW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: headerBottomBorder,
            margins: { top: 70, bottom: 70, left: 80, right: 80 },
            children: [
              new Paragraph({
                bidirectional: true,
                alignment: AlignmentType.CENTER,
                spacing: { after: subtitleText ? 40 : 0 },
                children: [faRun(titleText, { bold: true, size: 30 })],
              }),
              ...(subtitleText
                ? [
                    new Paragraph({
                      bidirectional: true,
                      alignment: AlignmentType.CENTER,
                      children: [faRun(subtitleText, { size: 22, color: '1F2937' })],
                    }),
                  ]
                : []),
            ],
          }),
          // Left spacer cell (empty — keeps exam title perfectly centered without English logo)
          new TableCell({
            width: { size: sideColW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: headerBottomBorder,
            margins: { top: 70, bottom: 70, left: 100, right: 60 },
            children: [new Paragraph({ children: [] })],
          }),
        ],
      }),
    ],
  });
}

function buildMetaTable(config: ExamPaperConfig): Table {
  const halfW = Math.floor(CONTENT_WIDTH_TWIPS / 2);
  const rightW = halfW;
  const leftW = CONTENT_WIDTH_TWIPS - halfW;

  const makeCell = (
    label: string,
    value: string,
    width: number,
    options?: { tall?: boolean; thickBottom?: boolean },
  ): TableCell =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      verticalAlign: options?.tall ? VerticalAlign.TOP : VerticalAlign.CENTER,
      shading: { type: ShadingType.CLEAR, fill: 'FFFFFF', color: 'auto' },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 8, color: '1F2937' },
        bottom: {
          style: BorderStyle.SINGLE,
          size: options?.thickBottom ? 14 : 8,
          color: '000000',
        },
        left: { style: BorderStyle.SINGLE, size: 8, color: '1F2937' },
        right: { style: BorderStyle.SINGLE, size: 8, color: '1F2937' },
      },
      margins: {
        top: options?.tall ? 90 : 65,
        bottom: options?.tall ? 90 : 65,
        left: 130,
        right: 130,
      },
      children: [
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          children: [
            faRun(label, { size: 23 }),
            ...(value ? [faRun(` ${value}`, { bold: true, size: 24 })] : []),
          ],
        }),
      ],
    });

  return new Table({
    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
    columnWidths: [rightW, leftW],
    layout: TableLayoutType.FIXED,
    visuallyRightToLeft: true,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
      bottom: { style: BorderStyle.SINGLE, size: 14, color: '000000' },
      left: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
      right: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 8, color: '1F2937' },
      insideVertical: { style: BorderStyle.SINGLE, size: 8, color: '1F2937' },
    },
    rows: [
      new TableRow({
        children: [
          makeCell('نام درس:', config.courseName || '', rightW),
          makeCell('تاریخ امتحان:', config.examDate || '', leftW),
        ],
      }),
      new TableRow({
        children: [
          makeCell('رشته تحصیلی:', config.major || '', rightW),
          makeCell('نام استاد:', config.professorName || '', leftW),
        ],
      }),
      new TableRow({
        children: [
          makeCell('مدت زمان آزمون:', config.duration || '', rightW),
          makeCell('وسایل مجاز برای آزمون:', config.allowedItems || '-------', leftW),
        ],
      }),
      new TableRow({
        height: { value: 780, rule: HeightRule.ATLEAST },
        children: [
          makeCell('نام و نام خانوادگی دانشجو:', '', rightW, { tall: true, thickBottom: true }),
          makeCell('شماره دانشجویی:', '', leftW, { tall: true, thickBottom: true }),
        ],
      }),
    ],
  });
}

function buildQuestionParagraphs(
  config: ExamPaperConfig,
  questions: QuestionBankItem[],
): Paragraph[] {
  const paragraphs: Paragraph[] = [];

  if (questions.length === 0) {
    paragraphs.push(
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.CENTER,
        spacing: { before: 240 },
        children: [faRun('سوالی انتخاب نشده است.', { size: 26, color: '64748B' })],
      }),
    );
    return paragraphs;
  }

  const dense = questions.length >= 9;
  const veryDense = questions.length >= 13;
  const qSize = veryDense ? 22 : dense ? 24 : 26;
  const qLine = veryDense ? 280 : dense ? 310 : 340;
  const qBefore = veryDense ? 60 : dense ? 80 : 105;
  const qAfter = veryDense ? 50 : dense ? 70 : 95;

  questions.forEach((q, idx) => {
    const qNum = toPersianDigits(idx + 1);
    const hasInlinePts =
      config.showPoints && typeof q.points === 'number' && Number.isFinite(q.points) && q.points > 0;
    const promptLines = q.prompt.split('\n');

    promptLines.forEach((line, lineIdx) => {
      paragraphs.push(
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          indent: { right: dense ? 260 : 380 },
          spacing: {
            before: lineIdx === 0 ? qBefore : 0,
            after: lineIdx === promptLines.length - 1 ? qAfter : 30,
            line: qLine,
          },
          children: [
            ...(lineIdx === 0 ? [faRun(`${qNum}. `, { bold: true, size: qSize })] : []),
            faRun(line, { bold: true, size: qSize }),
            ...(lineIdx === promptLines.length - 1 && hasInlinePts
              ? [faRun(`  (${formatFaNumber(q.points!)} نمره)`, { bold: true, size: Math.max(20, qSize - 3), color: '1F2937' })]
              : []),
          ],
        }),
      );
    });

    if (q.kind === 'mcq' && q.options && q.options.some((o) => o.trim())) {
      const validOpts = q.options
        .map((opt, oi) => ({ label: OPTION_LABELS[oi] ?? toPersianDigits(oi + 1), text: opt.trim() }))
        .filter((item) => item.text.length > 0);
      validOpts.forEach((opt) => {
        paragraphs.push(
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.RIGHT,
            indent: { right: dense ? 560 : 700 },
            spacing: { after: 40, line: Math.max(260, qLine - 30) },
            children: [
              faRun(`${opt.label}) `, { bold: true, size: Math.max(20, qSize - 2) }),
              faRun(opt.text, { size: Math.max(20, qSize - 2) }),
            ],
          }),
        );
      });
    }

    if (q.kind === 'truefalse') {
      paragraphs.push(
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          indent: { right: dense ? 560 : 700 },
          spacing: { after: 60, line: Math.max(260, qLine - 30) },
          children: [faRun('☐ صحیح        ☐ غلط', { size: Math.max(20, qSize - 2) })],
        }),
      );
    }

    if (config.showAnswerLines && (q.kind === 'descriptive' || q.kind === 'short')) {
      const lineCount = q.kind === 'descriptive' ? 2 : 1;
      for (let i = 0; i < lineCount; i += 1) {
        paragraphs.push(
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.RIGHT,
            indent: { right: 560, left: 320 },
            spacing: { before: 110, after: 30 },
            border: {
              bottom: { style: BorderStyle.DASHED, size: 4, color: '9CA3AF', space: 2 },
            },
            children: [faRun(' ', { size: 18 })],
          }),
        );
      }
    }
  });

  return paragraphs;
}

export async function exportExamPaperDocx(
  config: ExamPaperConfig,
  questions: QuestionBankItem[],
): Promise<{ filename: string; bytes: Uint8Array }> {
  const hasCustomHeader = Boolean(config.customHeaderImageUrl?.startsWith('data:image/'));
  const [logoRight, customHeader] = await Promise.all([
    hasCustomHeader ? Promise.resolve(null) : loadImageForDocx(config.universityLogoSrc || '/university-logo.png'),
    hasCustomHeader ? loadImageForDocx(config.customHeaderImageUrl) : Promise.resolve(null),
  ]);

  const titleText = config.examTitle?.trim() || 'امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵';
  const instructionsTitle =
    config.instructionsTitle !== undefined
      ? config.instructionsTitle.trim()
      : DEFAULT_EXAM_INSTRUCTIONS_TITLE;
  const instructionLines = buildExamInstructionsLines(config, questions);
  const questionsHeading = config.questionsHeading?.trim() || DEFAULT_QUESTIONS_HEADING;
  const dense = questions.length >= 9;

  const pageBorders = {
    pageBorders: {
      display: PageBorderDisplay.ALL_PAGES,
      offsetFrom: PageBorderOffsetFrom.PAGE,
      zOrder: PageBorderZOrder.FRONT,
    },
    pageBorderTop: { style: BorderStyle.DOUBLE, size: 18, space: 14, color: '1F2937' },
    pageBorderBottom: { style: BorderStyle.DOUBLE, size: 18, space: 14, color: '1F2937' },
    pageBorderLeft: { style: BorderStyle.DOUBLE, size: 18, space: 14, color: '1F2937' },
    pageBorderRight: { style: BorderStyle.DOUBLE, size: 18, space: 14, color: '1F2937' },
  };

  const mainChildren: Array<Paragraph | Table> = [
    buildHeaderTable(titleText, undefined, logoRight, customHeader),
    buildMetaTable(config),
    new Paragraph({ spacing: { before: dense ? 140 : 220, after: 20 }, children: [] }),
  ];

  if (instructionsTitle) {
    mainChildren.push(
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        indent: { right: 200, left: 200 },
        spacing: { before: 60, after: 50, line: dense ? 290 : 320 },
        children: [faRun(instructionsTitle, { bold: true, size: dense ? 24 : 26 })],
      }),
    );
  }

  instructionLines.forEach((line) => {
    mainChildren.push(
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        indent: { right: 380, left: 200 },
        spacing: { after: 40, line: dense ? 280 : 310 },
        children: [faRun(line, { size: dense ? 22 : 24 })],
      }),
    );
  });

  mainChildren.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 200 },
      spacing: { before: dense ? 140 : 220, after: dense ? 80 : 120 },
      children: [faRun(questionsHeading, { bold: true, size: dense ? 25 : 27 })],
    }),
  );

  mainChildren.push(...buildQuestionParagraphs(config, questions));

  // Closing wish aligned at the bottom-left end of the sheet
  mainChildren.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.LEFT,
      indent: { left: 240, right: 200 },
      spacing: { before: dense ? 240 : 380, after: 60 },
      children: [faRun('آرزوی موفقیت همه شما دانشجویان.', { bold: true, size: dense ? 23 : 25 })],
    }),
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_WIDTH_TWIPS, height: A4_HEIGHT_TWIPS },
            margin: {
              top: PAGE_MARGIN_TWIPS,
              right: PAGE_MARGIN_TWIPS,
              bottom: PAGE_MARGIN_TWIPS,
              left: PAGE_MARGIN_TWIPS,
            },
            borders: pageBorders,
          },
        },
        children: mainChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const cleanCourse = (config.courseName || 'exam').trim().replace(/[:\\/*?"<>|\s]+/g, '-');
  const filename = `exam-${cleanCourse}-${persianDate(Date.now()).replace(/\//g, '-')}.docx`;
  return { filename, bytes };
}
