import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DatabaseService } from '../src/database/database.service.js';
import { fakeEnv } from './test-env.js';

/** Stands in for SQL Server so this suite runs anywhere. */
class FakeDatabase {
  failing = false;
  calls: string[] = [];
  async callProcedure(name: string) {
    this.calls.push(name);
    if (this.failing) throw new Error('connect ECONNREFUSED 127.0.0.1:1433');
    return [{ ok: true, db_time_utc: new Date(), schema_version: 1 }];
  }
}

describe('GET /api/v1/health (e2e)', () => {
  let app: INestApplication;
  const db = new FakeDatabase();

  beforeAll(async () => {
    const env = fakeEnv();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(env)] })
      .overrideProvider(DatabaseService)
      .useValue(db)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, env);
    await app.init();
  });

  beforeEach(() => {
    db.failing = false;
    db.calls = [];
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports ok and the schema version via usp_health_check', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: { status: 'up', schemaVersion: 1 } });
    expect(db.calls).toEqual(['usp_health_check']);
  });

  it('returns 503 without leaking connection details when the database is down', async () => {
    db.failing = true;
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(503);
    expect(res.body).toEqual({ status: 'error', database: { status: 'down' } });
    expect(JSON.stringify(res.body)).not.toContain('1433');
  });

  it('does not serve routes without the prefix', async () => {
    await request(app.getHttpServer()).get('/health').expect(404);
  });

  it('serves the Swagger document', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    expect(res.body.paths).toHaveProperty('/api/v1/health');
  });
});
