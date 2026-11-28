import { afterAll, describe, expect, it } from 'vitest';
import { closePool, query } from '../src/config/db';
import { ACCOUNTS, DEMO_PASSWORD, signIn } from './helpers';

afterAll(async () => {
  await closePool();
});

describe('dashboards (§6.8)', () => {
  it('gives each role its own endpoint and refuses the others', async () => {
    const paths = {
      admin: '/api/dashboard/admin',
      staff: '/api/dashboard/staff',
      manager: '/api/dashboard/manager',
      supplier: '/api/dashboard/supplier',
    } as const;

    const sessions = {
      admin: await signIn(ACCOUNTS.admin),
      staff: await signIn(ACCOUNTS.staff),
      manager: await signIn(ACCOUNTS.manager),
      supplier: await signIn(ACCOUNTS.supplierHarbourline),
    };

    for (const [role, agent] of Object.entries(sessions)) {
      for (const [target, path] of Object.entries(paths)) {
        const response = await agent.get(path);
        expect(response.status, `${role} → ${target}`).toBe(role === target ? 200 : 403);
      }
    }
  });

  it('admin: counts, orders by status and five recent movements (S2)', async () => {
    const agent = await signIn(ACCOUNTS.admin);
    const { body } = await agent.get('/api/dashboard/admin');

    expect(body.users_total).toBe(7);
    expect(body.total_products).toBe(40);
    expect(body.active_suppliers).toBe(5);
    expect(body.low_stock_count).toBe(8);
    expect(body.recent_movements).toHaveLength(5);
    const statuses = body.orders_by_status.map((s: { status: string }) => s.status);
    expect(statuses).toContain('pending_approval');
    expect(body.users_by_role.find((r: { role: string }) => r.role === 'staff').count).toBe(2);
  });

  it('staff: "my drafts" counts only this user\'s drafts (S6)', async () => {
    const jordan = await signIn(ACCOUNTS.staff);
    const hana = await signIn(ACCOUNTS.staff2);

    const jordanBoard = await jordan.get('/api/dashboard/staff');
    const hanaBoard = await hana.get('/api/dashboard/staff');

    // Both seeded drafts belong to Jordan.
    expect(jordanBoard.body.my_drafts).toBe(2);
    expect(hanaBoard.body.my_drafts).toBe(0);
    // Everything else is system-wide and therefore identical.
    expect(jordanBoard.body.low_stock_count).toBe(hanaBoard.body.low_stock_count);
    expect(jordanBoard.body.recent_movements).toHaveLength(5);
  });

  it('manager: approvals queue, inventory value and the movement trend (S19)', async () => {
    const agent = await signIn(ACCOUNTS.manager);
    const { body } = await agent.get('/api/dashboard/manager');

    expect(body.pending_approval).toBe(2);
    expect(body.pending_orders).toHaveLength(2);
    for (const order of body.pending_orders) expect(order.status).toBe('pending_approval');

    expect(body.inventory_value).toBeGreaterThan(0);
    expect(body.spend_by_supplier.length).toBeGreaterThan(0);
    expect(body.movement_trend.length).toBeGreaterThan(0);
    for (const point of body.movement_trend) {
      expect(point.in_qty).toBeGreaterThanOrEqual(0);
      expect(point.out_qty).toBeGreaterThanOrEqual(0);
    }
  });

  it('supplier: counts only their own company (BR11)', async () => {
    const agent = await signIn(ACCOUNTS.supplierHarbourline);
    const { body } = await agent.get('/api/dashboard/supplier');

    expect(body.new_orders).toBeGreaterThanOrEqual(0);
    expect(body.recent_orders.length).toBeGreaterThan(0);
    for (const order of body.recent_orders) {
      expect(order.supplier_id).toBe(1);
      expect(['draft', 'pending_approval', 'rejected']).not.toContain(order.status);
    }
  });
});

describe('reports (§6.9)', () => {
  it('is closed to staff and suppliers', async () => {
    for (const email of [ACCOUNTS.staff, ACCOUNTS.supplierHarbourline]) {
      const agent = await signIn(email);
      expect((await agent.get('/api/reports/stock-levels')).status, email).toBe(403);
    }
  });

  it('returns all four reports with columns, rows and a chart', async () => {
    const agent = await signIn(ACCOUNTS.manager);

    for (const type of ['stock-levels', 'low-stock', 'stock-movements', 'purchase-orders']) {
      const { status, body } = await agent.get(`/api/reports/${type}`);
      expect(status, type).toBe(200);
      expect(body.report.type, type).toBe(type);
      expect(body.report.columns.length, type).toBeGreaterThan(0);
      expect(body.report.rows.length, type).toBeGreaterThan(0);
      expect(body.report.chart.points.length, type).toBeGreaterThan(0);
      expect(body.report.summary, type).toEqual(expect.any(String));
    }
  });

  it('applies the report-specific filters', async () => {
    const agent = await signIn(ACCOUNTS.admin);

    const oneSupplier = await agent.get('/api/reports/stock-levels?supplier_id=1');
    expect(oneSupplier.body.report.rows).toHaveLength(8);

    const lowForSupplier = await agent.get('/api/reports/low-stock?supplier_id=1');
    for (const row of lowForSupplier.body.report.rows) {
      expect(row.supplier).toBe('Harbourline Beverages');
    }

    const receipts = await agent.get('/api/reports/stock-movements?reason=po_receipt');
    for (const row of receipts.body.report.rows) expect(row.reason).toBe('po_receipt');

    const received = await agent.get('/api/reports/purchase-orders?status=received');
    for (const row of received.body.report.rows) expect(row.status).toBe('received');
  });

  it('exports CSV with the right filename and quoting', async () => {
    const agent = await signIn(ACCOUNTS.manager);
    const response = await agent.get('/api/reports/low-stock?format=csv');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toMatch(
      /attachment; filename="smartstock-low-stock-\d{4}-\d{2}-\d{2}\.csv"/
    );

    const lines = response.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toBe(
      '"Product","SKU","Supplier","In stock","Min level","Shortfall","Suggested order"'
    );
    expect(lines).toHaveLength(9); // header + eight low products
    for (const line of lines) expect(line.startsWith('"')).toBe(true);
  });

  it('neutralises a leading = so Excel cannot treat a cell as a formula', async () => {
    const admin = await signIn(ACCOUNTS.admin);
    const created = await admin.post('/api/categories').send({ name: '=CMD|calc', description: '' });
    expect(created.status).toBe(201);

    const staff = await signIn(ACCOUNTS.staff);
    const product = await staff.post('/api/products').send({
      sku: `CSV-${Math.floor(Math.random() * 100000)}`,
      name: 'CSV injection probe',
      description: '',
      category_id: created.body.category.id,
      supplier_id: 1,
      unit: 'pcs',
      unit_price: 1,
      opening_quantity: 0,
      min_stock_level: 0,
      status: 'active',
    });

    const csv = await admin.get('/api/reports/stock-levels?format=csv');
    expect(csv.text).toContain(`"'=CMD|calc"`);

    await query('DELETE FROM products WHERE id = $1', [product.body.product.id]);
    await admin.delete(`/api/categories/${created.body.category.id}`);
  });
});

describe('user management (§6.2)', () => {
  it('is administrator-only', async () => {
    for (const email of [ACCOUNTS.staff, ACCOUNTS.manager, ACCOUNTS.supplierHarbourline]) {
      const agent = await signIn(email);
      expect((await agent.get('/api/users')).status, email).toBe(403);
    }
  });

  it('lists, searches and filters the seven accounts', async () => {
    const agent = await signIn(ACCOUNTS.admin);

    const all = await agent.get('/api/users?limit=50');
    expect(all.body.total).toBe(7);

    const suppliers = await agent.get('/api/users?role=supplier');
    expect(suppliers.body.total).toBe(3);
    for (const user of suppliers.body.rows) expect(user.supplier_name).toBeTruthy();

    const inactive = await agent.get('/api/users?status=inactive');
    expect(inactive.body.total).toBe(1);
    expect(inactive.body.rows[0].email).toBe(ACCOUNTS.supplierInactive);

    const search = await agent.get('/api/users?search=hana');
    expect(search.body.rows[0].email).toBe(ACCOUNTS.staff2);
  });

  it('BR18 — a supplier user needs a company, and nobody else may have one', async () => {
    const agent = await signIn(ACCOUNTS.admin);

    const supplierWithout = await agent.post('/api/users').send({
      name: 'Bad Supplier',
      email: `bad-${Date.now()}@example.com`,
      role: 'supplier',
      supplier_id: null,
      status: 'active',
      password: 'password123',
      confirm_password: 'password123',
    });
    expect(supplierWithout.status).toBe(400);
    expect(supplierWithout.body.fields.supplier_id).toBeTruthy();

    const staffWith = await agent.post('/api/users').send({
      name: 'Bad Staff',
      email: `bad2-${Date.now()}@example.com`,
      role: 'staff',
      supplier_id: 1,
      status: 'active',
      password: 'password123',
      confirm_password: 'password123',
    });
    expect(staffWith.status).toBe(400);
    expect(staffWith.body.fields.supplier_id).toBeTruthy();
  });

  it('creates, edits, resets a password and deactivates — never deletes (BR10)', async () => {
    const agent = await signIn(ACCOUNTS.admin);
    const email = `temp-${Date.now()}@smartstock.io`;

    const created = await agent.post('/api/users').send({
      name: 'Temporary Staff',
      email,
      role: 'staff',
      supplier_id: null,
      status: 'active',
      password: 'password123',
      confirm_password: 'password123',
    });
    expect(created.status).toBe(201);
    const id = created.body.user.id;

    // The new account can sign in immediately.
    await signIn(email, 'password123');

    const edited = await agent
      .put(`/api/users/${id}`)
      .send({ name: 'Renamed Staff', email, role: 'manager', supplier_id: null, status: 'active' });
    expect(edited.status).toBe(200);
    expect(edited.body.user.role).toBe('manager');

    const reset = await agent
      .post(`/api/users/${id}/reset-password`)
      .send({ new_password: 'brand-new-password' });
    expect(reset.status).toBe(200);
    await signIn(email, 'brand-new-password');

    const off = await agent.patch(`/api/users/${id}/status`).send({ status: 'inactive' });
    expect(off.body.user.status).toBe('inactive');

    // BR19 — a deactivated account can no longer sign in.
    await expect(signIn(email, 'brand-new-password')).rejects.toThrow();

    expect((await agent.delete(`/api/users/${id}`)).status).toBe(404);
    await query('DELETE FROM users WHERE id = $1', [id]);
  });

  it('refuses a duplicate email and a mismatched confirmation (§9)', async () => {
    const agent = await signIn(ACCOUNTS.admin);

    const duplicate = await agent.post('/api/users').send({
      name: 'Clash',
      email: ACCOUNTS.admin,
      role: 'staff',
      supplier_id: null,
      status: 'active',
      password: 'password123',
      confirm_password: 'password123',
    });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.fields.email).toBeTruthy();

    const mismatch = await agent.post('/api/users').send({
      name: 'Mismatch',
      email: `mismatch-${Date.now()}@example.com`,
      role: 'staff',
      supplier_id: null,
      status: 'active',
      password: 'password123',
      confirm_password: 'something-else',
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.fields.confirm_password).toBeTruthy();
  });

  it('will not let an administrator deactivate their own account (§6.2)', async () => {
    const agent = await signIn(ACCOUNTS.admin);
    const me = await agent.get('/api/auth/me');
    const id = me.body.user.id;

    const response = await agent.patch(`/api/users/${id}/status`).send({ status: 'inactive' });
    expect(response.status).toBe(403);
    expect(response.body.error).toContain('your own account');

    // Still able to sign in.
    await signIn(ACCOUNTS.admin, DEMO_PASSWORD);
  });
});

describe('settings (§6.10)', () => {
  it('lets an administrator change them and refuses everyone else', async () => {
    const admin = await signIn(ACCOUNTS.admin);
    const staff = await signIn(ACCOUNTS.staff);

    const original = (await admin.get('/api/settings')).body.settings;

    expect(
      (await staff.put('/api/settings').send({ ...original, company_name: 'Hacked' })).status
    ).toBe(403);

    const updated = await admin
      .put('/api/settings')
      .send({ ...original, company_name: 'SmartStock Test Co', default_min_stock_level: 15 });
    expect(updated.status).toBe(200);
    expect(updated.body.settings.company_name).toBe('SmartStock Test Co');
    expect(updated.body.settings.default_min_stock_level).toBe(15);

    // Put it back.
    await admin.put('/api/settings').send(original);
    expect((await admin.get('/api/settings')).body.settings.company_name).toBe(
      original.company_name
    );
  });

  it('validates the PO prefix and the minimum level', async () => {
    const admin = await signIn(ACCOUNTS.admin);
    const original = (await admin.get('/api/settings')).body.settings;

    const response = await admin
      .put('/api/settings')
      .send({ ...original, po_number_prefix: 'bad prefix!', default_min_stock_level: -4 });

    expect(response.status).toBe(400);
    expect(response.body.fields.po_number_prefix).toBeTruthy();
    expect(response.body.fields.default_min_stock_level).toBeTruthy();
  });
});
