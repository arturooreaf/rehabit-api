export interface SetClause {
  sql: string;
  values: unknown[];
}

// A PATCH must change only the fields that were sent and must be able to set
// a nullable column to null, which a fixed SET with COALESCE cannot do.
// Column names cannot be bound parameters, so only the names in columnByField
// (written by the repository, never by the client) reach the SQL text; every
// value travels as a $n parameter starting at firstParameter.
export function buildSetClause<Input extends object>(
  input: Input,
  columnByField: { readonly [Field in keyof Input]-?: string },
  firstParameter: number,
): SetClause | undefined {
  const assignments: string[] = [];
  const values: unknown[] = [];
  for (const field of Object.keys(columnByField) as (keyof Input)[]) {
    const value = input[field];
    if (value === undefined) {
      continue;
    }
    values.push(value);
    const parameter = firstParameter + values.length - 1;
    assignments.push(`${columnByField[field]} = $${parameter}`);
  }
  if (assignments.length === 0) {
    return undefined;
  }
  return { sql: assignments.join(", "), values };
}
