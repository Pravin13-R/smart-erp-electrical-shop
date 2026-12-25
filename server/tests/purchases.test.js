import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.COOKIE_NAME = 'smart_erp_test_token';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_erp_test_p4';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Product } = await import('../src/models/Product.js');
const { Supplier } = await import('../src/models/Supplier.js');
const { PurchaseOrder } = await import('../src/models/PurchaseOrder.js');
const { StockMovement } = await import('../src/models/StockMovement.js');

const app = createApp();

async function loginAs(email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('Phase 4: Suppliers & Purchase Orders', () => {
  let hasReplicaSet = false;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    hasReplicaSet = Boolean(hello.setName);
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDB();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Supplier.deleteMany({}),
      PurchaseOrder.deleteMany({}),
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

  it('blocks staff from accessing suppliers and purchase orders server-side', async () => {
    const staff = await loginAs('staff@test.local', 'StaffPass@123');
    assert.equal((await staff.get('/api/suppliers')).status, 403);
    assert.equal((await staff.get('/api/purchase-orders')).status, 403);
    assert.equal(
      (await staff.post('/api/suppliers').send({ name: 'X', phone: '123456' })).status,
      403
    );
  });

  it('enforces pending -> approved lifecycle and calculates totals on the server', async () => {
    const manager = await loginAs('manager@test.local', 'ManagerPass@123');
    const supRes = await manager
      .post('/api/suppliers')
      .send({ name: 'VoltLine Supplies', phone: '9820011223' });
    assert.equal(supRes.status, 201);
    const supplierId = supRes.body.supplier.id;

    const product = await Product.create({
      sku: 'PO-TEST-1',
      name: 'Copper Wire 2.5mm',
      category: 'Wires & Cables',
      unit: 'coil',
      price: 2500,
      quantity: 4,
      minStock: 10,
    });

    // Reject client-supplied status/totalAmount
    const badPo = await manager.post('/api/purchase-orders').send({
      supplierId,
      status: 'received',
      totalAmount: 1,
      items: [{ productId: product._id.toString(), quantity: 10, unitCost: 2000 }],
    });
    assert.equal(badPo.status, 400);

    const poRes = await manager.post('/api/purchase-orders').send({
      supplierId,
      items: [{ productId: product._id.toString(), quantity: 10, unitCost: 1950.5 }],
    });
    assert.equal(poRes.status, 201);
    assert.equal(poRes.body.purchaseOrder.status, 'pending');
    assert.equal(poRes.body.purchaseOrder.totalAmount, 19505);
    const poId = poRes.body.purchaseOrder.id;

    // Approve pending PO
    const approveRes = await manager.post(`/api/purchase-orders/${poId}/approve`);
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.purchaseOrder.status, 'approved');

    // Approving twice is rejected
    const secondApprove = await manager.post(`/api/purchase-orders/${poId}/approve`);
    assert.equal(secondApprove.status, 409);

    // Manager cannot deactivate supplier (admin only)
    assert.equal((await manager.delete(`/api/suppliers/${supplierId}`)).status, 403);
    const admin = await loginAs('admin@test.local', 'AdminPass@123');
    assert.equal((await admin.delete(`/api/suppliers/${supplierId}`)).status, 200);
  });

  it('receives an approved PO once only inside a transaction (even with concurrent calls)', async (t) => {
    if (!hasReplicaSet) {
      t.skip('Requires MongoDB replica set (rs0) for multi-document transactions');
      return;
    }

    const manager = await loginAs('manager@test.local', 'ManagerPass@123');
    const supplier = await Supplier.create({ name: 'Hub Co', phone: '9999988888' });
    const product = await Product.create({
      sku: 'RECV-1',
      name: 'LED Batten 20W',
      category: 'Lighting',
      unit: 'pcs',
      price: 280,
      quantity: 3,
      minStock: 10,
    });

    const poRes = await manager.post('/api/purchase-orders').send({
      supplierId: supplier._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 20, unitCost: 200 }],
    });
    const poId = poRes.body.purchaseOrder.id;

    // Cannot receive pending PO
    assert.equal((await manager.post(`/api/purchase-orders/${poId}/receive`)).status, 409);

    await manager.post(`/api/purchase-orders/${poId}/approve`);

    // Fire two simultaneous receive requests — stock must be added ONCE ONLY!
    const [r1, r2] = await Promise.all([
      manager.post(`/api/purchase-orders/${poId}/receive`),
      manager.post(`/api/purchase-orders/${poId}/receive`),
    ]);

    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);

    const afterProduct = await Product.findById(product._id);
    assert.equal(afterProduct.quantity, 23); // 3 + 20, NOT 43!

    const movements = await StockMovement.find({
      product: product._id,
      type: 'purchase_receive',
    });
    assert.equal(movements.length, 1);
    assert.equal(movements[0].changeQty, 20);
  });
});
