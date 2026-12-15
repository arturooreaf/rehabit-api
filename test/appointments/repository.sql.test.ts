import { pool } from "../../src/database/pool";
import * as appointmentRepository from "../../src/modules/appointments/infra/repositories/appointment.repository";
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

const aDate = new Date("2026-12-01T09:30:00.000Z");

describe("appointment repository SQL", () => {
  it.each([
    ["getAll", () => appointmentRepository.getAll(DOCTOR_ID)],
    ["getById", () => appointmentRepository.getById(100, DOCTOR_ID)],
    [
      "create",
      () =>
        appointmentRepository.create(
          { patient_id: 10, date: aDate },
          DOCTOR_ID,
        ),
    ],
    [
      "update",
      () =>
        appointmentRepository.update(100, DOCTOR_ID, { reason: "Follow-up" }),
    ],
    ["remove", () => appointmentRepository.remove(100, DOCTOR_ID)],
  ])(
    "%s reaches the patient and filters by its owner_id",
    async (_name, run) => {
      const spy = spyOnPoolQuery();

      await run();

      const { sql, params } = lastQuery(spy);
      expect(sql).toContain("patients p");
      expect(sql).toMatch(/WHERE[\s\S]*p\.owner_id = \$\d/);
      expect(params).toContain(DOCTOR_ID);
    },
  );

  it("never selects every column", async () => {
    const spy = spyOnPoolQuery();

    await appointmentRepository.getAll(DOCTOR_ID);
    await appointmentRepository.getById(100, DOCTOR_ID);

    for (const [sql] of spy.mock.calls) {
      expect(String(sql)).not.toContain("*");
    }
  });
});
