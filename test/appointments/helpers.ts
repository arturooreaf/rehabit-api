import * as appointmentRepository from "../../src/modules/appointments/infra/repositories/appointment.repository";

export const appointments = jest.mocked(appointmentRepository);

export function asJson<T>(value: T): unknown {
  return JSON.parse(JSON.stringify(value));
}
