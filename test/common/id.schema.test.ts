import { idParamsSchema } from "../../src/common/id.schema";

describe("idParamsSchema", () => {
  it.each([
    ["1", 1],
    ["42", 42],
    ["2147483647", 2147483647],
  ])("reads %p as the id %p", (id, expected) => {
    expect(idParamsSchema.parse({ id })).toEqual({ id: expected });
  });

  it.each([
    ["zero", "0"],
    ["a negative number", "-1"],
    ["a decimal", "1.5"],
    ["hexadecimal", "0x10"],
    ["an exponent", "1e3"],
    ["a leading zero", "010"],
    ["surrounding spaces", " 7 "],
    ["letters", "abc"],
    ["digits followed by letters", "1a"],
    ["an empty string", ""],
    ["a number past the integer column", "2147483648"],
    ["a number past what JavaScript holds exactly", "99999999999999999999"],
    ["Arabic-Indic digits", "١٢"],
  ])("rejects %s (%p)", (_case, id) => {
    expect(idParamsSchema.safeParse({ id }).success).toBe(false);
  });

  it("rejects a missing id", () => {
    expect(idParamsSchema.safeParse({}).success).toBe(false);
  });
});
