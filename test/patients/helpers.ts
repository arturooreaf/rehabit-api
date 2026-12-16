import * as patientRepository from "../../src/modules/patients/infra/repositories/patient.repository";

export const patients = jest.mocked(patientRepository);
