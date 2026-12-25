import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.COOKIE_NAME = 'smart_erp_test_token';
process.env.MONGODB_URI =
  process.env.TEST_TX_MONGODB_URI ||
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27017/smart_erp_test_p3?replicaSet=rs0';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Product } = await import('../src/models/Product.js');
const { Sale } = await import('../src/models/Sale.js');
const { StockMovement } = await import('../src/models/StockMovement.js');

const app = createApp();

async function loginAs(email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('Phase 3: Transactional Sales & Concurrency', () => {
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
      StockMovement.deleteMany({}),
    ]);

    await User.create([
      {
        name: 'Staff Cashier',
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
  });

  it('requires auth and rejects client-supplied price or total fields', async () => {
    assert.equal((await request(app).get('/api/sales')).status, 401);

    const p = await Product.create({
      sku: 'TX-1',
      name: 'LED Bulb 9W',
      category: 'Lighting',
      unit: 'pcs',
      price: 100,
      quantity: 10,
      minStock: 2,
    });

    const staff = await loginAs('staff@test.local', 'StaffPass@123');
    const tampered = await staff.post('/api/sales').send({
      items: [{ productId: p._id.toString(), quantity: 2, unitPrice: 1 }],
      grandTotal: 2,
    });
    assert.equal(tampered.status, 400);
    assert.equal(tampered.body.code, 'VALIDATION_ERROR');
  });

  it('calculates totals on the server, consolidates duplicate lines, and logs movements', async () => {
    const [p1, p2] = await Product.create([
      {
        sku: 'WIR-15',
        name: 'Copper Wire 1.5mm',
        category: 'Wires & Cables',
        unit: 'coil',
        price: 1000,
        quantity: 20,
        minStock: 5,
      },
      {
        sku: 'MCB-16',
        name: 'MCB 16A',
        category: 'MCB & Protection',
        unit: 'pcs',
        price: 250,
        quantity: 15,
        minStock: 5,
      },
    ]);

    const staff = await loginAs('staff@test.local', 'StaffPass@123');
    const res = await staff.post('/api/sales').send({
      customerName: 'Vikram Electricals',
      items: [
        { productId: p1._id.toString(), quantity: 2 },
        { productId: p2._id.toString(), quantity: 3 },
        { productId: p2._id.toString(), quantity: 1 }, // duplicate line consolidated to 4
      ],
      discountAmount: 200,
      taxRate: 18,
      paymentMethod: 'upi',
    });

    assert.equal(res.status, 201);
    const sale = res.body.sale;
    // subtotal = 2*1000 + 4*250 = 3000; taxable = 2800; tax 18% = 504; grand = 3304
    assert.equal(sale.subtotal, 3000);
    assert.equal(sale.discountAmount, 200);
    assert.equal(sale.taxAmount, 504);
    assert.equal(sale.grandTotal, 3304);
    assert.equal(sale.items.length, 2);

    const updatedP1 = await Product.findById(p1._id);
    const updatedP2 = await Product.findById(p2._id);
    assert.equal(updatedP1.quantity, 18);
    assert.equal(updatedP2.quantity, 11);

    const movements = await StockMovement.find({ referenceId: sale.id, type: 'sale' });
    assert.equal(movements.length, 2);
  });

  it('rolls back entire transaction when any item in a multi-item sale lacks stock', async () => {
    const [p1, p2] = await Product.create([
      {
        sku: 'ROLL-A',
        name: 'Switch 6A',
        category: 'Switches & Sockets',
        unit: 'pcs',
        price: 50,
        quantity: 10,
        minStock: 2,
      },
      {
        sku: 'ROLL-B',
        name: 'Socket 16A',
        category: 'Switches & Sockets',
        unit: 'pcs',
        price: 150,
        quantity: 2,
        minStock: 2,
      },
    ]);

    const staff = await loginAs('staff@test.local', 'StaffPass@123');
    const res = await staff.post('/api/sales').send({
      items: [
        { productId: p1._id.toString(), quantity: 3 },
        { productId: p2._id.toString(), quantity: 5 }, // exceeds available 2
      ],
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'INSUFFICIENT_STOCK');

    // Verify ROLL-A was completely rolled back to 10!
    assert.equal((await Product.findById(p1._id)).quantity, 10);
    assert.equal((await Product.findById(p2._id)).quantity, 2);
    assert.equal(await Sale.countDocuments(), 0);
    assert.equal(await StockMovement.countDocuments({ type: 'sale' }), 0);
  });

  it('prevents stock from going below zero with two simultaneous sales', async () => {
    const p = await Product.create({
      sku: 'RACE-1',
      name: 'Ceiling Fan',
      category: 'Fans & Appliances',
      unit: 'pcs',
      price: 2500,
      quantity: 5,
      minStock: 2,
    });

    const staffA = await loginAs('staff@test.local', 'StaffPass@123');
    const staffB = await loginAs('manager@test.local', 'ManagerPass@123');

    const [resA, resB] = await Promise.all([
      staffA.post('/api/sales').send({
        customerName: 'Buyer A',
        items: [{ productId: p._id.toString(), quantity: 4 }],
      }),
      staffB.post('/api/sales').send({
        customerName: 'Buyer B',
        items: [{ productId: p._id.toString(), quantity: 4 }],
      }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const finalProduct = await Product.findById(p._id);
    assert.equal(finalProduct.quantity, 1);
    assert.equal(await Sale.countDocuments(), 1);
    assert.equal(await StockMovement.countDocuments({ product: p._id, type: 'sale' }), 1);
  });
});
