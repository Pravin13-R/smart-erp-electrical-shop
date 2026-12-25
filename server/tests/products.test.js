import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.COOKIE_NAME = 'smart_erp_test_token';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_erp_test_p2';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Product } = await import('../src/models/Product.js');
const { StockMovement } = await import('../src/models/StockMovement.js');

const app = createApp();

async function loginAs(email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('Phase 2: Products, Low-Stock Alerts & Stock Movements', () => {
  before(async () => {
    await connectDB(process.env.MONGODB_URI);
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDB();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      StockMovement.deleteMany({}),
    ]);

    await User.create([
      {
        name: 'Admin',
        email: 'admin@test.local',
        passwordHash: await User.hashPassword('AdminPass@123'),
        role: 'admin',
      },
      {
        name: 'Manager',
        email: 'manager@test.local',
        passwordHash: await User.hashPassword('ManagerPass@123'),
        role: 'manager',
      },
      {
        name: 'Staff',
        email: 'staff@test.local',
        passwordHash: await User.hashPassword('StaffPass@123'),
        role: 'staff',
      },
    ]);
  });

  it('requires auth and enforces role restrictions server-side', async () => {
    assert.equal((await request(app).get('/api/products')).status, 401);
    assert.equal((await request(app).get('/api/stock-movements')).status, 401);

    const manager = await loginAs('manager@test.local', 'ManagerPass@123');
    const created = await manager.post('/api/products').send({
      sku: 'TEST-MCB-16',
      name: 'Single Pole MCB 16A',
      category: 'MCB & Protection',
      unit: 'pcs',
      price: 250,
      quantity: 10,
      minStock: 5,
    });
    assert.equal(created.status, 201);
    const productId = created.body.product.id;

    // Staff can read products & movements, cannot mutate
    const staff = await loginAs('staff@test.local', 'StaffPass@123');
    assert.equal((await staff.get('/api/products')).status, 200);
    assert.equal((await staff.get('/api/products/alerts/low-stock')).status, 200);
    assert.equal((await staff.get('/api/stock-movements')).status, 200);
    assert.equal(
      (
        await staff.post('/api/products').send({
          sku: 'STAFF-X',
          name: 'Blocked Item',
          category: 'Other',
          unit: 'pcs',
          price: 10,
          quantity: 1,
          minStock: 1,
        })
      ).status,
      403
    );
    assert.equal((await staff.patch(`/api/products/${productId}`).send({ price: 1 })).status, 403);
    assert.equal(
      (
        await staff
          .post(`/api/products/${productId}/adjust-stock`)
          .send({ direction: 'out', amount: 1, note: 'Unauthorized' })
      ).status,
      403
    );
    assert.equal((await staff.delete(`/api/products/${productId}`)).status, 403);

    // Manager cannot deactivate (admin-only)
    assert.equal((await manager.delete(`/api/products/${productId}`)).status, 403);

    // Admin can deactivate
    const admin = await loginAs('admin@test.local', 'AdminPass@123');
    assert.equal((await admin.delete(`/api/products/${productId}`)).status, 200);
  });

  it('logs opening stock, validates inputs, and blocks direct quantity edits on PATCH', async () => {
    const manager = await loginAs('manager@test.local', 'ManagerPass@123');

    // Negative values rejected
    const badPrice = await manager.post('/api/products').send({
      sku: 'BAD-1',
      name: 'Invalid Price',
      category: 'Other',
      unit: 'pcs',
      price: -5,
      quantity: 10,
      minStock: 2,
    });
    assert.equal(badPrice.status, 400);

    const createRes = await manager.post('/api/products').send({
      sku: 'wir-15',
      name: 'Copper Wire 1.5mm',
      brand: 'Polycab',
      category: 'Wires & Cables',
      unit: 'coil',
      price: 1650.5,
      quantity: 8,
      minStock: 10,
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.product.sku, 'WIR-15');
    assert.equal(createRes.body.product.isLowStock, true);
    const id = createRes.body.product.id;

    // Duplicate SKU rejected
    const dupRes = await manager.post('/api/products').send({
      sku: 'WIR-15',
      name: 'Dup Wire',
      category: 'Wires & Cables',
      unit: 'coil',
      price: 100,
      quantity: 1,
      minStock: 1,
    });
    assert.equal(dupRes.status, 409);

    // Direct quantity edit blocked on PATCH
    const patchQty = await manager.patch(`/api/products/${id}`).send({ quantity: 999 });
    assert.equal(patchQty.status, 400);

    // Opening stock movement recorded
    const movRes = await manager.get(`/api/stock-movements?productId=${id}`);
    assert.equal(movRes.status, 200);
    assert.equal(movRes.body.movements.length, 1);
    assert.equal(movRes.body.movements[0].type, 'opening_stock');
    assert.equal(movRes.body.movements[0].changeQty, 8);
    assert.equal(movRes.body.movements[0].previousQty, 0);
    assert.equal(movRes.body.movements[0].newQty, 8);

    // Low-stock alert includes it
    const alertRes = await manager.get('/api/products/alerts/low-stock');
    assert.equal(alertRes.status, 200);
    assert.equal(alertRes.body.count, 1);
    assert.equal(alertRes.body.products[0].sku, 'WIR-15');
  });

  it('prevents stock from going below zero even with concurrent deductions', async () => {
    const manager = await loginAs('manager@test.local', 'ManagerPass@123');
    const createRes = await manager.post('/api/products').send({
      sku: 'CONC-1',
      name: 'Ceiling Fan 1200mm',
      category: 'Fans & Appliances',
      unit: 'pcs',
      price: 2400,
      quantity: 5,
      minStock: 2,
    });
    const id = createRes.body.product.id;

    // Fire two simultaneous stock-out requests of 4 units each (only 5 available)
    const [resA, resB] = await Promise.all([
      manager
        .post(`/api/products/${id}/adjust-stock`)
        .send({ direction: 'out', amount: 4, note: 'Concurrent deduction A' }),
      manager
        .post(`/api/products/${id}/adjust-stock`)
        .send({ direction: 'out', amount: 4, note: 'Concurrent deduction B' }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const finalProduct = await Product.findById(id);
    assert.equal(finalProduct.quantity, 1);

    const movements = await StockMovement.find({ product: id }).sort({ createdAt: 1 });
    assert.equal(movements.length, 2); // opening_stock + 1 successful adjustment_out
    assert.equal(movements[1].type, 'adjustment_out');
    assert.equal(movements[1].previousQty, 5);
    assert.equal(movements[1].changeQty, -4);
    assert.equal(movements[1].newQty, 1);
  });
});
