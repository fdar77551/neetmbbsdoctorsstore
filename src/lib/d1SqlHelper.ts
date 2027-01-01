export type D1TableName = 'products' | 'mock_tests' | 'parser2_jobs';

/**
 * Escapes single quotes for safe SQLite / Cloudflare D1 string literals.
 */
export function escapeD1String(value: string): string {
  return String(value ?? '').replace(/'/g, "''");
}

/**
 * Single row delete SQL:
 * DELETE FROM products WHERE id = 'pdf-1789755280470';
 */
export function buildD1SingleDeleteSql(table: D1TableName, id: string): string {
  return `DELETE FROM ${table} WHERE id = '${escapeD1String(id)}';`;
}

/**
 * Bulk delete SQL formatted cleanly for Cloudflare D1 Console:
 * DELETE FROM products WHERE id IN (
 *   'pdf-1789755280470',
 *   'pdf-1789792828236'
 * );
 */
export function buildD1BulkDeleteSql(table: D1TableName, ids: string[]): string {
  const uniqueIds = Array.from(new Set(ids.map(id => String(id ?? '').trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return '';
  if (uniqueIds.length === 1) {
    return buildD1SingleDeleteSql(table, uniqueIds[0]);
  }
  const lines = uniqueIds.map(id => `  '${escapeD1String(id)}'`).join(',\n');
  return `DELETE FROM ${table} WHERE id IN (\n${lines}\n);`;
}

/**
 * Helper SQL to count rows and list all IDs in Cloudflare D1 Console.
 */
export function buildD1CountAndIdsSql(table: D1TableName): string {
  return [
    `SELECT COUNT(*) AS total_count, COUNT(DISTINCT id) AS unique_id_count FROM ${table};`,
    `SELECT id FROM ${table} ORDER BY id;`
  ].join('\n');
}

/**
 * Builds a plain list of unique IDs count metadata.
 */
export function computeIdCounts(items: Array<{ id?: string | null }>): {
  totalCount: number;
  uniqueIdCount: number;
  duplicateIdCount: number;
} {
  const ids = items.map(item => String(item?.id ?? '').trim()).filter(Boolean);
  const uniqueIds = new Set(ids);
  return {
    totalCount: items.length,
    uniqueIdCount: uniqueIds.size,
    duplicateIdCount: Math.max(0, ids.length - uniqueIds.size)
  };
}

/**
 * Copies text to clipboard safely with a fallback for restricted iframes.
 */
export async function copySqlToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
