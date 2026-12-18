// POST /api/chat: runs the validated request through the chat pipeline and
// answers with the contract's { reply, type } shape. Errors go to the error
// handler, which turns provider failures into 503.

import { ProviderError } from '../utils/errors.js';

export function createChatController({ chatService, isConfigured }) {
  return async function chat(req, res, next) {
    const abort = new AbortController();
    // Stop model calls if the client goes away before the reply is sent.
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });
    try {
      if (!isConfigured()) {
        req.trace.stage = 'config';
        throw new ProviderError('not_configured');
      }
      const result = await chatService.handle(req.chat, { signal: abort.signal, trace: req.trace });
      req.trace.outcome = result.type;
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ reply: result.reply, type: result.type });
    } catch (err) {
      req.trace.outcome = 'error';
      next(err);
    }
  };
}
