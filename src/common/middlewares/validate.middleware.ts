import type { Request, RequestHandler } from "express";
import type { z } from "zod";

interface RequestSchemas<Params, Body> {
  params?: z.ZodType<Params>;
  body?: z.ZodType<Body>;
}

interface ValidationIssue {
  path: string;
  message: string;
}

// The handler is typed with the schemas' output, so a route does not compile
// when its controller expects input the schemas do not produce.
export function validate<Params = Request["params"], Body = unknown>(
  schemas: RequestSchemas<Params, Body>,
): RequestHandler<Params, unknown, Body> {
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

    if (details.length > 0) {
      res.status(400).json({ error: "Invalid input", details });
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
