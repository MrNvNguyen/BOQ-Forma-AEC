export const D1_MAX_BOUND_PARAMETERS = 100;

/**
 * Splits multi-row inserts so each D1 statement stays below its bind limit.
 * The QS rule insert currently binds at most 21 values for every row.
 */
export function chunkForD1Insert<T>(
  items: T[],
  boundParametersPerRow: number,
) {
  if (!Number.isInteger(boundParametersPerRow) || boundParametersPerRow < 1) {
    throw new Error("boundParametersPerRow must be a positive integer.");
  }
  const size = Math.max(
    1,
    Math.floor(D1_MAX_BOUND_PARAMETERS / boundParametersPerRow),
  );
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}
