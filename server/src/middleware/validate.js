import { AppError } from '../utils/errors.js';

export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    const validated = {};

    if (body) {
      const result = body.safeParse(req.body ?? {});
      if (!result.success) {
        return next(
          new AppError(
            400,
            'Validation failed',
            'VALIDATION_ERROR',
            formatIssues(result.error.issues)
          )
        );
      }
      req.body = result.data;
      validated.body = result.data;
    }

    if (params) {
      const result = params.safeParse(req.params ?? {});
      if (!result.success) {
        return next(
          new AppError(
            400,
            'Invalid URL parameters',
            'VALIDATION_ERROR',
            formatIssues(result.error.issues)
          )
        );
      }
      validated.params = result.data;
    }

    if (query) {
      const result = query.safeParse(req.query ?? {});
      if (!result.success) {
        return next(
          new AppError(
            400,
            'Invalid query parameters',
            'VALIDATION_ERROR',
            formatIssues(result.error.issues)
          )
        );
      }
      // Express 5 exposes req.query as a read-only getter, so store parsed query on req.validated
      validated.query = result.data;
    }

    req.validated = { ...(req.validated || {}), ...validated };
    return next();
  };
}

function formatIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
}
