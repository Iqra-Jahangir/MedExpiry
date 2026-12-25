import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';

/** Every error leaves the API in the same shape: { statusCode, message, errors?, path, timestamp } */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private logger = new Logger('Exceptions');
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string = 'Something went wrong on our side. Please try again.';
    let errors: string[] | undefined;
    let extra: Record<string, any> = {};
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body: any = exception.getResponse();
      if (typeof body === 'string') message = body;
      else if (Array.isArray(body.message)) { message = 'Please check the highlighted fields.'; errors = body.message; }
      else {
        message = body.message ?? exception.message;
        // Structured extras a dialog needs (e.g. safety warnings on a 409) pass through.
        for (const k of ['code', 'warnings', 'source', 'disclaimer', 'person']) if (body[k] !== undefined) extra[k] = body[k];
      }
    } else {
      this.logger.error((exception as Error)?.stack ?? String(exception));
    }
    res.status(status).json({ statusCode: status, message, errors, ...extra, path: req.url, timestamp: new Date().toISOString() });
  }
}
