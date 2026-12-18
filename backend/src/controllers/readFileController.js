// POST /api/read-file: reads the validated picture or PDF with the vision
// model and answers with numbers and fixed words only (fileReaderService.js).
// Neither the file nor what was read is logged: the request line carries the
// file's size and type, the kind of reading and, for a PDF that can't be
// read, why (a fixed word).

import { ProviderError } from '../utils/errors.js';

export function createReadFileController({ reader, isConfigured }) {
  return async function readFile(req, res, next) {
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });
    try {
      if (!isConfigured()) {
        req.trace.stage = 'config';
        throw new ProviderError('not_configured');
      }
      req.trace.stage = 'read_file';
      const reading = await reader.read({ ...req.file, signal: abort.signal });
      req.trace.outcome = reading.kind;
      if (reading.reason) req.trace.reason = reading.reason;
      if (reading.kind === 'bill') req.trace.billSource = reading.bill.source;
      res.set('Cache-Control', 'no-store');
      res.status(200).json(reading);
    } catch (err) {
      req.trace.outcome = 'error';
      next(err);
    }
  };
}
