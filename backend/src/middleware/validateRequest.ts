import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodIssue, ZodTypeAny } from 'zod';
import type { ErrorDetail } from '../types/api';
import { BadRequestError } from '../utils/appError';

export interface RequestValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

type RequestPart = keyof RequestValidationSchemas;

function formatZodIssues(part: RequestPart, issues: ZodIssue[]): ErrorDetail[] {
  return issues.map((issue) => {
    const path = issue.path.join('.');
    const field = path
      ? part === 'body'
        ? path
        : `${part}.${path}`
      : part;

    return {
      field,
      message: issue.message,
    };
  });
}

/**
 * Validates request body, route params, and query string against Zod schemas.
 * Replaces validated request parts with Zod-parsed (trimmed/coerced/defaulted) values.
 */
export function validateRequest(schemas: RequestValidationSchemas): RequestHandler {
  const parts: RequestPart[] = ['params', 'query', 'body'];

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const details: ErrorDetail[] = [];

    for (const part of parts) {
      const schema = schemas[part];
      if (!schema) continue;

      const parsed = await schema.safeParseAsync(req[part]);
      if (!parsed.success) {
        details.push(...formatZodIssues(part, parsed.error.issues));
        continue;
      }

      if (part === 'query') {
        req.query = parsed.data as Request['query'];
      } else if (part === 'params') {
        req.params = parsed.data as Request['params'];
      } else {
        req.body = parsed.data;
      }
    }

    if (details.length > 0) {
      next(new BadRequestError('Validation failed', details, 'VALIDATION_ERROR'));
      return;
    }

    next();
  };
}
