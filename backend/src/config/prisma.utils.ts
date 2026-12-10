export type DecimalLike = number | { toNumber(): number };

/**
 * Converts a Prisma Decimal (or plain numeric value) into a standard JS `number`.
 */
export function toDecimalNumber(value: DecimalLike): number {
  return typeof value === 'number' ? value : value.toNumber();
}

