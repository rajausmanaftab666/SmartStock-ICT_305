import { afterAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { closePool } from '../src/config/db';
import { app } from './helpers';

afterAll(async () => {
  await closePool();
});

describe('GET /api/health', () => {
  it('reports the database is reachable, without a session', async () => {
    const response = await supertest(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('issues no session cookie, so a scheduled check cannot fill the session table', async () => {
    const response = await supertest(app).get('/api/health');

    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('leaks nothing about the deployment', async () => {
    const response = await supertest(app).get('/api/health');

    // Whatever else changes here, this endpoint is public, so it must never
    // start reporting a version, a host or a connection string.
    expect(Object.keys(response.body).sort()).toEqual(['database', 'status']);
    expect(JSON.stringify(response.body)).not.toMatch(/postgres|supabase|password|@/i);
  });

  it('is still a 404 for an unknown api path', async () => {
    const response = await supertest(app).get('/api/health/nope');

    expect(response.status).toBe(404);
  });
});
