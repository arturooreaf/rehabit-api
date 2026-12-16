export interface SetClause {
  sql: string;
  values: unknown[];
}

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
