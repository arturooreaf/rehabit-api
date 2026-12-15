import type { Request, RequestHandler } from "express";
import type { z } from "zod";
import type { ErrorBody } from "../http/errors";

interface RequestSchemas<Params, Body, Query> {
  params?: z.ZodType<Params>;
  body?: z.ZodType<Body>;
  query?: z.ZodType<Query>;
}

interface ValidationIssue {
  path: string;
  message: string;
}

interface InvalidInputBody extends ErrorBody {
  details: ValidationIssue[];
}

// The handler is typed with the schemas' output, so a route does not compile
// when its controller expects input the schemas do not produce.
export function validate<
  Params = Request["params"],
  Body = unknown,
  Query = Request["query"],
>(
  schemas: RequestSchemas<Params, Body, Query>,
): RequestHandler<Params, unknown, Body, Query> {
  return (req, res, next) => {
    const details: ValidationIssue[] = [];

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (parsed.success) {
        req.params = parsed.data;
      } else {
        details.push(...toValidationIssues(parsed.error));
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (parsed.success) {
        // Downstream code only ever sees the parsed copy: trimmed, coerced,
        // and without the fields the schema does not know.
        req.body = parsed.data;
      } else {
        details.push(...toValidationIssues(parsed.error));
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (parsed.success) {
        // Express 5 defines req.query as a getter without a setter, so a plain
        // assignment throws; an own property on this request shadows it.
        Object.defineProperty(req, "query", {
          value: parsed.data,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      } else {
        details.push(...toValidationIssues(parsed.error));
      }
    }

    if (details.length > 0) {
      const body: InvalidInputBody = {
        code: "invalid_input",
        message: "Invalid input",
        details,
      };
      res.status(400).json(body);
      return;
    }
    next();
  };
}

// Only the path and zod's message go out: never the rejected value, which
// could be a password.
function toValidationIssues(error: z.ZodError): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const issue of error.issues) {
    issues.push({ path: issue.path.join("."), message: issue.message });
  }
  return issues;
}
