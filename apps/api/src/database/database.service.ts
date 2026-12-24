import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import sql from 'mssql';
import { AppError } from '../common/app-error.js';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';
import { toMssqlConfig } from './mssql-config.js';

export type ProcedureParams = Record<string, string | number | boolean | Date | null>;

const PROCEDURE_NAME = /^usp_[A-Za-z0-9_]+$/;
const DEADLOCK = 1205;
const MAX_ATTEMPTS = 4;
const PARAM_NAME = /^[A-Za-z][A-Za-z0-9]*$/;

/** Procedures signal expected failures with THROW 50400..50409, '<CODE>'. */
function toAppError(error: unknown): unknown {
  if (error instanceof sql.RequestError && error.number !== undefined) {
    const status = error.number - 50_000;
    if ([400, 401, 403, 404, 409].includes(status)) return new AppError(status, error.message);
  }
  return error;
}

/**
 * The only way application code reaches SQL Server. By design it exposes
 * stored procedure calls with parameters and nothing else: no raw queries, so
 * SQL injection through string concatenation is impossible here.
 */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private pool: sql.ConnectionPool | undefined;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async onModuleInit(): Promise<void> {
    this.pool = await new sql.ConnectionPool(toMssqlConfig(this.env)).connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.close();
    this.pool = undefined;
  }

  /** Execute `dbo.<name>` and return every result set. Lists are passed as JSON strings. */
  async callMany(name: string, params: ProcedureParams = {}): Promise<unknown[][]> {
    if (!PROCEDURE_NAME.test(name)) throw new Error(`Invalid stored procedure name "${name}"`);
    if (!this.pool) throw new Error('Database pool is not connected');

    for (let attempt = 1; ; attempt += 1) {
      const request = this.pool.request();
      for (const [key, value] of Object.entries(params)) {
        if (!PARAM_NAME.test(key)) throw new Error(`Invalid parameter name "${key}"`);
        request.input(key, value);
      }
      try {
        const result = await request.execute(`dbo.${name}`);
        return result.recordsets as unknown as unknown[][];
      } catch (error) {
        // SQL Server rolled the whole procedure back, so running it again is safe.
        const deadlock = error instanceof sql.RequestError && error.number === DEADLOCK;
        if (deadlock && attempt < MAX_ATTEMPTS) continue;
        throw toAppError(error);
      }
    }
  }

  /** The first result set. */
  async call<T>(name: string, params: ProcedureParams = {}): Promise<T[]> {
    return ((await this.callMany(name, params))[0] ?? []) as T[];
  }

  /** The first row; an error if the procedure returned none. */
  async callOne<T>(name: string, params: ProcedureParams = {}): Promise<T> {
    const [row] = await this.call<T>(name, params);
    if (!row) throw new Error(`${name} returned no row`);
    return row;
  }
}
