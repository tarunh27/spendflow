/**
 * Server-side authoritative financial calculation engine for quotations, invoices, and payments.
 * Never trusts client-submitted or AI-generated totals, discounts, taxes, or balances.
 */

export function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n) {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function integerToIndianWords(num) {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (crore) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

export function formatAmountInWords(amount, currency = 'INR') {
  const rounded = roundMoney(amount);
  const whole = Math.floor(rounded);
  const paise = Math.round((rounded - whole) * 100);
  const prefix = currency === 'INR' ? 'Indian Rupee' : currency;
  const subUnit = currency === 'INR' ? 'Paise' : 'Cents';
  let words = `${prefix} ${integerToIndianWords(whole)}`;
  if (paise > 0) {
    words += ` and ${twoDigitsToWords(paise)} ${subUnit}`;
  }
  return `${words} Only`;
}

function normalizeDiscountType(raw) {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : 'none';
  return ['none', 'percent', 'fixed'].includes(value) ? value : 'none';
}

function computeDiscount(baseAmount, discountType, discountValue, label = 'Discount') {
  const type = normalizeDiscountType(discountType);
  const val = Number(discountValue) || 0;
  if (val < 0) {
    throw Object.assign(new Error(`${label} cannot be negative`), { statusCode: 400 });
  }
  if (type === 'none' || val === 0) {
    return { discountType: 'none', discountValue: 0, discountAmount: 0 };
  }
  if (type === 'percent') {
    if (val > 100) {
      throw Object.assign(new Error(`${label} percentage cannot exceed 100%`), { statusCode: 400 });
    }
    return {
      discountType: 'percent',
      discountValue: roundMoney(val),
      discountAmount: roundMoney((baseAmount * val) / 100)
    };
  }
  if (val > baseAmount + 0.0001) {
    throw Object.assign(new Error(`${label} cannot exceed the subtotal (${roundMoney(baseAmount)})`), {
      statusCode: 400
    });
  }
  return {
    discountType: 'fixed',
    discountValue: roundMoney(val),
    discountAmount: roundMoney(Math.min(val, baseAmount))
  };
}

/**
 * Validates and calculates all line items and document-level totals.
 * Tax is strictly opt-in/configurable (never assumes GST or a default tax rate).
 */
export function calculateDocumentFinancials({
  items = [],
  discountType = 'none',
  discountValue = 0,
  taxEnabled = false,
  taxLabel = 'Tax',
  taxRate = 0,
  taxTreatment = 'NONE',
  currency = 'INR'
} = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw Object.assign(new Error('At least one service or product line item is required'), {
      statusCode: 400
    });
  }

  const normalizedTaxEnabled = Boolean(taxEnabled);
  const normalizedTaxRate = normalizedTaxEnabled ? Number(taxRate) || 0 : 0;
  if (normalizedTaxRate < 0 || normalizedTaxRate > 100) {
    throw Object.assign(new Error('Tax rate must be between 0 and 100'), { statusCode: 400 });
  }
  const normalizedTaxLabel =
    typeof taxLabel === 'string' && taxLabel.trim() ? taxLabel.trim().slice(0, 40) : 'Tax';
  const normalizedTreatment = !normalizedTaxEnabled || normalizedTaxRate === 0
    ? 'NONE'
    : ['IGST', 'CGST_SGST', 'NONE'].includes(String(taxTreatment || '').toUpperCase())
      ? String(taxTreatment).toUpperCase()
      : 'IGST';

  const calculatedItems = items.map((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      throw Object.assign(new Error(`Invalid line item at row ${idx + 1}`), { statusCode: 400 });
    }
    const description = typeof raw.description === 'string' ? raw.description.trim() : '';
    const quantity = Number(raw.quantity);
    const unitPrice = Number(raw.unitPrice);

    if (!description) {
      throw Object.assign(new Error(`Line item ${idx + 1} requires a description`), {
        statusCode: 400
      });
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw Object.assign(
        new Error(`Line item ${idx + 1} (${description}) must have a quantity greater than 0`),
        { statusCode: 400 }
      );
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw Object.assign(
        new Error(`Line item ${idx + 1} (${description}) must have a valid non-negative unit price`),
        { statusCode: 400 }
      );
    }

    const lineSubtotal = roundMoney(quantity * unitPrice);
    const lineDiscountInfo = computeDiscount(
      lineSubtotal,
      raw.discountType,
      raw.discountValue,
      `Line item ${idx + 1} discount`
    );
    const lineTaxable = roundMoney(lineSubtotal - lineDiscountInfo.discountAmount);
    const itemTaxRate = normalizedTaxEnabled
      ? raw.taxRate !== undefined && raw.taxRate !== null && raw.taxRate !== ''
        ? Number(raw.taxRate)
        : normalizedTaxRate
      : 0;
    if (!Number.isFinite(itemTaxRate) || itemTaxRate < 0 || itemTaxRate > 100) {
      throw Object.assign(new Error(`Line item ${idx + 1} tax rate must be between 0 and 100`), {
        statusCode: 400
      });
    }

    const lineTax = 0; // Computed after document-level discount allocation below
    return {
      description: description.slice(0, 300),
      quantity: roundMoney(quantity),
      unitPrice: roundMoney(unitPrice),
      discountType: lineDiscountInfo.discountType,
      discountValue: lineDiscountInfo.discountValue,
      lineSubtotal,
      lineDiscount: lineDiscountInfo.discountAmount,
      lineTaxable,
      taxRate: roundMoney(itemTaxRate),
      lineTax,
      lineTotal: lineTaxable,
      ...(raw.uncertain !== undefined ? { uncertain: Boolean(raw.uncertain) } : {}),
      ...(raw.uncertaintyReason !== undefined
        ? {
            uncertaintyReason:
              typeof raw.uncertaintyReason === 'string'
                ? raw.uncertaintyReason.trim().slice(0, 200)
                : ''
          }
        : {})
    };
  });

  const subtotal = roundMoney(calculatedItems.reduce((sum, item) => sum + item.lineTaxable, 0));
  const docDiscountInfo = computeDiscount(subtotal, discountType, discountValue, 'Document discount');
  const taxableBase = roundMoney(subtotal - docDiscountInfo.discountAmount);

  let totalTax = 0;
  if (normalizedTaxEnabled && taxableBase > 0) {
    const discountRatio = subtotal > 0 ? taxableBase / subtotal : 0;
    for (const item of calculatedItems) {
      const effectiveTaxable = roundMoney(item.lineTaxable * discountRatio);
      const itemTax = roundMoney((effectiveTaxable * item.taxRate) / 100);
      item.lineTax = itemTax;
      item.lineTotal = roundMoney(effectiveTaxable + itemTax);
      totalTax += itemTax;
    }
    totalTax = roundMoney(totalTax);
  } else {
    for (const item of calculatedItems) {
      item.lineTax = 0;
      item.lineTotal = item.lineTaxable;
    }
  }

  const grandTotal = roundMoney(taxableBase + totalTax);
  const cgstRate = normalizedTreatment === 'CGST_SGST' ? roundMoney(normalizedTaxRate / 2) : 0;
  const sgstRate = normalizedTreatment === 'CGST_SGST' ? roundMoney(normalizedTaxRate / 2) : 0;
  const cgstAmount = normalizedTreatment === 'CGST_SGST' ? roundMoney(totalTax / 2) : 0;
  const sgstAmount = normalizedTreatment === 'CGST_SGST' ? roundMoney(totalTax - cgstAmount) : 0;
  const igstRate = normalizedTreatment === 'IGST' ? roundMoney(normalizedTaxRate) : 0;
  const igstAmount = normalizedTreatment === 'IGST' ? totalTax : 0;

  return {
    items: calculatedItems,
    subtotal,
    discountType: docDiscountInfo.discountType,
    discountValue: docDiscountInfo.discountValue,
    discountAmount: docDiscountInfo.discountAmount,
    taxEnabled: normalizedTaxEnabled,
    taxLabel: normalizedTaxLabel,
    taxTreatment: normalizedTreatment,
    taxRate: roundMoney(normalizedTaxRate),
    taxAmount: totalTax,
    cgstRate,
    sgstRate,
    cgstAmount,
    sgstAmount,
    igstRate,
    igstAmount,
    grandTotal,
    amountInWords: formatAmountInWords(grandTotal, currency)
  };
}

/**
 * Recomputes invoice payment balance and payment-driven status without marking paid prematurely.
 */
export function computeInvoiceBalanceState({
  grandTotal,
  totalReceived,
  currentStatus,
  dueDate = null,
  now = new Date()
}) {
  const total = roundMoney(grandTotal);
  const received = roundMoney(totalReceived);
  const outstanding = roundMoney(Math.max(0, total - received));

  if (currentStatus === 'cancelled') {
    return {
      amountReceived: received,
      outstandingAmount: outstanding,
      status: 'cancelled'
    };
  }

  let status = currentStatus;
  if (total > 0 && outstanding <= 0.009) {
    status = 'paid';
  } else if (received > 0 && outstanding > 0.009) {
    status = 'partially_paid';
  } else if (['issued', 'partially_paid', 'paid', 'overdue'].includes(currentStatus)) {
    const due = dueDate ? new Date(dueDate) : null;
    if (due && !Number.isNaN(due.getTime()) && due.getTime() < now.getTime()) {
      status = 'overdue';
    } else {
      status = 'issued';
    }
  }

  return {
    amountReceived: received,
    outstandingAmount: outstanding <= 0.009 ? 0 : outstanding,
    status
  };
}
