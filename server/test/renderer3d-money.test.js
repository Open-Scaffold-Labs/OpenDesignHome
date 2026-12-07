import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers/app.js';

let ctx;
before(async () => {
  ctx = await startApp();
  const { pg, call } = ctx;
  // These columns are read by the renderer routes; add them here so the money handling is exercised.
  await pg.exec(`
    ALTER TABLE oia_tear_sheets
      ADD COLUMN "productName" TEXT, ADD COLUMN "productSku" TEXT, ADD COLUMN category TEXT, ADD COLUMN subcategory TEXT,
      ADD COLUMN description TEXT, ADD COLUMN dimensions JSONB, ADD COLUMN materials JSONB, ADD COLUMN finishes JSONB,
      ADD COLUMN trade_price_cents BIGINT, ADD COLUMN retail_price_cents BIGINT, ADD COLUMN "leadTimeWeeks" INTEGER,
      ADD COLUMN "imageUrls" JSONB, ADD COLUMN "tearSheetData" JSONB, ADD COLUMN collection TEXT;
    ALTER TABLE oia_project_tear_sheets ADD COLUMN room TEXT, ADD COLUMN quantity INTEGER, ADD COLUMN notes TEXT;
  `);
  const project = (await call('alice', 'POST', '/api/room-planner/projects', { name: 'Renderer project' })).body;
  await pg.exec(`
    INSERT INTO oia_tear_sheets (id, org_id, name, owner_user_id, "productName", trade_price_cents, retail_price_cents)
      VALUES (900, 1, 'sheet', 101, 'Walnut Table', 123456, 99);
    INSERT INTO oia_project_tear_sheets (org_id, "projectId", "tearSheetId", room, quantity)
      VALUES (1, ${project.id}, 900, 'Dining', 2);
  `);
  ctx.projectId = project.id;
});
after(async () => { await ctx?.close(); await ctx?.pg.close(); });

test('renderer project queries return dollar prices derived from the cents columns', async () => {
  const { call, projectId } = ctx;
  const list = await call('alice', 'GET', `/api/renderer3d/project/${projectId}/products`);
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].tradePrice, '1234.56');
  assert.equal(list.body.data[0].retailPrice, '0.99');
  assert.equal(list.body.data[0].productName, 'Walnut Table');

  const byRoom = await call('alice', 'GET', `/api/renderer3d/project/${projectId}/products-by-room`);
  assert.equal(byRoom.status, 200, JSON.stringify(byRoom.body));
  assert.equal(byRoom.body.data[0].room, 'Dining');
  assert.equal(Number(byRoom.body.data[0].products[0].tradePrice), 1234.56);
  assert.equal(Number(byRoom.body.data[0].products[0].retailPrice), 0.99);
});

test('renderer project queries stay scoped to the owner and tenant', async () => {
  const { call, projectId } = ctx;
  assert.deepEqual((await call('bob', 'GET', `/api/renderer3d/project/${projectId}/products`)).body.data, []);
  assert.deepEqual((await call('amy', 'GET', `/api/renderer3d/project/${projectId}/products`)).body.data, []);
  assert.deepEqual((await call('amy', 'GET', `/api/renderer3d/project/${projectId}/products-by-room`)).body.data, []);
});
