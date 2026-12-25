import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.COOKIE_NAME = 'smart_erp_test_token';
process.env.GEMINI_API_KEY = ''; // Explicitly test no-key fallback mode
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_erp_test_p56';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Product } = await import('../src/models/Product.js');
const { Sale } = await import('../src/models/Sale.js');
const { Supplier } = await import('../src/models/Supplier.js');
const { PurchaseOrder } = await import('../src/models/PurchaseOrder.js');

const app = createApp();

async function loginAs(email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('Phases 5 & 6: Dashboard Analytics & Read-Only AI', () => {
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
      Sale.deleteMany({}),
      Supplier.deleteMany({}),
      PurchaseOrder.deleteMany({}),
    ]);

    const [, manager] = await User.create([
      {
        name: 'Staff',
        email: 'staff@test.local',
        passwordHash: await User.hashPassword('StaffPass@123'),
        role: 'staff',
      },
      {
        name: 'Manager',
        email: 'manager@test.local',
        passwordHash: await User.hashPassword('ManagerPass@123'),
        role: 'manager',
      },
    ]);

    const [fast, slow] = await Product.create([
      {
        sku: 'FAST-1',
        name: 'LED Bulb 9W',
        category: 'Lighting',
        unit: 'pcs',
        price: 100,
        quantity: 2,
        minStock: 10,
      },
      {
        sku: 'SLOW-1',
        name: 'Heavy Conduit',
        category: 'Conduits & Fittings',
        unit: 'length',
        price: 200,
        quantity: 50,
        minStock: 5,
      },
    ]);

    await Sale.create({
      invoiceNumber: 'INV-DASH-1',
      customerName: 'Test Buyer',
      items: [
        {
          product: fast._id,
          sku: fast.sku,
          name: fast.name,
          unit: fast.unit,
          unitPrice: 100,
          quantity: 7,
          lineTotal: 700,
        },
      ],
      subtotal: 700,
      discountAmount: 0,
      taxRate: 18,
      taxAmount: 126,
      grandTotal: 826,
      paymentMethod: 'cash',
      createdBy: manager._id,
    });

    const sup = await Supplier.create({ name: 'Test Sup', phone: '9000011111' });
    await PurchaseOrder.create({
      poNumber: 'PO-DASH-1',
      supplier: sup._id,
      items: [
        {
          product: fast._id,
          sku: fast.sku,
          name: fast.name,
          unit: fast.unit,
          quantity: 20,
          unitCost: 70,
          lineTotal: 1400,
        },
      ],
      totalAmount: 1400,
      status: 'pending',
      createdBy: manager._id,
    });
  });

  it('computes accurate dashboard metrics from live data', async () => {
    const staff = await loginAs('staff@test.local', 'StaffPass@123');
    const res = await staff.get('/api/dashboard');
    assert.equal(res.status, 200);

    assert.equal(res.body.todaySales.revenue, 826);
    assert.equal(res.body.todaySales.count, 1);
    assert.equal(res.body.monthSales.revenue, 826);
    assert.equal(res.body.bestSellers[0].sku, 'FAST-1');
    assert.equal(res.body.bestSellers[0].unitsSold, 7);
    assert.equal(res.body.slowSellers[0].sku, 'SLOW-1');
    assert.equal(res.body.slowSellers[0].unitsSold, 0);
    assert.equal(res.body.lowStock.length, 1);
    assert.equal(res.body.lowStock[0].sku, 'FAST-1');
    assert.equal(res.body.pendingOrders.pendingCount, 1);
    assert.equal(res.body.pendingOrders.totalPendingValue, 1400);
    assert.equal(res.body.last7DaysSales.length, 7);
  });

  it('restricts AI endpoints to admin/manager and works read-only without a Gemini key', async () => {
    const staff = await loginAs('staff@test.local', 'StaffPass@123');
    assert.equal((await staff.get('/api/ai/status')).status, 403);
    assert.equal((await staff.post('/api/ai/weekly-summary')).status, 403);

    const manager = await loginAs('manager@test.local', 'ManagerPass@123');
    const statusRes = await manager.get('/api/ai/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.configured, false);
    assert.equal(statusRes.body.readOnly, true);

    const beforeProducts = await Product.countDocuments();
    const beforeSales = await Sale.countDocuments();

    const reorderRes = await manager.post('/api/ai/reorder-explanation');
    assert.equal(reorderRes.status, 200);
    assert.equal(reorderRes.body.mode, 'fallback');
    assert.match(reorderRes.body.explanation, /FAST-1/);

    const weeklyRes = await manager.post('/api/ai/weekly-summary');
    assert.equal(weeklyRes.status, 200);
    assert.equal(weeklyRes.body.mode, 'fallback');
    assert.match(weeklyRes.body.explanation, /826/);

    const askRes = await manager
      .post('/api/ai/ask')
      .send({ question: 'Which items are best selling?' });
    assert.equal(askRes.status, 200);
    assert.equal(askRes.body.mode, 'fallback');
    assert.match(askRes.body.explanation, /LED Bulb 9W/);

    // Strictly read-only: no data changed
    assert.equal(await Product.countDocuments(), beforeProducts);
    assert.equal(await Sale.countDocuments(), beforeSales);
  });
});
