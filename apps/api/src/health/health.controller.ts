import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { DatabaseService } from '../database/database.service.js';

export interface HealthResponse {
  status: 'ok';
  uptimeSeconds: number;
  database: { status: 'up'; schemaVersion: number | null };
}

interface HealthCheckRow {
  ok: boolean;
  db_time_utc: Date;
  schema_version: number | null;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly db: DatabaseService) {}

  @Get()
  @ApiOkResponse({ description: 'API and database are reachable' })
  @ApiServiceUnavailableResponse({ description: 'Database is unreachable' })
  async check(): Promise<HealthResponse> {
    try {
      const [row] = await this.db.callProcedure<HealthCheckRow>('usp_health_check');
      return {
        status: 'ok',
        uptimeSeconds: Math.round(process.uptime()),
        database: { status: 'up', schemaVersion: row?.schema_version ?? null },
      };
    } catch (error) {
      // Log the real cause server-side; never leak connection details to clients.
      this.logger.error(
        'Database health check failed',
        error instanceof Error ? error.stack : error,
      );
      throw new ServiceUnavailableException({ status: 'error', database: { status: 'down' } });
    }
  }
}
