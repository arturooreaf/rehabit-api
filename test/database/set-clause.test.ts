import { buildSetClause } from "../../src/database/set-clause";

interface PatientChanges {
  name?: string;
  age?: number;
  diagnosis?: string | null;
}

const columnByField = {
  name: "name",
  age: "age",
  diagnosis: "diagnosis",
} as const;

describe("buildSetClause", () => {
  it("assigns only the fields that were sent, numbered from the first parameter", () => {
    const changes: PatientChanges = { age: 43, diagnosis: "Recovered" };

    expect(buildSetClause(changes, columnByField, 3)).toEqual({
      sql: "age = $3, diagnosis = $4",
      values: [43, "Recovered"],
    });
  });

  it("sets a field sent as null to null", () => {
    const changes: PatientChanges = { diagnosis: null };

    expect(buildSetClause(changes, columnByField, 3)).toEqual({
      sql: "diagnosis = $3",
      values: [null],
    });
  });

  it("keeps an empty string and zero as real values", () => {
    const changes: PatientChanges = { name: "", age: 0 };

    expect(buildSetClause(changes, columnByField, 1)).toEqual({
      sql: "name = $1, age = $2",
      values: ["", 0],
    });
  });

  it("returns undefined when there is nothing to change", () => {
    const noChanges: PatientChanges = {};

    expect(buildSetClause(noChanges, columnByField, 3)).toBeUndefined();
  });

  it("never writes a key that is not in the column list into the SQL", () => {
    const sneaky = { age: 43, "owner_id = 2, name": "x" } as PatientChanges;

    expect(buildSetClause(sneaky, columnByField, 3)).toEqual({
      sql: "age = $3",
      values: [43],
    });
  });

  it("writes the column name it is given for a camelCase field", () => {
    const changes: { patientId?: number } = { patientId: 7 };

    expect(buildSetClause(changes, { patientId: "patient_id" }, 3)).toEqual({
      sql: "patient_id = $3",
      values: [7],
    });
  });
});
