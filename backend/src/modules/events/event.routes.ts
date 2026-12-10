import { Router, type RequestHandler } from 'express';
import { EventController } from './event.controller.js';
import type { EventService } from './event.service.js';

export function createEventRoutes(
  eventService: EventService,
  requireAuth: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  const controller = new EventController(eventService);

  router.get('/', controller.listUpcoming);
  // Register /search before /:id so "search" is never matched as an event ID.
  router.get('/search', controller.search);
  router.get('/:id', controller.getById);

  router.post('/', requireAuth, requireAdmin, controller.create);
  router.put('/:id', requireAuth, requireAdmin, controller.update);
  router.delete('/:id', requireAuth, requireAdmin, controller.delete);

  return router;
}

