// Error type that carries an HTTP status code, so controllers can simply throw.
export class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}
