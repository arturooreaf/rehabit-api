import type { Request, RequestHandler } from "express";
import type { z } from "zod";

interface RequestSchemas<Params, Body, Query> {
  params?: z.ZodType<Params>;
  body?: z.ZodType<Body>;
  query?: z.ZodType<Query>;
}

interface ValidationIssue {
  path: string;
  message: string;
}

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
        req.body = parsed.data;
      } else {
        details.push(...toValidationIssues(parsed.error));
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (parsed.success) {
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
      res.status(400).json({ error: "Invalid input", details });
      return;
    }
    next();
  };
}

function toValidationIssues(error: z.ZodError): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const issue of error.issues) {
    issues.push({ path: issue.path.join("."), message: issue.message });
  }
  return issues;
}
