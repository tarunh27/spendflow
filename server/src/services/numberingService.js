import { Counter } from '../models/Counter.js';

const memoryCounters = new Map();

/**
 * Generates an atomic sequential document number (e.g., QTN-2026-0001 or INV-2026-0001).
 * Uses MongoDB Counter collection when available, with an in-memory fallback for unit tests.
 */
export async function generateDocumentNumber(prefix, { CounterModel = Counter, session = null, date = new Date() } = {}) {
  const normalizedPrefix = String(prefix || 'DOC').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const year = date.getUTCFullYear();
  const key = `${normalizedPrefix}-${year}`;

  if (CounterModel && typeof CounterModel.findOneAndUpdate === 'function') {
    const options = { new: true, upsert: true };
    if (session) options.session = session;
    const doc = await CounterModel.findOneAndUpdate(
      { key },
      { $inc: { seq: 1 } },
      options
    );
    const seq = Number(doc?.seq) || 1;
    return `${normalizedPrefix}-${year}-${String(seq).padStart(4, '0')}`;
  }

  const next = (memoryCounters.get(key) || 0) + 1;
  memoryCounters.set(key, next);
  return `${normalizedPrefix}-${year}-${String(next).padStart(4, '0')}`;
}
