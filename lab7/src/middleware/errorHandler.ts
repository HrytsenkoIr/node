import { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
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

function mongooseToFields(err: mongoose.Error.ValidationError): Record<string, string> {
  return Object.fromEntries(Object.entries(err.errors).map(([field, error]) => [field, error.message]));
}

function isDuplicateKey(err: unknown): err is mongoose.mongo.MongoServerError {
  return err instanceof mongoose.mongo.MongoServerError && err.code === 11000;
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
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: 'INVALID_ID', message: 'Некоректний ідентифікатор вершини' });
    return;
  }
  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({ error: 'DB_VALIDATION_ERROR', fields: mongooseToFields(err) });
    return;
  }
  if (isDuplicateKey(err)) {
    if (err['keyPattern']?.email) {
      res.status(409).json({ message: 'Цю електронну адресу вже зареєстровано' });
      return;
    }
    res.status(409).json({ error: 'DUPLICATE_KEY', fields: err['keyValue'] });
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
