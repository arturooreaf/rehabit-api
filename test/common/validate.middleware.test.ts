import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import request from "supertest";
import { z } from "zod";
import { validate } from "../../src/common/middlewares/validate.middleware";

// A pure unit test: the middleware alone, with hand-made req, res and next.
// The fake request stands in for whatever Request type the handler expects.
function fakeRequest<R = Request>(parts: { params?: unknown; body?: unknown }) {
  return { params: {}, ...parts } as unknown as R;
}

function fakeResponse() {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

const paramsSchema = z.object({
  id: z.string().transform(Number),
});
const bodySchema = z.object({
  name: z.string().trim().min(1),
});

const validateBoth = validate({ params: paramsSchema, body: bodySchema });

function run(parts: { params?: unknown; body?: unknown }) {
  const req = fakeRequest<Parameters<typeof validateBoth>[0]>(parts);
  const res = fakeResponse();
  const next: NextFunction = jest.fn();
  validateBoth(req, res, next);
  return { req, res, next };
}

describe("validate", () => {
  it("calls next once when params and body are valid", () => {
    const { res, next } = run({ params: { id: "7" }, body: { name: "Marta" } });

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("replaces params and body with the parsed values", () => {
    const { req } = run({
      params: { id: "7" },
      body: { name: "  Marta  ", owner_id: 2 },
    });

    expect(req.params).toEqual({ id: 7 });
    expect(req.body).toEqual({ name: "Marta" });
  });

  it("answers 400 with every issue of params and body, and never calls next", () => {
    const { res, next } = run({ params: {}, body: { name: "   " } });

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      code: "invalid_input",
      message: "Invalid input",
      details: [
        { path: "id", message: expect.any(String) },
        { path: "name", message: expect.any(String) },
      ],
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("answers 400 with an empty path when the body is missing", () => {
    const { res } = run({ params: { id: "7" }, body: undefined });

    expect(res.json).toHaveBeenCalledWith({
      code: "invalid_input",
      message: "Invalid input",
      details: [{ path: "", message: expect.any(String) }],
    });
  });

  it("never sends the rejected value back", () => {
    const secret = "Hunter2-Secret-Value";
    const { res } = run({ params: { id: "7" }, body: { name: 42, secret } });

    const answer = JSON.stringify(jest.mocked(res.json).mock.calls[0]);
    expect(answer).not.toContain("42");
    expect(answer).not.toContain(secret);
  });

  it("only checks the parts it was given a schema for", () => {
    const validateBody = validate({ body: bodySchema });
    const req = fakeRequest<Parameters<typeof validateBody>[0]>({
      params: { anything: "x" },
      body: { name: "M" },
    });
    const res = fakeResponse();
    const next: NextFunction = jest.fn();

    validateBody(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.params).toEqual({ anything: "x" });
  });

  describe("with a query schema, in a real Express app", () => {
    const querySchema = z.object({
      page: z.coerce.number().int().positive(),
    });

    function appThatEchoesTheQuery() {
      const app = express();
      app.get("/", validate({ query: querySchema }), (req, res) => {
        res.json(req.query);
      });
      return app;
    }

    it("hands the handler the parsed query instead of the raw strings", async () => {
      const response = await request(appThatEchoesTheQuery()).get(
        "/?page=3&sort=name",
      );

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ page: 3 });
    });

    it("answers 400 naming the query field that is wrong", async () => {
      const response = await request(appThatEchoesTheQuery()).get("/?page=0");

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        code: "invalid_input",
        message: "Invalid input",
        details: [{ path: "page", message: expect.any(String) }],
      });
    });
  });
});
