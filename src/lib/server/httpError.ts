export interface HttpErrorOptions {
  code?: string;
  retryAfterSeconds?: number;
  headers?: Record<string, string>;
}

export class HttpError extends Error {
  readonly code?: string;
  readonly retryAfterSeconds?: number;
  readonly headers?: Record<string, string>;

  constructor(public status: number, message: string, options: HttpErrorOptions = {}) {
    super(message);
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.headers = options.headers;
  }
}
