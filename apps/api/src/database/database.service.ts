import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import sql from 'mssql';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';
import { toMssqlConfig } from './mssql-config.js';

export { sql };

export interface ProcedureParam {
  name: string;
  /** e.g. sql.Int, sql.NVarChar(200) */
  type: sql.ISqlType | (() => sql.ISqlType);
  value: unknown;
}

const PROCEDURE_NAME = /^usp_[a-z0-9_]+$/;
const PARAM_NAME = /^[a-z_][a-z0-9_]*$/i;

/**
 * The only way application code reaches SQL Server. By design it exposes
 * stored procedure calls with typed parameters and nothing else: no raw
 * queries, so SQL injection through string concatenation is impossible here.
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

  /** Execute `dbo.<name>` and return its first result set. */
  async callProcedure<T>(name: string, params: ProcedureParam[] = []): Promise<T[]> {
    if (!PROCEDURE_NAME.test(name)) {
      throw new Error(`Invalid stored procedure name "${name}"`);
    }
    if (!this.pool) throw new Error('Database pool is not connected');

    const request = this.pool.request();
    for (const param of params) {
      if (!PARAM_NAME.test(param.name)) {
        throw new Error(`Invalid parameter name "${param.name}"`);
      }
      request.input(param.name, param.type, param.value);
    }
    const result = await request.execute<T>(`dbo.${name}`);
    return result.recordset ?? [];
  }
}
