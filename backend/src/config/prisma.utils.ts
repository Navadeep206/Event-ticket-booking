import { Prisma } from '../generated/prisma/client.js';

export type DecimalLike = number | { toNumber(): number };

export interface PrismaErrorDescriptor {
  statusCode: 404 | 409;
  code: 'NOT_FOUND' | 'CONFLICT';
  message: string;
}

/**
 * Converts a Prisma Decimal (or plain numeric value) into a standard JS `number`.
 */
export function toDecimalNumber(value: DecimalLike): number {
  return typeof value === 'number' ? value : value.toNumber();
}

function getTargetText(meta: Record<string, unknown> | undefined): string {
  if (!meta) {
    return '';
  }
  const target = meta.target;
  if (Array.isArray(target)) {
    return target.map(String).join(',').toLowerCase();
  }
  if (typeof target === 'string') {
    return target.toLowerCase();
  }
  return JSON.stringify(meta).toLowerCase();
}

/**
 * Maps Prisma known request errors (`P2002`, `P2025`, `P2003`) into
 * structured HTTP/domain error descriptors.
 */
export function describePrismaKnownError(error: unknown): PrismaErrorDescriptor | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }

  if (error.code === 'P2002') {
    const targetText = getTargetText(error.meta);
    if (targetText.includes('email')) {
      return {
        statusCode: 409,
        code: 'CONFLICT',
        message: 'An account with this email already exists',
      };
    }
    if (targetText.includes('event_code') || targetText.includes('eventcode')) {
      return {
        statusCode: 409,
        code: 'CONFLICT',
        message: 'An event with this event code already exists',
      };
    }
    return {
      statusCode: 409,
      code: 'CONFLICT',
      message: 'Resource already exists',
    };
  }

  if (error.code === 'P2025') {
    return {
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Requested resource was not found',
    };
  }

  if (error.code === 'P2003') {
    return {
      statusCode: 409,
      code: 'CONFLICT',
      message: 'Operation conflicts with related records',
    };
  }

  return null;
}
