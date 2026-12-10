import express, { type Express, type Request, type Response } from 'express';

export interface HealthResponse {
  status: 'ok';
  service: string;
}

export function getHealthStatus(): HealthResponse {
  return {
    status: 'ok',
    service: 'event-ticket-booking-backend',
  };
}

export function healthHandler(_req: Request, res: Response): void {
  res.status(200).json(getHealthStatus());
}

export function createApp(): Express {
  const app = express();
  app.use(express.json());

  app.get('/health', healthHandler);

  return app;
}
