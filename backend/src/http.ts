export type ErrorBody = { error: { code: string; message: string } };

export type HandlerResult = { status: number; body: ErrorBody };

export function notImplemented(name: string): HandlerResult {
  return { status: 501, body: { error: { code: 'not_implemented', message: `${name} is not implemented.` } } };
}

export function invalid(message: string): HandlerResult {
  return { status: 422, body: { error: { code: 'validation_error', message } } };
}
