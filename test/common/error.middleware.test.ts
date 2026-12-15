import type { NextFunction, Request, Response } from "express";
import errorHandler from "../../src/common/middlewares/error.middleware";
import { logger } from "../../src/common/logger";

// A pure unit test: the handler alone, with hand-made req, res and next.
function fakeResponse(headersSent = false) {
  const res = { headersSent } as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function run(err: unknown, res = fakeResponse()) {
  const next: NextFunction = jest.fn();
  errorHandler(err, {} as Request, res, next);
  return { res, next };
}

// What express.json() throws: an Error with a type and its own status.
function bodyParserError(type: string, status: number) {
  return Object.assign(new Error("parser details"), { type, status });
}

describe("errorHandler", () => {
  it("answers 400 invalid_json when the body could not be parsed", () => {
    const { res, next } = run(bodyParserError("entity.parse.failed", 400));

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      code: "invalid_json",
      message: "The request body is not valid JSON",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("answers 413 payload_too_large when the body is over the limit", () => {
    const { res } = run(bodyParserError("entity.too.large", 413));

    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json).toHaveBeenCalledWith({
      code: "payload_too_large",
      message: "The request body is too large",
    });
  });

  it("answers 500 internal_error without the error's message", () => {
    const { res } = run(new Error("password authentication failed"));

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("logs the unexpected error so it can be found by trace id", () => {
    const logged = jest.spyOn(logger, "error").mockImplementation(() => {});
    const failure = new Error("connection refused");

    run(failure);

    expect(logged).toHaveBeenCalledWith({ err: failure }, "Unhandled error");
    logged.mockRestore();
  });

  it.each([
    ["a string", "something broke"],
    ["null", null],
    ["undefined", undefined],
    ["an object with an unknown type", { type: "made.up" }],
  ])("answers 500 when the thrown value is %s", (_case, thrown) => {
    const { res } = run(thrown);

    expect(res.status).toHaveBeenCalledWith(500);
  });

  it("hands the error to Express when the headers were already sent", () => {
    const failure = new Error("stream broke halfway");
    const { res, next } = run(failure, fakeResponse(true));

    expect(next).toHaveBeenCalledWith(failure);
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});
