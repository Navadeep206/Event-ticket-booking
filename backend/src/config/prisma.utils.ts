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
  const { target } = meta;
  if (Array.isArray(target)) {
    return target.map(String).join(',').toLowerCase();
  }
  return typeof target === 'string' ? target.toLowerCase() : JSON.stringify(meta).toLowerCase();
}

function resolveUniqueConflictMessage(meta: Record<string, unknown> | undefined): string {
  const targetText = getTargetText(meta);
  if (targetText.includes('email')) {
    return 'An account with this email already exists';
  }
  if (targetText.includes('event_code') || targetText.includes('eventcode')) {
    return 'An event with this event code already exists';
  }
  return 'Resource already exists';
}

const PRISMA_STATUS_MAP: Record<string, Omit<PrismaErrorDescriptor, 'message'> & { defaultMessage: string }> = {
  P2025: {
    statusCode: 404,
    code: 'NOT_FOUND',
    defaultMessage: 'Requested resource was not found',
  },
  P2003: {
    statusCode: 409,
    code: 'CONFLICT',
    defaultMessage: 'Operation conflicts with related records',
  },
};

/**
 * Maps Prisma known request errors (`P2002`, `P2025`, `P2003`) into
 * structured HTTP/domain error descriptors.
 */
export function describePrismaKnownError(error: unknown): PrismaErrorDescriptor | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }

  if (error.code === 'P2002') {
    return {
      statusCode: 409,
      code: 'CONFLICT',
      message: resolveUniqueConflictMessage(error.meta),
    };
  }

  const mapped = PRISMA_STATUS_MAP[error.code];
  if (!mapped) {
    return null;
  }

  return {
    statusCode: mapped.statusCode,
    code: mapped.code,
    message: mapped.defaultMessage,
  };
}
