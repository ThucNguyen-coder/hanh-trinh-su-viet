import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/session.js';
import { DatabaseService } from '../database/database.service.js';

export interface HealthResponse {
  status: 'ok';
  uptimeSeconds: number;
  database: { status: 'up'; schemaVersion: number | null };
}

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly db: DatabaseService) {}

  @Get()
  @ApiOkResponse({ description: 'API and database are reachable' })
  @ApiServiceUnavailableResponse({ description: 'Database is unreachable' })
  async check(): Promise<HealthResponse> {
    try {
      const [row] = await this.db.call<{ SchemaVersion: number | null }>('usp_Health_Check');
      return {
        status: 'ok',
        uptimeSeconds: Math.round(process.uptime()),
        database: { status: 'up', schemaVersion: row?.SchemaVersion ?? null },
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
