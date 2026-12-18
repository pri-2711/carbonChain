// GET /health: liveness only. Reveals no configuration, version, model,
// environment or dependency state.

import { Router } from 'express';
import { methodNotAllowed } from '../middleware/errorHandler.js';

export function createHealthRoutes() {
  const router = Router();
  router.get('/', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ status: 'ok' });
  });
  router.all('/', methodNotAllowed('GET, HEAD'));
  return router;
}
