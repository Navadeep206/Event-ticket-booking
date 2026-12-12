import { Router, type RequestHandler } from 'express';
import {
  validateBody,
  validateQuery,
} from '../../middleware/validate.middleware.js';
import {
  createEventBodySchema,
  EventController,
  searchQuerySchema,
  updateEventBodySchema,
} from './event.controller.js';
import type { EventService } from './event.service.js';

export function createEventRoutes(
  eventService: EventService,
  requireAuth: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  const controller = new EventController(eventService);

  // Register static routes (/search, /admin) before /:id so neither is matched as an event ID.
  router.get('/', requireAuth, controller.listUpcoming);
  router.get('/search', requireAuth, validateQuery(searchQuerySchema), controller.search);
  router.get('/admin', requireAuth, requireAdmin, controller.listAll);
  router.get('/:id', requireAuth, controller.getById);

  router.post(
    '/',
    requireAuth,
    requireAdmin,
    validateBody(createEventBodySchema),
    controller.create,
  );
  router.put(
    '/:id',
    requireAuth,
    requireAdmin,
    validateBody(updateEventBodySchema),
    controller.update,
  );
  router.delete('/:id', requireAuth, requireAdmin, controller.delete);

  return router;
}
