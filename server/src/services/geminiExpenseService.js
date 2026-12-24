import fs from 'node:fs';
import { GoogleGenAI, Type } from '@google/genai';
import { readTempAudioBuffer } from './audioStorage.js';

const EXPENSE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description: 'Accurate verbatim or cleaned transcription of the spoken Tamil, Tanglish, or English audio.'
    },
    detectedLanguages: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    },
    expenses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          amount: { type: Type.NUMBER },
          currency: { type: Type.STRING },
          description: { type: Type.STRING },
          expenseDate: {
            type: Type.STRING,
            description: 'ISO date YYYY-MM-DD; default to provided reference date if speech says today/innaiku or omits date.'
          },
          uncertain: { type: Type.BOOLEAN },
          uncertaintyReason: { type: Type.STRING }
        },
        required: ['category', 'amount', 'currency', 'description', 'expenseDate']
      }
    },
    uncertainFlags: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    }
  },
  required: ['transcript', 'expenses']
};

const PROOF_VERIFICATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    amountVisible: {
      type: Type.BOOLEAN,
      description: 'True only if a clear paid/transaction total amount is readable on the payment proof.'
    },
    detectedAmount: {
      type: Type.NUMBER,
      description: 'Exact numeric paid amount shown on the receipt/GPay screenshot (0 if not visible).'
    },
    currency: {
      type: Type.STRING,
      description: '3-letter currency code such as INR or USD.'
    },
    paymentApp: {
      type: Type.STRING,
      description: 'Detected payment app or document type (e.g., GPay, PhonePe, Paytm, Bank Transfer, Invoice).'
    },
    notes: {
      type: Type.STRING,
      description: 'Short note describing where the amount was read from or why it could not be read.'
    }
  },
  required: ['amountVisible', 'detectedAmount', 'currency']
};

const COMMERCIAL_DOC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description: 'Accurate transcription of the spoken Tamil, Tanglish, or English audio.'
    },
    detectedLanguages: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    },
    customer: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        contactPerson: { type: Type.STRING },
        email: { type: Type.STRING },
        phone: { type: Type.STRING },
        address: { type: Type.STRING },
        gstNumber: { type: Type.STRING }
      }
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unitPrice: { type: Type.NUMBER },
          discountType: { type: Type.STRING },
          discountValue: { type: Type.NUMBER },
          uncertain: { type: Type.BOOLEAN },
          uncertaintyReason: { type: Type.STRING }
        },
        required: ['description']
      }
    },
    currency: { type: Type.STRING },
    discountType: { type: Type.STRING },
    discountValue: { type: Type.NUMBER },
    taxMentioned: { type: Type.BOOLEAN },
    taxLabel: { type: Type.STRING },
    taxTreatment: { type: Type.STRING, description: 'IGST or CGST_SGST only if explicitly mentioned, otherwise empty.' },
    taxRate: { type: Type.NUMBER },
    documentDate: { type: Type.STRING },
    quotationNumber: { type: Type.STRING },
    placeOfSupply: { type: Type.STRING },
    validUntil: { type: Type.STRING },
    dueDate: { type: Type.STRING },
    paymentTerms: { type: Type.STRING },
    notes: { type: Type.STRING },
    missingFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    },
    uncertainFlags: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    }
  },
  required: ['transcript', 'items']
};

function parseJsonResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Gemini returned an empty response');
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_err) {
    throw new Error('AI returned malformed JSON that could not be parsed');
  }
}

function normalizeDateString(rawDate, fallbackDate) {
  if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawDate.trim())) {
    const parsed = new Date(rawDate.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date(fallbackDate);
}

/**
 * Strictly validates AI-extracted JSON and strips any unexpected or unsafe fields.
 * Never trusts MongoDB IDs, employeeId, projectId, status, or totals from AI output.
 */
export function validateExtractedExpensesPayload(payload, referenceDate = new Date()) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('AI extraction output must be a JSON object');
  }

  const transcript = typeof payload.transcript === 'string' ? payload.transcript.trim() : '';
  if (!transcript) {
    throw new Error('Transcription failed: empty transcript returned by AI');
  }

  if (!Array.isArray(payload.expenses) || payload.expenses.length === 0) {
    throw new Error('No expense items could be extracted from the audio');
  }

  const defaultDateIso = new Date(referenceDate).toISOString().slice(0, 10);
  const validatedExpenses = payload.expenses.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Invalid expense item at index ${index}`);
    }

    const category = typeof item.category === 'string' ? item.category.trim() : '';
    const description = typeof item.description === 'string' ? item.description.trim() : '';
    const amount = Number(item.amount);
    const currencyRaw = typeof item.currency === 'string' && item.currency.trim() ? item.currency.trim() : 'INR';
    const currency = /^[A-Za-z]{3}$/.test(currencyRaw) ? currencyRaw.toUpperCase() : 'INR';

    if (!category) {
      throw new Error(`Expense item ${index + 1} is missing a category`);
    }
    if (!description) {
      throw new Error(`Expense item ${index + 1} is missing a description`);
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Expense item ${index + 1} (${description}) has a missing or invalid amount`);
    }

    const uncertain = Boolean(item.uncertain);
    const uncertaintyReason =
      uncertain && typeof item.uncertaintyReason === 'string' ? item.uncertaintyReason.trim() : '';

    return {
      category: category.slice(0, 60),
      amount: Math.round(amount * 100) / 100,
      currency,
      description: description.slice(0, 200),
      expenseDate: normalizeDateString(item.expenseDate, defaultDateIso),
      uncertain,
      uncertaintyReason: uncertaintyReason.slice(0, 200)
    };
  });

  const detectedLanguages = Array.isArray(payload.detectedLanguages)
    ? payload.detectedLanguages.filter((l) => typeof l === 'string' && l.trim()).map((l) => l.trim())
    : [];

  const uncertainFlags = Array.isArray(payload.uncertainFlags)
    ? payload.uncertainFlags.filter((f) => typeof f === 'string' && f.trim()).map((f) => f.trim())
    : [];

  const computedTotal = validatedExpenses.reduce((sum, item) => sum + item.amount, 0);

  return {
    transcript,
    detectedLanguages,
    expenses: validatedExpenses,
    totalAmount: Math.round(computedTotal * 100) / 100,
    uncertainFlags
  };
}

function isTimeoutError(err) {
  if (!err) return false;
  if (err.name === 'AbortError' || err.isTimeout) return true;
  const msg = String(err.message || '').toLowerCase();
  const code = String(err.code || err.cause?.code || '').toUpperCase();
  return (
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('timed out') ||
    ['ETIMEDOUT', 'ESOCKETTIMEDOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'ABORT_ERR'].includes(code)
  );
}

function isRetryableGeminiError(err) {
  if (isTimeoutError(err)) return true;
  const status = Number(err?.status || err?.statusCode || err?.cause?.status);
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  const code = String(err?.code || err?.cause?.code || '').toUpperCase();
  return ['ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND'].includes(code);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Builds the Gemini multimodal audio transcription and structured extraction service.
 * @param {{
 *   apiKey?: string,
 *   model?: string,
 *   timeoutMs?: number,
 *   maxRetries?: number,
 *   retryDelayMs?: number,
 *   aiClient?: object
 * }} [options]
 */
export function createGeminiExpenseService(options = {}) {
  const model = options.model || 'gemini-2.5-flash';
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 60000;
  const maxRetries =
    options.maxRetries !== undefined && Number(options.maxRetries) >= 0
      ? Number(options.maxRetries)
      : 2;
  const retryDelayMs =
    options.retryDelayMs !== undefined && Number(options.retryDelayMs) >= 0
      ? Number(options.retryDelayMs)
      : 1000;

  function getClient() {
    if (options.aiClient) {
      return options.aiClient;
    }
    const apiKey = options.apiKey;
    if (!apiKey || apiKey === 'your_google_gemini_api_key') {
      throw new Error('GEMINI_API_KEY is not configured on the server');
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: timeoutMs
      }
    });
  }

  async function invokeWithTimeout(client, requestPayload) {
    const controller = new AbortController();
    let timer = null;
    const timeoutPromise = new Promise((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        const timeoutErr = new Error(
          `Upstream Gemini API timeout after ${Math.round(timeoutMs / 1000)}s`
        );
        timeoutErr.isTimeout = true;
        timeoutErr.statusCode = 504;
        reject(timeoutErr);
      }, timeoutMs);
    });

    try {
      const apiPromise = client.models.generateContent({
        ...requestPayload,
        config: {
          ...requestPayload.config,
          abortSignal: controller.signal,
          httpOptions: {
            timeout: timeoutMs
          }
        }
      });
      return await Promise.race([apiPromise, timeoutPromise]);
    } catch (err) {
      if (isTimeoutError(err) && !err.isTimeout) {
        const normalized = new Error(
          `Upstream Gemini API timeout after ${Math.round(timeoutMs / 1000)}s`
        );
        normalized.isTimeout = true;
        normalized.statusCode = 504;
        throw normalized;
      }
      throw err;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async function processAudioFile({
    filePath,
    buffer,
    mimeType,
    projectName = '',
    referenceDate = new Date()
  }) {
    let audioBuffer = buffer;
    if (!audioBuffer) {
      audioBuffer = await readTempAudioBuffer(filePath);
    }
    if (!audioBuffer.length) {
      throw new Error('Audio recording is empty');
    }

    const todayIso = new Date(referenceDate).toISOString().slice(0, 10);
    const prompt = [
      'You are an accurate multilingual expense transcription and extraction assistant.',
      'Listen carefully to the employee audio, which may be in Tamil, Tanglish (Tamil written in Latin script), English, or mixed-language speech.',
      `Reference date for relative words like "today", "innaiku", "yesterday", "nethu": ${todayIso}.`,
      projectName ? `Context project name: "${projectName}".` : '',
      'Tasks:',
      '1. Transcribe the spoken audio accurately in "transcript".',
      '2. Extract every distinct expense item mentioned into "expenses". Do not merge multiple separate expenses into one item.',
      '3. Normalize "category" into concise business categories (e.g., Travel, Materials, Food, Lodging, Utilities, Equipment, Other).',
      '4. Preserve exact numeric "amount" values and "currency" (default to "INR" when rupees/rs/₹ are spoken or implied).',
      '5. Write a clear, concise "description" for each expense.',
      '6. If any amount, category, or detail is unclear or mumbled in the audio, set "uncertain": true and explain why in "uncertaintyReason" (and add a note to "uncertainFlags") instead of guessing.',
      '7. Output ONLY valid JSON matching the requested schema.'
    ]
      .filter(Boolean)
      .join('\n');

    const client = getClient();
    const requestPayload = {
      model,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: audioBuffer.toString('base64')
              }
            }
          ]
        }
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: EXPENSE_RESPONSE_SCHEMA
      }
    };

    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await invokeWithTimeout(client, requestPayload);
        const rawText = typeof response?.text === 'string' ? response.text : '';
        const parsed = parseJsonResponse(rawText);
        return validateExtractedExpensesPayload(parsed, referenceDate);
      } catch (err) {
        lastError = err;
        const canRetry = attempt < maxRetries && isRetryableGeminiError(err);
        if (!canRetry) {
          throw err;
        }
        if (retryDelayMs > 0) {
          await sleep(retryDelayMs * (attempt + 1));
        }
      }
    }

    throw lastError;
  }

  async function verifyPaymentProofAmount({
    filePath,
    buffer,
    mimeType,
    expectedAmount,
    expectedCurrency = 'INR'
  }) {
    let proofBuffer = buffer;
    if (!proofBuffer) {
      if (!filePath || !fs.existsSync(filePath)) {
        throw new Error('Uploaded payment proof file is missing on the server');
      }
      proofBuffer = await fs.promises.readFile(filePath);
    }
    if (!proofBuffer.length) {
      throw new Error('Uploaded payment proof file is empty');
    }

    const expectedRounded = Math.round(Number(expectedAmount) * 100) / 100;
    const prompt = [
      'You are a strict financial payment proof verification assistant.',
      'Inspect this payment proof image or PDF (such as a Google Pay / GPay screenshot, PhonePe, Paytm, UPI receipt, bank transfer confirmation, or invoice).',
      'Tasks:',
      '1. Find the exact total paid / transaction amount shown on the proof.',
      '2. Set "amountVisible": true and "detectedAmount" to the exact numeric value if a clear payment amount is visible; otherwise set "amountVisible": false and "detectedAmount": 0.',
      '3. Set "currency" to the 3-letter currency code (default "INR" if ₹ / Rs / INR is shown or implied).',
      '4. Set "paymentApp" (for example "GPay", "UPI", "Bank Transfer", or "Receipt") and a brief "notes" string.',
      '5. Never guess or fabricate an amount if it is unreadable or absent.',
      '6. Output ONLY valid JSON matching the requested schema.'
    ].join('\n');

    const client = getClient();
    const requestPayload = {
      model,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: proofBuffer.toString('base64')
              }
            }
          ]
        }
      ],
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: PROOF_VERIFICATION_SCHEMA
      }
    };

    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await invokeWithTimeout(client, requestPayload);
        const rawText = typeof response?.text === 'string' ? response.text : '';
        const parsed = parseJsonResponse(rawText);

        const rawAmount = Number(parsed?.detectedAmount);
        const detectedRounded = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount * 100) / 100 : null;
        const amountVisible = Boolean(parsed?.amountVisible) && detectedRounded !== null;
        const currencyRaw =
          typeof parsed?.currency === 'string' && /^[A-Za-z]{3}$/.test(parsed.currency.trim())
            ? parsed.currency.trim().toUpperCase()
            : expectedCurrency.toUpperCase();

        const matches =
          amountVisible &&
          Number.isFinite(expectedRounded) &&
          Math.abs(detectedRounded - expectedRounded) < 0.01;

        return {
          amountVisible,
          detectedAmount: detectedRounded,
          expectedAmount: expectedRounded,
          currency: currencyRaw,
          paymentApp: typeof parsed?.paymentApp === 'string' ? parsed.paymentApp.trim().slice(0, 60) : '',
          notes: typeof parsed?.notes === 'string' ? parsed.notes.trim().slice(0, 200) : '',
          matches
        };
      } catch (err) {
        lastError = err;
        const canRetry = attempt < maxRetries && isRetryableGeminiError(err);
        if (!canRetry) {
          throw err;
        }
        if (retryDelayMs > 0) {
          await sleep(retryDelayMs * (attempt + 1));
        }
      }
    }

    throw lastError;
  }

  async function extractCommercialDocumentFromAudio({
    docType = 'quotation',
    filePath,
    buffer,
    mimeType,
    referenceDate = new Date()
  }) {
    let audioBuffer = buffer;
    if (!audioBuffer) {
      audioBuffer = await readTempAudioBuffer(filePath);
    }
    if (!audioBuffer.length) {
      throw new Error('Audio recording is empty');
    }

    const todayIso = new Date(referenceDate).toISOString().slice(0, 10);
    const isInvoice = docType === 'invoice';
    const prompt = [
      `You are a strict multilingual business ${isInvoice ? 'invoice' : 'quotation'} extraction assistant.`,
      'Listen carefully to the audio, which may be in Tamil, Tanglish, English, or mixed-language speech.',
      `Reference date for relative words like "today", "innaiku", "tomorrow", "next week": ${todayIso}.`,
      'CRITICAL RULES:',
      '1. Transcribe the audio accurately in "transcript".',
      '2. Extract ONLY information explicitly spoken in the audio. NEVER invent, guess, or assume missing customer contact info, prices, quantities, tax rates (do NOT assume GST), or services.',
      '3. For "items", extract every distinct service/product mentioned. If quantity is not mentioned, set quantity to 1 only if a single item/package is clearly meant, otherwise flag it in "uncertain"/"uncertaintyReason". If unitPrice is not spoken, set it to 0 and flag it in "missingFields".',
      '4. Only set "taxMentioned": true and populate "taxLabel"/"taxRate" if the speaker explicitly mentioned a tax or GST rate.',
      `5. For dates: return ISO YYYY-MM-DD in "documentDate" (default ${todayIso} if omitted), and "${isInvoice ? 'dueDate' : 'validUntil'}" only if explicitly stated.`,
      '6. List any missing or ambiguous required details (e.g., customer contact/email, missing price, unclear tax applicability, validity/due date) in "missingFields" and "uncertainFlags".',
      '7. Output ONLY valid JSON matching the requested schema.'
    ].join('\n');

    const client = getClient();
    const requestPayload = {
      model,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: audioBuffer.toString('base64')
              }
            }
          ]
        }
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: COMMERCIAL_DOC_SCHEMA
      }
    };

    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await invokeWithTimeout(client, requestPayload);
        const rawText = typeof response?.text === 'string' ? response.text : '';
        const parsed = parseJsonResponse(rawText);
        return sanitizeCommercialExtraction(parsed, { docType, referenceDate });
      } catch (err) {
        lastError = err;
        const canRetry = attempt < maxRetries && isRetryableGeminiError(err);
        if (!canRetry) throw err;
        if (retryDelayMs > 0) await sleep(retryDelayMs * (attempt + 1));
      }
    }
    throw lastError;
  }

  return {
    processAudioFile,
    verifyPaymentProofAmount,
    extractQuotationFromAudio: (args) =>
      extractCommercialDocumentFromAudio({ ...args, docType: 'quotation' }),
    extractInvoiceFromAudio: (args) =>
      extractCommercialDocumentFromAudio({ ...args, docType: 'invoice' }),
    model,
    timeoutMs,
    maxRetries
  };
}

/**
 * Sanitizes AI-extracted quotation/invoice JSON.
 * Never trusts AI totals, DB IDs, statuses, or roles; flags missing/uncertain values explicitly.
 */
export function sanitizeCommercialExtraction(payload, { docType = 'quotation', referenceDate = new Date() } = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('AI extraction output must be a JSON object');
  }
  const transcript = typeof payload.transcript === 'string' ? payload.transcript.trim() : '';
  if (!transcript) {
    throw new Error('Transcription failed: empty transcript returned by AI');
  }

  const missingFields = new Set(
    Array.isArray(payload.missingFields)
      ? payload.missingFields.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim())
      : []
  );
  const uncertainFlags = new Set(
    Array.isArray(payload.uncertainFlags)
      ? payload.uncertainFlags.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim())
      : []
  );

  const rawCustomer = payload.customer && typeof payload.customer === 'object' ? payload.customer : {};
  const customer = {
    name: typeof rawCustomer.name === 'string' ? rawCustomer.name.trim().slice(0, 150) : '',
    contactPerson:
      typeof rawCustomer.contactPerson === 'string' ? rawCustomer.contactPerson.trim().slice(0, 120) : '',
    email: typeof rawCustomer.email === 'string' ? rawCustomer.email.trim().slice(0, 120) : '',
    phone: typeof rawCustomer.phone === 'string' ? rawCustomer.phone.trim().slice(0, 40) : '',
    address: typeof rawCustomer.address === 'string' ? rawCustomer.address.trim().slice(0, 400) : '',
    gstNumber: typeof rawCustomer.gstNumber === 'string' ? rawCustomer.gstNumber.trim().slice(0, 30) : ''
  };

  if (!customer.name) missingFields.add('Customer name');

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  const items = rawItems
    .filter((item) => item && typeof item === 'object' && typeof item.description === 'string' && item.description.trim())
    .map((item, idx) => {
      const qtyRaw = Number(item.quantity);
      const priceRaw = Number(item.unitPrice);
      const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
      const unitPrice = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0;
      const uncertain = Boolean(item.uncertain) || !Number.isFinite(priceRaw) || priceRaw <= 0;
      const reasons = [];
      if (typeof item.uncertaintyReason === 'string' && item.uncertaintyReason.trim()) {
        reasons.push(item.uncertaintyReason.trim());
      }
      if (!Number.isFinite(priceRaw) || priceRaw <= 0) {
        reasons.push('Unit price not clearly specified');
        missingFields.add(`Price for "${item.description.trim()}" (row ${idx + 1})`);
      }
      const dType = ['none', 'percent', 'fixed'].includes(String(item.discountType || '').toLowerCase())
        ? String(item.discountType).toLowerCase()
        : 'none';
      const dVal = Number.isFinite(Number(item.discountValue)) && Number(item.discountValue) > 0
        ? Number(item.discountValue)
        : 0;

      return {
        description: item.description.trim().slice(0, 300),
        quantity,
        unitPrice,
        discountType: dType,
        discountValue: dVal,
        uncertain,
        uncertaintyReason: reasons.join('; ').slice(0, 200)
      };
    });

  if (items.length === 0) {
    missingFields.add('At least one service or product line item');
  }

  const taxEnabled = Boolean(payload.taxMentioned) && Number.isFinite(Number(payload.taxRate)) && Number(payload.taxRate) > 0;
  const taxRate = taxEnabled ? Math.min(100, Math.max(0, Number(payload.taxRate))) : 0;
  const taxLabel = taxEnabled && typeof payload.taxLabel === 'string' && payload.taxLabel.trim()
    ? payload.taxLabel.trim().slice(0, 40)
    : taxEnabled
      ? 'Tax'
      : 'Tax';
  if (!taxEnabled) {
    uncertainFlags.add('No tax rate mentioned — confirm whether tax/GST applies during review');
  }

  const currencyRaw = typeof payload.currency === 'string' ? payload.currency.trim().toUpperCase() : '';
  const currency = /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : 'INR';
  const docDiscountType = ['none', 'percent', 'fixed'].includes(String(payload.discountType || '').toLowerCase())
    ? String(payload.discountType).toLowerCase()
    : 'none';
  const docDiscountValue = Number.isFinite(Number(payload.discountValue)) && Number(payload.discountValue) > 0
    ? Number(payload.discountValue)
    : 0;

  const fallbackDate = new Date(referenceDate).toISOString().slice(0, 10);
  const pickDate = (val, allowEmpty = true) => {
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
      const parsed = new Date(val.trim());
      if (!Number.isNaN(parsed.getTime())) return val.trim().slice(0, 10);
    }
    return allowEmpty ? '' : fallbackDate;
  };

  return {
    transcript,
    detectedLanguages: Array.isArray(payload.detectedLanguages)
      ? payload.detectedLanguages.filter((l) => typeof l === 'string' && l.trim()).map((l) => l.trim())
      : [],
    customer,
    items,
    currency,
    discountType: docDiscountType,
    discountValue: docDiscountValue,
    taxEnabled,
    taxLabel,
    taxTreatment: ['IGST', 'CGST_SGST'].includes(String(payload.taxTreatment || '').toUpperCase())
      ? String(payload.taxTreatment).toUpperCase()
      : taxEnabled
        ? 'IGST'
        : 'NONE',
    taxRate,
    documentDate: pickDate(payload.documentDate, false),
    quotationNumber:
      typeof payload.quotationNumber === 'string' ? payload.quotationNumber.trim().slice(0, 60) : '',
    placeOfSupply:
      typeof payload.placeOfSupply === 'string' ? payload.placeOfSupply.trim().slice(0, 100) : '',
    validUntil: docType === 'quotation' ? pickDate(payload.validUntil, true) : '',
    dueDate: docType === 'invoice' ? pickDate(payload.dueDate, true) : '',
    paymentTerms: typeof payload.paymentTerms === 'string' ? payload.paymentTerms.trim().slice(0, 300) : '',
    notes: typeof payload.notes === 'string' ? payload.notes.trim().slice(0, 500) : '',
    missingFields: [...missingFields],
    uncertainFlags: [...uncertainFlags]
  };
}
