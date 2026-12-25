import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';

// Set deterministic test env vars before importing app
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.COOKIE_NAME = 'smart_erp_test_token';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_erp_test';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');

const app = createApp();

async function loginAs(email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  return { agent, res };
}

describe('Phase 1: Auth & Role-Based Access Control', () => {
  before(async () => {
    await connectDB(process.env.MONGODB_URI);
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDB();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await User.create([
      {
        name: 'Admin User',
        email: 'admin@test.local',
        passwordHash: await User.hashPassword('AdminPass@123'),
        role: 'admin',
        isActive: true,
      },
      {
        name: 'Manager User',
        email: 'manager@test.local',
        passwordHash: await User.hashPassword('ManagerPass@123'),
        role: 'manager',
        isActive: true,
      },
      {
        name: 'Staff User',
        email: 'staff@test.local',
        passwordHash: await User.hashPassword('StaffPass@123'),
        role: 'staff',
        isActive: true,
      },
      {
        name: 'Disabled User',
        email: 'disabled@test.local',
        passwordHash: await User.hashPassword('DisabledPass@123'),
        role: 'staff',
        isActive: false,
      },
    ]);
  });

  it('rejects unauthenticated access to /api/auth/me and /api/users', async () => {
    const meRes = await request(app).get('/api/auth/me');
    assert.equal(meRes.status, 401);

    const usersRes = await request(app).get('/api/users');
    assert.equal(usersRes.status, 401);
  });

  it('has no public signup or role-selection endpoint', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Hacker',
      email: 'hacker@test.local',
      password: 'Password@123',
      role: 'admin',
    });
    assert.equal(res.status, 404);
  });

  it('rejects login payload attempting to inject a role field', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'staff@test.local',
      password: 'StaffPass@123',
      role: 'admin',
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  });

  it('logs in with valid credentials, hashes passwords with bcrypt, and sets httpOnly cookie', async () => {
    const rawUser = await User.findOne({ email: 'admin@test.local' }).select('+passwordHash');
    assert.ok(rawUser.passwordHash.startsWith('$2'));
    assert.notEqual(rawUser.passwordHash, 'AdminPass@123');

    const { agent, res } = await loginAs('admin@test.local', 'AdminPass@123');
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'admin');
    assert.equal(res.body.user.passwordHash, undefined);

    const cookies = res.headers['set-cookie'] || [];
    assert.ok(cookies.some((c) => c.includes('smart_erp_test_token=')));
    assert.ok(cookies.some((c) => /HttpOnly/i.test(c)));

    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, 'admin@test.local');

    const logoutRes = await agent.post('/api/auth/logout');
    assert.equal(logoutRes.status, 200);

    const afterLogoutRes = await agent.get('/api/auth/me');
    assert.equal(afterLogoutRes.status, 401);
  });

  it('rejects invalid password and deactivated accounts', async () => {
    const wrongRes = await request(app).post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'WrongPassword',
    });
    assert.equal(wrongRes.status, 401);

    const disabledRes = await request(app).post('/api/auth/login').send({
      email: 'disabled@test.local',
      password: 'DisabledPass@123',
    });
    assert.equal(disabledRes.status, 403);
    assert.equal(disabledRes.body.code, 'ACCOUNT_DEACTIVATED');
  });

  it('enforces admin-only access on /api/users server-side', async () => {
    const { agent: managerAgent } = await loginAs('manager@test.local', 'ManagerPass@123');
    const managerList = await managerAgent.get('/api/users');
    assert.equal(managerList.status, 403);

    const managerCreate = await managerAgent.post('/api/users').send({
      name: 'Attempt',
      email: 'attempt@test.local',
      password: 'Password@123',
      role: 'admin',
    });
    assert.equal(managerCreate.status, 403);

    const { agent: staffAgent } = await loginAs('staff@test.local', 'StaffPass@123');
    const staffList = await staffAgent.get('/api/users');
    assert.equal(staffList.status, 403);
  });

  it('allows admin to create, update, and delete users while blocking self-lockout', async () => {
    const { agent: adminAgent, res: loginRes } = await loginAs(
      'admin@test.local',
      'AdminPass@123'
    );
    const adminId = loginRes.body.user.id;

    // Create user
    const createRes = await adminAgent.post('/api/users').send({
      name: 'New Cashier',
      email: 'cashier@test.local',
      password: 'CashierPass@123',
      role: 'staff',
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.user.passwordHash, undefined);
    const createdId = createRes.body.user.id;

    // Duplicate email rejected
    const dupRes = await adminAgent.post('/api/users').send({
      name: 'Duplicate',
      email: 'cashier@test.local',
      password: 'CashierPass@123',
      role: 'staff',
    });
    assert.equal(dupRes.status, 409);

    // Self-demotion, self-deactivation, and self-deletion blocked
    assert.equal(
      (await adminAgent.patch(`/api/users/${adminId}`).send({ role: 'staff' })).status,
      400
    );
    assert.equal(
      (await adminAgent.patch(`/api/users/${adminId}`).send({ isActive: false })).status,
      400
    );
    assert.equal((await adminAgent.delete(`/api/users/${adminId}`)).status, 400);

    // Update created user role
    const patchRes = await adminAgent
      .patch(`/api/users/${createdId}`)
      .send({ role: 'manager', isActive: false });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.user.role, 'manager');
    assert.equal(patchRes.body.user.isActive, false);

    // Delete created user
    const delRes = await adminAgent.delete(`/api/users/${createdId}`);
    assert.equal(delRes.status, 200);
  });
});
