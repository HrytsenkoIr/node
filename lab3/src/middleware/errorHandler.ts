import { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, flattenError } from 'zod';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errorCode: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const routeNotFound: RequestHandler = (req, _res, next) => {
  next(new AppError(404, `Маршрут ${req.method} ${req.originalUrl} не існує`, 'ROUTE_NOT_FOUND'));
};

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof ZodError) {
    const { fieldErrors, formErrors } = flattenError(err);
    res.status(400).json({ error: 'VALIDATION_ERROR', fields: fieldErrors, messages: formErrors });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.errorCode, message: err.message });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'INVALID_JSON' });
    return;
  }
  if (err instanceof Error && 'type' in err && err.type === 'entity.too.large') {
    res.status(413).json({ error: 'PAYLOAD_TOO_LARGE' });
    return;
  }
  console.error('Internal server error', err instanceof Error ? err.name : 'UnknownError');
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Щось пішло не так на сервері' });
};
