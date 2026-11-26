/**
 * Computes Indian Financial Year string (April 1 - March 31).
 * E.g. 2026-11-26 -> "2026-27", 2027-02-15 -> "2026-27"
 */
export function getFinancialYear(dateInput = new Date()) {
  const date = new Date(dateInput);
  const month = date.getMonth() + 1; // 1..12
  const year = date.getFullYear();
  const startYear = month >= 4 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

/**
 * Generates an atomic sequential document number inside a Prisma transaction.
 * Locks the FinancialSequence row to prevent duplicate numbers under concurrency.
 */
export async function nextDocumentNumber(tx, prefix, dateInput = new Date(), includeFY = true) {
  const fy = includeFY ? getFinancialYear(dateInput) : 'GLOBAL';

  // Ensure row exists first
  await tx.$executeRaw`
    INSERT INTO "FinancialSequence" ("prefix", "financialYear", "lastNumber")
    VALUES (${prefix}, ${fy}, 0)
    ON CONFLICT ("prefix", "financialYear") DO NOTHING
  `;

  // Row-level lock and increment
  const rows = await tx.$queryRaw`
    SELECT "id", "lastNumber"
    FROM "FinancialSequence"
    WHERE "prefix" = ${prefix} AND "financialYear" = ${fy}
    FOR UPDATE
  `;

  const current = rows[0]?.lastNumber || 0;
  const next = current + 1;

  await tx.financialSequence.update({
    where: { id: rows[0].id },
    data: { lastNumber: next },
  });

  const padded = String(next).padStart(4, '0');
  return includeFY ? `${prefix}/${fy}/${padded}` : `${prefix}-${padded}`;
}
