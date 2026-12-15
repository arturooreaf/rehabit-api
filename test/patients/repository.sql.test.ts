import { pool } from "../../src/database/pool";
import * as patientRepository from "../../src/modules/patients/infra/repositories/patient.repository";
import { DOCTOR_ID } from "../builders";

// The integration tests prove isolation against a real database; these make
// the owner filter fail fast if a query ever loses it.
function spyOnPoolQuery() {
  return jest
    .spyOn(pool, "query")
    .mockResolvedValue({ rows: [], rowCount: 0 } as never);
}

function lastQuery(spy: ReturnType<typeof spyOnPoolQuery>) {
  const [sql, params] = spy.mock.calls.at(-1) as unknown as [string, unknown[]];
  return { sql, params };
}

describe("patient repository SQL", () => {
  it.each([
    ["getAll", () => patientRepository.getAll(DOCTOR_ID)],
    ["getById", () => patientRepository.getById(10, DOCTOR_ID)],
    ["update", () => patientRepository.update(10, DOCTOR_ID, { age: 43 })],
    ["remove", () => patientRepository.remove(10, DOCTOR_ID)],
  ])("%s filters by owner_id with the caller's id", async (_name, run) => {
    const spy = spyOnPoolQuery();

    await run();

    const { sql, params } = lastQuery(spy);
    expect(sql).toMatch(/WHERE[\s\S]*owner_id = \$\d/);
    expect(params).toContain(DOCTOR_ID);
  });

  it("never selects every column", async () => {
    const spy = spyOnPoolQuery();

    await patientRepository.getAll(DOCTOR_ID);
    await patientRepository.getById(10, DOCTOR_ID);

    for (const [sql] of spy.mock.calls) {
      expect(String(sql)).not.toContain("*");
    }
  });
});
