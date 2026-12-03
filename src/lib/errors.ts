export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(code: string, message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super('VALIDATION_ERROR', message, 400, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super('UNAUTHORIZED', message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access denied for this business resource') {
    super('FORBIDDEN', message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super('NOT_FOUND', message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super('CONFLICT', message, 409, details);
  }
}

export class PolicyBlockedError extends AppError {
  constructor(message: string, details?: unknown) {
    super('POLICY_BLOCKED', message, 403, details);
  }
}

export class IntegrationNotConfiguredError extends AppError {
  constructor(provider: string, missingVars: string[]) {
    super(
      'INTEGRATION_NOT_CONFIGURED',
      `${provider} is not configured. Missing required credentials: ${missingVars.join(', ')}`,
      503,
      { provider, missingVars },
    );
  }
}
