import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import {
  isMasterQuotationPdf,
  renderMasterQuotationOverlay
} from './masterQuotationOverlay.js';

/**
 * Standard placeholder keys supported across DOCX, HTML, PDF AcroForm, and PDF/image overlays.
 * Keep this list in sync with the Admin Template Management UI helper guide.
 */
export const STANDARD_TEMPLATE_PLACEHOLDERS = [
  'documentType',
  'documentNumber',
  'quotationNumber',
  'invoiceNumber',
  'quotationReference',
  'documentDate',
  'validUntil',
  'dueDate',
  'status',
  'customerName',
  'customerContactPerson',
  'customerEmail',
  'customerPhone',
  'customerAddress',
  'customerGstNumber',
  'projectName',
  'projectCode',
  'currency',
  'subtotal',
  'discountAmount',
  'taxLabel',
  'taxRate',
  'taxAmount',
  'grandTotal',
  'amountReceived',
  'outstandingAmount',
  'paymentTerms',
  'termsAndConditions',
  'notes',
  'itemsText'
];

function toWinAnsiSafe(value) {
  return String(value ?? '')
    .replace(/→/g, '->')
    .replace(/×/g, 'x')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/₹/g, 'INR ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(amount, currency = 'INR') {
  const num = Number(amount) || 0;
  return `${currency || 'INR'} ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function formatPlainDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Builds the flat and structured placeholder context dictionary from a Quotation or Invoice.
 */
export function buildDocumentDataMap({ docType, record, project = null }) {
  const isInvoice = docType === 'invoice';
  const currency = record.currency || 'INR';
  const customer = record.customerSnapshot || {};
  const items = Array.isArray(record.items) ? record.items : [];

  const formattedItems = items.map((item, idx) => ({
    index: idx + 1,
    description: String(item.description || ''),
    quantity: Number(item.quantity) || 0,
    unitPrice: formatMoney(item.unitPrice, currency),
    unitPriceRaw: Number(item.unitPrice) || 0,
    discount: formatMoney(item.lineDiscount || 0, currency),
    taxRate: `${Number(item.taxRate || 0)}%`,
    taxAmount: formatMoney(item.lineTax || 0, currency),
    lineTotal: formatMoney(item.lineTotal || 0, currency),
    lineTotalRaw: Number(item.lineTotal || 0)
  }));

  const itemsText = formattedItems
    .map(
      (i) =>
        `${i.index}. ${i.description} — Qty ${i.quantity} × ${i.unitPrice} = ${i.lineTotal}`
    )
    .join('\n');

  const docNumber = isInvoice ? record.invoiceNumber : record.quotationNumber;
  const docDate = isInvoice ? record.invoiceDate : record.quotationDate;

  return {
    documentType: isInvoice ? 'INVOICE' : 'QUOTATION',
    documentNumber: docNumber || '',
    quotationNumber: isInvoice ? '' : record.quotationNumber || '',
    invoiceNumber: isInvoice ? record.invoiceNumber || '' : '',
    quotationReference: isInvoice ? record.quotationNumberRef || '' : record.quotationNumber || '',
    documentDate: formatPlainDate(docDate),
    validUntil: isInvoice ? '' : formatPlainDate(record.validUntil),
    dueDate: isInvoice ? formatPlainDate(record.dueDate) : '',
    status: String(record.status || 'draft').replace(/_/g, ' ').toUpperCase(),
    customerName: customer.name || '',
    customerContactPerson: customer.contactPerson || '',
    customerEmail: customer.email || '',
    customerPhone: customer.phone || '',
    customerAddress: customer.address || '',
    customerGstNumber: customer.gstNumber || '',
    projectName: project?.name || record.projectId?.name || '',
    projectCode: project?.code || record.projectId?.code || '',
    currency,
    subtotal: formatMoney(record.subtotal, currency),
    discountAmount: formatMoney(record.discountAmount, currency),
    taxLabel: record.taxEnabled ? record.taxLabel || 'Tax' : 'Tax (Not Applied)',
    taxRate: record.taxEnabled ? `${Number(record.taxRate || 0)}%` : '0%',
    taxAmount: formatMoney(record.taxAmount, currency),
    grandTotal: formatMoney(record.grandTotal, currency),
    amountReceived: isInvoice ? formatMoney(record.amountReceived || 0, currency) : '',
    outstandingAmount: isInvoice ? formatMoney(record.outstandingAmount ?? record.grandTotal, currency) : '',
    paymentTerms: record.paymentTerms || '',
    termsAndConditions: record.termsAndConditions || '',
    notes: record.notes || '',
    itemsText,
    items: formattedItems
  };
}

/**
 * Inspects an uploaded template buffer to auto-detect placeholders or AcroForm fields.
 */
export async function inspectTemplateBuffer({ buffer, format }) {
  const placeholders = new Set();
  let hasAcroForm = false;

  try {
    if (format === 'html') {
      const text = buffer.toString('utf8');
      const regex = /\{\{\s*#?([a-zA-Z0-9_]+)\s*\}\}/g;
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (match[1]) placeholders.add(match[1]);
      }
    } else if (format === 'docx') {
      const zip = new PizZip(buffer);
      const xmlEntries = Object.keys(zip.files).filter((name) =>
        /^word\/(document|header\d+|footer\d+)\.xml$/i.test(name)
      );
      for (const name of xmlEntries) {
        const xml = zip.files[name].asText();
        // Strip XML tags so placeholders split across Word runs are still detected
        const stripped = xml.replace(/<[^>]+>/g, '');
        const regex = /\{\{\s*#?([a-zA-Z0-9_]+)\s*\}\}/g;
        let match;
        while ((match = regex.exec(stripped)) !== null) {
          if (match[1]) placeholders.add(match[1]);
        }
      }
    } else if (format === 'pdf') {
      const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const form = pdfDoc.getForm();
      const fields = form.getFields();
      if (fields.length > 0) {
        hasAcroForm = true;
        for (const field of fields) {
          const name = field.getName();
          if (name) placeholders.add(name);
        }
      }
    }
  } catch {
    // Non-fatal: template can still be stored with manual fieldMappings
  }

  return {
    placeholders: [...placeholders],
    hasAcroForm
  };
}

function renderHtmlTemplate(templateBuffer, dataMap) {
  let html = templateBuffer.toString('utf8');

  // Support repeatable line-item block: {{#items}} ... {{/items}}
  html = html.replace(/\{\{\s*#items\s*\}\}([\s\S]*?)\{\{\s*\/items\s*\}\}/g, (_match, block) => {
    return (dataMap.items || [])
      .map((item) =>
        block.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) =>
          item[key] !== undefined ? escapeHtml(item[key]) : ''
        )
      )
      .join('');
  });

  html = html.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const value = dataMap[key];
    if (value === undefined || value === null || Array.isArray(value)) return '';
    return escapeHtml(value).replace(/\n/g, '<br/>');
  });

  return Buffer.from(html, 'utf8');
}

function renderDocxTemplate(templateBuffer, dataMap) {
  const zip = new PizZip(templateBuffer);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{{', end: '}}' },
    nullGetter() {
      return '';
    }
  });
  doc.render(dataMap);
  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function wrapText(text, maxWidth, font, fontSize) {
  if (!maxWidth || maxWidth <= 0) return String(text || '').split('\n');
  const lines = [];
  for (const rawLine of String(text || '').split('\n')) {
    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current || rawLine === '') lines.push(current);
  }
  return lines;
}

async function applyPdfFieldMappings(pdfDoc, fieldMappings, dataMap) {
  const pages = pdfDoc.getPages();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  for (const mapping of fieldMappings || []) {
    const pageIndex = Math.min(Math.max(0, Number(mapping.page) || 0), pages.length - 1);
    const page = pages[pageIndex];
    const rawValue = dataMap[mapping.key];
    if (rawValue === undefined || rawValue === null || Array.isArray(rawValue)) continue;

    const text = toWinAnsiSafe(rawValue);
    if (!text) continue;

    const fontSize = Number(mapping.fontSize) || 10;
    const chosenFont = mapping.bold ? boldFont : font;
    const lines = wrapText(text, Number(mapping.maxWidth) || 0, chosenFont, fontSize);
    const lineHeight = fontSize * 1.25;
    let cursorY = Number(mapping.y) || 700;

    for (const line of lines) {
      let drawX = Number(mapping.x) || 40;
      if (mapping.align === 'center' && mapping.maxWidth) {
        const w = chosenFont.widthOfTextAtSize(line, fontSize);
        drawX += Math.max(0, (mapping.maxWidth - w) / 2);
      } else if (mapping.align === 'right' && mapping.maxWidth) {
        const w = chosenFont.widthOfTextAtSize(line, fontSize);
        drawX += Math.max(0, mapping.maxWidth - w);
      }
      page.drawText(toWinAnsiSafe(line), {
        x: drawX,
        y: cursorY,
        size: fontSize,
        font: chosenFont,
        color: rgb(0.08, 0.1, 0.14)
      });
      cursorY -= lineHeight;
    }
  }
}

async function renderPdfTemplate(templateBuffer, template, dataMap, rawRecord = null, docType = 'quotation') {
  const pdfDoc = await PDFDocument.load(templateBuffer, { ignoreEncryption: true });
  const form = pdfDoc.getForm();
  const fields = form.getFields();

  if (fields.length > 0) {
    for (const field of fields) {
      const name = field.getName();
      const val = dataMap[name];
      if (val !== undefined && val !== null && !Array.isArray(val)) {
        try {
          if (typeof field.setText === 'function') {
            field.setText(String(val));
          }
        } catch {
          // Ignore non-text form fields
        }
      }
    }
    try {
      form.flatten();
    } catch {
      // Keep editable if flattening isn't supported for specific field types
    }
  } else if (
    docType === 'quotation' &&
    rawRecord &&
    (!Array.isArray(template.fieldMappings) || template.fieldMappings.length === 0) &&
    (await isMasterQuotationPdf(templateBuffer, false))
  ) {
    return renderMasterQuotationOverlay(templateBuffer, rawRecord);
  }

  if (Array.isArray(template.fieldMappings) && template.fieldMappings.length > 0) {
    await applyPdfFieldMappings(pdfDoc, template.fieldMappings, dataMap);
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

async function renderImageTemplate(templateBuffer, template, dataMap) {
  const pdfDoc = await PDFDocument.create();
  const isPng = template.mimeType === 'image/png';
  const embedded = isPng
    ? await pdfDoc.embedPng(templateBuffer)
    : await pdfDoc.embedJpg(templateBuffer);
  const { width, height } = embedded.scale(1);
  // Fit onto A4-proportioned page while preserving exact aspect ratio
  const pageWidth = 595.28;
  const pageHeight = (height / width) * pageWidth;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);
  page.drawImage(embedded, { x: 0, y: 0, width: pageWidth, height: pageHeight });

  if (Array.isArray(template.fieldMappings) && template.fieldMappings.length > 0) {
    await applyPdfFieldMappings(pdfDoc, template.fieldMappings, dataMap);
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

/**
 * Generates a structured PDF when no official company template is active yet.
 * Clearly indicates that an official company template should be uploaded for final branding.
 */
async function renderBuiltinPdf(docType, dataMap) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const margin = 44;
  const primary = rgb(0.06, 0.46, 0.43);
  const dark = rgb(0.06, 0.09, 0.16);
  const muted = rgb(0.39, 0.45, 0.55);
  const border = rgb(0.88, 0.91, 0.94);

  let y = height - 48;

  // Header band
  page.drawRectangle({
    x: 0,
    y: height - 92,
    width,
    height: 92,
    color: primary
  });
  page.drawText('SpendFlow', {
    x: margin,
    y: height - 48,
    size: 20,
    font: bold,
    color: rgb(1, 1, 1)
  });
  page.drawText(
    docType === 'invoice' ? 'OFFICIAL INVOICE (TEMPLATE PLACEHOLDER)' : 'QUOTATION (TEMPLATE PLACEHOLDER)',
    {
      x: margin,
      y: height - 68,
      size: 10,
      font,
      color: rgb(0.85, 0.98, 0.95)
    }
  );
  const numText = `# ${dataMap.documentNumber}`;
  const numWidth = bold.widthOfTextAtSize(numText, 13);
  page.drawText(numText, {
    x: width - margin - numWidth,
    y: height - 52,
    size: 13,
    font: bold,
    color: rgb(1, 1, 1)
  });
  const statusText = `Status: ${dataMap.status}`;
  const statusWidth = font.widthOfTextAtSize(statusText, 9);
  page.drawText(statusText, {
    x: width - margin - statusWidth,
    y: height - 68,
    size: 9,
    font,
    color: rgb(0.85, 0.98, 0.95)
  });

  y = height - 118;

  // Notice banner
  page.drawRectangle({
    x: margin,
    y: y - 20,
    width: width - margin * 2,
    height: 22,
    color: rgb(0.99, 0.95, 0.78),
    borderColor: rgb(0.95, 0.82, 0.45),
    borderWidth: 0.75
  });
  page.drawText(
    'Note: No active company template is uploaded yet. Upload your official template in Admin -> Templates.',
    {
      x: margin + 8,
      y: y - 13,
      size: 8.5,
      font,
      color: rgb(0.57, 0.25, 0.05)
    }
  );
  y -= 42;

  // Customer & Meta columns
  page.drawText('BILL TO / CUSTOMER', { x: margin, y, size: 8.5, font: bold, color: muted });
  page.drawText('DOCUMENT DETAILS', { x: width / 2 + 20, y, size: 8.5, font: bold, color: muted });
  y -= 15;

  const custLines = [
    dataMap.customerName,
    dataMap.customerContactPerson ? `Attn: ${dataMap.customerContactPerson}` : '',
    dataMap.customerEmail,
    dataMap.customerPhone,
    dataMap.customerAddress,
    dataMap.customerGstNumber ? `GSTIN: ${dataMap.customerGstNumber}` : ''
  ].filter(Boolean).map(toWinAnsiSafe);

  const metaLines = [
    `Date: ${dataMap.documentDate || '-'}`,
    docType === 'invoice'
      ? `Due Date: ${dataMap.dueDate || '-'}`
      : `Valid Until: ${dataMap.validUntil || '-'}`,
    dataMap.projectName ? `Project: ${dataMap.projectName}` : '',
    docType === 'invoice' && dataMap.quotationReference
      ? `Ref Quotation: ${dataMap.quotationReference}`
      : '',
    `Currency: ${dataMap.currency}`
  ].filter(Boolean).map(toWinAnsiSafe);

  const blockStart = y;
  custLines.forEach((line) => {
    for (const wrapped of wrapText(line, width / 2 - margin - 10, font, 9.5)) {
      page.drawText(wrapped, { x: margin, y, size: 9.5, font, color: dark });
      y -= 13;
    }
  });

  let metaY = blockStart;
  metaLines.forEach((line) => {
    page.drawText(line, { x: width / 2 + 20, y: metaY, size: 9.5, font, color: dark });
    metaY -= 13;
  });

  y = Math.min(y, metaY) - 18;

  // Items table header
  page.drawRectangle({
    x: margin,
    y: y - 16,
    width: width - margin * 2,
    height: 22,
    color: rgb(0.95, 0.96, 0.98),
    borderColor: border,
    borderWidth: 0.75
  });
  page.drawText('#', { x: margin + 6, y: y - 9, size: 8.5, font: bold, color: muted });
  page.drawText('Description', { x: margin + 28, y: y - 9, size: 8.5, font: bold, color: muted });
  page.drawText('Qty', { x: 315, y: y - 9, size: 8.5, font: bold, color: muted });
  page.drawText('Unit Price', { x: 358, y: y - 9, size: 8.5, font: bold, color: muted });
  page.drawText('Line Total', { x: 468, y: y - 9, size: 8.5, font: bold, color: muted });
  y -= 30;

  let activePage = page;
  for (const item of dataMap.items || []) {
    if (y < 140) {
      activePage = pdfDoc.addPage([595.28, 841.89]);
      y = height - 56;
    }
    const descLines = wrapText(toWinAnsiSafe(item.description), 260, font, 9.5);
    activePage.drawText(String(item.index), { x: margin + 6, y, size: 9.5, font, color: dark });
    descLines.forEach((line, idx) => {
      activePage.drawText(toWinAnsiSafe(line), { x: margin + 28, y: y - idx * 12, size: 9.5, font, color: dark });
    });
    activePage.drawText(String(item.quantity), { x: 315, y, size: 9.5, font, color: dark });
    activePage.drawText(toWinAnsiSafe(item.unitPrice), { x: 358, y, size: 9.5, font, color: dark });
    activePage.drawText(toWinAnsiSafe(item.lineTotal), { x: 468, y, size: 9.5, font: bold, color: dark });

    const rowHeight = Math.max(18, descLines.length * 12 + 8);
    activePage.drawLine({
      start: { x: margin, y: y - rowHeight + 10 },
      end: { x: width - margin, y: y - rowHeight + 10 },
      thickness: 0.5,
      color: border
    });
    y -= rowHeight;
  }

  y -= 12;
  const totalsX = 350;
  const drawTotalRow = (label, value, isBold = false) => {
    const safeLabel = toWinAnsiSafe(label);
    const safeValue = toWinAnsiSafe(value);
    activePage.drawText(safeLabel, { x: totalsX, y, size: isBold ? 10.5 : 9.5, font: isBold ? bold : font, color: isBold ? primary : muted });
    const valW = (isBold ? bold : font).widthOfTextAtSize(safeValue, isBold ? 10.5 : 9.5);
    activePage.drawText(safeValue, { x: width - margin - valW, y, size: isBold ? 10.5 : 9.5, font: isBold ? bold : font, color: isBold ? primary : dark });
    y -= 16;
  };

  drawTotalRow('Subtotal:', dataMap.subtotal);
  if (Number((dataMap.discountAmount || '').replace(/[^0-9.]/g, '')) > 0) {
    drawTotalRow('Discount:', `- ${dataMap.discountAmount}`);
  }
  drawTotalRow(`${dataMap.taxLabel} (${dataMap.taxRate}):`, dataMap.taxAmount);
  drawTotalRow('Grand Total:', dataMap.grandTotal, true);
  if (docType === 'invoice') {
    drawTotalRow('Amount Received:', dataMap.amountReceived);
    drawTotalRow('Outstanding Balance:', dataMap.outstandingAmount, true);
  }

  y -= 14;
  if (dataMap.paymentTerms && y > 80) {
    activePage.drawText('Payment Terms:', { x: margin, y, size: 9, font: bold, color: dark });
    y -= 12;
    for (const line of wrapText(toWinAnsiSafe(dataMap.paymentTerms), width - margin * 2, font, 8.8)) {
      if (y < 40) break;
      activePage.drawText(line, { x: margin, y, size: 8.8, font, color: muted });
      y -= 11;
    }
    y -= 8;
  }

  if (dataMap.termsAndConditions && y > 60) {
    activePage.drawText('Terms & Conditions:', { x: margin, y, size: 9, font: bold, color: dark });
    y -= 12;
    for (const line of wrapText(toWinAnsiSafe(dataMap.termsAndConditions), width - margin * 2, font, 8.5)) {
      if (y < 36) break;
      activePage.drawText(line, { x: margin, y, size: 8.5, font, color: muted });
      y -= 11;
    }
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

/**
 * Populates the active company template (DOCX / PDF / HTML / Image) or generates a structured fallback PDF.
 * Returns { buffer, mimeType, extension, format, usedFallbackTemplate }.
 */
export async function generateDocumentFromTemplate({
  docType,
  record,
  project = null,
  template = null,
  templateBuffer = null
}) {
  const dataMap = buildDocumentDataMap({ docType, record, project });
  const docNumSafe = String(dataMap.documentNumber || docType).replace(/[^a-zA-Z0-9_-]/g, '_');

  if (!template || !templateBuffer) {
    const buffer = await renderBuiltinPdf(docType, dataMap);
    return {
      buffer,
      mimeType: 'application/pdf',
      extension: '.pdf',
      format: 'builtin_pdf',
      filename: `${docNumSafe}.pdf`,
      usedFallbackTemplate: true
    };
  }

  if (template.format === 'docx') {
    const buffer = renderDocxTemplate(templateBuffer, dataMap);
    return {
      buffer,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      extension: '.docx',
      format: 'docx',
      filename: `${docNumSafe}.docx`,
      usedFallbackTemplate: false
    };
  }

  if (template.format === 'html') {
    const buffer = renderHtmlTemplate(templateBuffer, dataMap);
    return {
      buffer,
      mimeType: 'text/html',
      extension: '.html',
      format: 'html',
      filename: `${docNumSafe}.html`,
      usedFallbackTemplate: false
    };
  }

  if (template.format === 'pdf') {
    const buffer = await renderPdfTemplate(templateBuffer, template, dataMap, record, docType);
    return {
      buffer,
      mimeType: 'application/pdf',
      extension: '.pdf',
      format: 'pdf',
      filename: `${docNumSafe}.pdf`,
      usedFallbackTemplate: false
    };
  }

  if (template.format === 'image') {
    const buffer = await renderImageTemplate(templateBuffer, template, dataMap);
    return {
      buffer,
      mimeType: 'application/pdf',
      extension: '.pdf',
      format: 'pdf',
      filename: `${docNumSafe}.pdf`,
      usedFallbackTemplate: false
    };
  }

  throw Object.assign(new Error(`Unsupported template format: ${template.format}`), {
    statusCode: 400
  });
}
