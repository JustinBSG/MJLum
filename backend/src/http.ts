export type ErrorBody = { error: { code: string; message: string } };

export type HandlerResult = { status: number; body: unknown };

export function ok(body: Record<string, unknown>): HandlerResult {
  return { status: 200, body };
}

export function fail(status: number, code: string, message: string): HandlerResult {
  return { status, body: { error: { code, message } } };
}

export function notImplemented(name: string): HandlerResult {
  return fail(501, 'not_implemented', `${name} is not implemented.`);
}

export function invalid(message: string): HandlerResult {
  return fail(422, 'validation_error', message);
}
