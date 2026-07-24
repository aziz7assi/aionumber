import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Logger,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const CONNECT_RETRY_ATTEMPTS = 5;
const CONNECT_RETRY_DELAY_MS = 2000;

// Prisma error codes that indicate the connection itself dropped, rather
// than a query/data problem — worth a reconnect + single retry instead of
// failing the request outright. Relevant on cPanel-style shared hosting,
// where MySQL commonly kills idle connections (wait_timeout) between requests.
const CONNECTION_ERROR_CODES = new Set([
  'P1001', // Can't reach database server
  'P1002', // Database server was reached but timed out
  'P1008', // Operations timed out
  'P1017', // Server has closed the connection
]);

const CONNECTION_ERROR_MESSAGE_PATTERNS = [
  /server has gone away/i,
  /connection is closed/i,
  /econnreset/i,
  /can't reach database server/i,
  /connection.*lost/i,
];

function isTransientConnectionError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return CONNECTION_ERROR_CODES.has(error.code);
  }
  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError
  ) {
    return true;
  }
  if (error instanceof Error) {
    return CONNECTION_ERROR_MESSAGE_PATTERNS.some((pattern) =>
      pattern.test(error.message),
    );
  }
  return false;
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.connectWithRetry();
    this.registerReconnectMiddleware();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  private async connectWithRetry(attempt = 1): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('Connected to database');
    } catch (error) {
      if (attempt >= CONNECT_RETRY_ATTEMPTS) {
        this.logger.error(
          `Failed to connect to database after ${attempt} attempt(s), giving up`,
        );
        throw error;
      }
      this.logger.warn(
        `Database connection attempt ${attempt} failed (${(error as Error).message}) — retrying in ${CONNECT_RETRY_DELAY_MS}ms...`,
      );
      await new Promise((resolve) =>
        setTimeout(resolve, CONNECT_RETRY_DELAY_MS),
      );
      await this.connectWithRetry(attempt + 1);
    }
  }

  /**
   * Retries a query exactly once, after forcing a reconnect, if it failed
   * due to a dropped/stale connection rather than an application error.
   * `$use` is deprecated in favor of client extensions, but is kept here
   * deliberately: PrismaService is injected as a class instance throughout
   * the app (including as `Prisma.TransactionClient | PrismaService` in
   * numbers/wallets services), and `$extends` returns a differently-typed
   * client that doesn't drop into that existing shape without a broader
   * refactor. Revisit if/when `$use` is removed in a future Prisma major.
   */
  private registerReconnectMiddleware() {
    this.$use(async (params, next) => {
      try {
        return await next(params);
      } catch (error) {
        if (!isTransientConnectionError(error)) {
          throw error;
        }
        this.logger.warn(
          `Transient DB connection error on ${params.model ?? ''}.${params.action} — reconnecting and retrying once`,
        );
        await this.$disconnect();
        await this.$connect();
        return next(params);
      }
    });
  }
}
