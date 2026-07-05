import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  createReadStream,
} from 'node:fs';
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'uploads');
const schemaPath = path.join(__dirname, 'schema.sql');
const dbPath = path.join(dataDir, 'tenant.sqlite');
const port = Number(process.env.PORT || 3001);
const authSecret = process.env.AUTH_SECRET || 'tenant-flow-local-auth-secret';

for (const dirPath of [dataDir, uploadsDir]) {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
}

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(readFileSync(schemaPath, 'utf8'));

const ENTITY_CONFIG = {
  property: {
    table: 'properties',
    columns: [
      'id',
      'name',
      'address',
      'property_type',
      'monthly_rent',
      'bedrooms',
      'bathrooms',
      'size_sqft',
      'description',
      'status',
      'image_url',
      'created_at',
      'updated_at',
    ],
    numericColumns: ['monthly_rent', 'bedrooms', 'bathrooms', 'size_sqft'],
    defaultSort: '-created_at',
    writableBy: 'admin',
  },
  lease: {
    table: 'leases',
    columns: [
      'id',
      'property_id',
      'tenant_id',
      'tenant_name',
      'tenant_email',
      'property_name',
      'rent_amount',
      'start_date',
      'end_date',
      'deposit_amount',
      'status',
      'notes',
      'created_at',
      'updated_at',
    ],
    numericColumns: ['rent_amount', 'deposit_amount'],
    defaultSort: '-created_at',
    writableBy: 'admin',
  },
  payment: {
    table: 'payments',
    columns: [
      'id',
      'lease_id',
      'property_id',
      'property_name',
      'tenant_id',
      'tenant_name',
      'month',
      'amount',
      'payment_method',
      'receipt_url',
      'status',
      'submitted_date',
      'reviewed_date',
      'rejection_reason',
      'notes',
      'created_at',
      'updated_at',
    ],
    numericColumns: ['amount'],
    defaultSort: '-created_at',
    writableBy: 'tenant-or-admin',
  },
};

seedDatabase();

const server = http.createServer(async (req, res) => {
  setCommonHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  try {
    if (requestUrl.pathname === '/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (requestUrl.pathname.startsWith('/uploads/')) {
      serveUpload(requestUrl.pathname, res);
      return;
    }

    if (requestUrl.pathname.startsWith('/api/auth/')) {
      await handleAuth(requestUrl, req, res);
      return;
    }

    if (requestUrl.pathname.startsWith('/api/entities/')) {
      await handleEntity(requestUrl, req, res);
      return;
    }

    sendJson(res, 404, { message: 'Not found' });
  } catch (error) {
    console.error(error);
    const status = error?.status || 500;
    sendJson(res, status, { message: error?.message || 'Internal server error' });
  }
});

server.listen(port, () => {
  console.log(`Tenant backend listening on http://localhost:${port}`);
});

function seedDatabase() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount > 0) {
    return;
  }

  const now = isoNow();
  const adminId = randomUUID();
  const tenantId = randomUUID();
  const propertyId = randomUUID();
  const secondPropertyId = randomUUID();
  const leaseId = randomUUID();
  const paymentId = randomUUID();

  const adminPassword = hashPassword('Password123!');
  const tenantPassword = hashPassword('Password123!');

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, provider, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(adminId, 'owner@example.com', adminPassword, 'Property Owner', 'admin', 'email', now, now);

    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, provider, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(tenantId, 'tenant@example.com', tenantPassword, 'Demo Tenant', 'tenant', 'email', now, now);

    db.prepare(
      `INSERT INTO properties (
        id, name, address, property_type, monthly_rent, bedrooms, bathrooms, size_sqft,
        description, status, image_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      propertyId,
      'Sunset Apartments',
      '123 Main St, Austin, TX',
      'residential',
      2400,
      2,
      2,
      1200,
      'Bright two-bedroom apartment with parking and in-unit laundry.',
      'leased',
      '',
      now,
      now
    );

    db.prepare(
      `INSERT INTO properties (
        id, name, address, property_type, monthly_rent, bedrooms, bathrooms, size_sqft,
        description, status, image_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      secondPropertyId,
      'Maple Office Suite',
      '88 Market St, Austin, TX',
      'commercial',
      4200,
      null,
      1,
      1800,
      'Flexible commercial office space with conference room access.',
      'available',
      '',
      now,
      now
    );

    db.prepare(
      `INSERT INTO leases (
        id, property_id, tenant_id, tenant_name, tenant_email, property_name,
        rent_amount, start_date, end_date, deposit_amount, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      leaseId,
      propertyId,
      tenantId,
      'Demo Tenant',
      'tenant@example.com',
      'Sunset Apartments',
      2400,
      firstOfMonth(),
      nextYearDate(),
      2400,
      'active',
      'Seeded lease for local development.',
      now,
      now
    );

    db.prepare(
      `INSERT INTO payments (
        id, lease_id, property_id, property_name, tenant_id, tenant_name, month,
        amount, payment_method, receipt_url, status, submitted_date, reviewed_date, rejection_reason,
        notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      paymentId,
      leaseId,
      propertyId,
      'Sunset Apartments',
      tenantId,
      'Demo Tenant',
      currentMonthKey(),
      2400,
      'bank_transfer',
      '',
      'approved',
      todayDate(),
      todayDate(),
      '',
      'Seeded payment for local development.',
      now,
      now
    );

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

async function handleAuth(requestUrl, req, res) {
  const pathName = requestUrl.pathname;

  if (pathName === '/api/auth/me' && req.method === 'GET') {
    const user = requireAuth(req);
    sendJson(res, 200, { user: publicUser(user) });
    return;
  }

  if (pathName === '/api/auth/register' && req.method === 'POST') {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password || '');
    const fullName = body.full_name || body.fullName || null;

    if (!email || !password) {
      throw createHttpError(400, 'Email and password are required');
    }

    const existingUser = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (existingUser) {
      throw createHttpError(409, 'An account already exists for that email');
    }

    const now = isoNow();
    const userId = randomUUID();
    const passwordHash = hashPassword(password);
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, provider, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'tenant', 'email', ?, ?)`
    ).run(userId, email, passwordHash, fullName, now, now);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const accessToken = signToken({ sub: user.id, email: user.email, role: user.role });

    sendJson(res, 201, { access_token: accessToken, user: publicUser(user) });
    return;
  }

  if (pathName === '/api/auth/login' && req.method === 'POST') {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password || '');

    if (!email || !password) {
      throw createHttpError(400, 'Email and password are required');
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      throw createHttpError(401, 'Invalid email or password');
    }

    const accessToken = signToken({ sub: user.id, email: user.email, role: user.role });
    sendJson(res, 200, { access_token: accessToken, user: publicUser(user) });
    return;
  }

  if (pathName === '/api/auth/reset-password-request' && req.method === 'POST') {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    if (!email) {
      throw createHttpError(400, 'Email is required');
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) {
      sendJson(res, 200, { ok: true });
      return;
    }

    const resetToken = randomBytes(24).toString('hex');
    const resetTokenHash = hashText(resetToken);
    const resetExpiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();
    db.prepare(
      'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = ?, updated_at = ? WHERE id = ?'
    ).run(resetTokenHash, resetExpiresAt, isoNow(), user.id);

    sendJson(res, 200, {
      ok: true,
      reset_token: resetToken,
      reset_url: `/reset-password?token=${encodeURIComponent(resetToken)}`,
    });
    return;
  }

  if (pathName === '/api/auth/reset-password' && req.method === 'POST') {
    const body = await readJson(req);
    const resetToken = String(body.resetToken || body.reset_token || '');
    const newPassword = String(body.newPassword || body.new_password || '');

    if (!resetToken || !newPassword) {
      throw createHttpError(400, 'Reset token and new password are required');
    }

    const resetTokenHash = hashText(resetToken);
    const user = db.prepare(
      'SELECT * FROM users WHERE reset_token_hash = ? AND reset_token_expires_at > ?'
    ).get(resetTokenHash, isoNow());

    if (!user) {
      throw createHttpError(400, 'Invalid or expired reset token');
    }

    db.prepare(
      `UPDATE users
       SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL, updated_at = ?
       WHERE id = ?`
    ).run(hashPassword(newPassword), isoNow(), user.id);

    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathName === '/api/auth/logout' && req.method === 'POST') {
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { message: 'Not found' });
}

async function handleEntity(requestUrl, req, res) {
  const parts = requestUrl.pathname.split('/').filter(Boolean);
  const entityName = parts[2]?.toLowerCase();
  const entityId = parts[3] || null;
  const config = ENTITY_CONFIG[entityName];

  if (!config) {
    throw createHttpError(404, 'Unknown entity');
  }

  const user = requireAuth(req);

  if (req.method === 'GET' && !entityId) {
    const items = listEntity(config, requestUrl.searchParams, user);
    sendJson(res, 200, { data: items });
    return;
  }

  if (req.method === 'GET' && entityId) {
    const row = getEntityRow(config.table, entityId);
    if (!row) {
      throw createHttpError(404, 'Record not found');
    }
    if (!canAccessRow(entityName, row, user)) {
      throw createHttpError(403, 'Forbidden');
    }
    sendJson(res, 200, { data: attachDates(row) });
    return;
  }

  if (req.method === 'POST') {
    enforceWriteAccess(entityName, 'create', user);
    const body = await readJson(req);
    const row = createEntityRow(entityName, config, body, user);
    sendJson(res, 201, { data: attachDates(row) });
    return;
  }

  if ((req.method === 'PATCH' || req.method === 'PUT') && entityId) {
    enforceWriteAccess(entityName, 'update', user);
    const body = await readJson(req);
    const row = updateEntityRow(entityName, config, entityId, body, user);
    sendJson(res, 200, { data: attachDates(row) });
    return;
  }

  if (req.method === 'DELETE' && entityId) {
    enforceWriteAccess(entityName, 'delete', user);
    deleteEntityRow(config.table, entityId);
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 405, { message: 'Method not allowed' });
}

function listEntity(config, searchParams, user) {
  const filters = {};
  for (const [key, value] of searchParams.entries()) {
    if (key === 'sort' || key === 'limit') {
      continue;
    }
    filters[key] = value;
  }

  const clauses = [];
  const values = [];

  if (config.table === 'leases' && user.role !== 'admin') {
    clauses.push('tenant_id = ?');
    values.push(user.id);
  }

  if (config.table === 'payments' && user.role !== 'admin') {
    clauses.push('tenant_id = ?');
    values.push(user.id);
  }

  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    if (!config.columns.includes(key)) {
      continue;
    }
    clauses.push(`${key} = ?`);
    values.push(value);
  }

  const sort = normalizeSort(searchParams.get('sort'), config.defaultSort);
  const limit = searchParams.get('limit');

  let sql = `SELECT * FROM ${config.table}`;
  if (clauses.length > 0) {
    sql += ` WHERE ${clauses.join(' AND ')}`;
  }
  sql += ` ORDER BY ${sort.column} ${sort.direction}`;
  if (limit) {
    sql += ' LIMIT ?';
    values.push(Number(limit));
  }

  return db.prepare(sql).all(...values).map(attachDates);
}

function createEntityRow(entityName, config, body, user) {
  const now = isoNow();
  const id = randomUUID();
  const payload = sanitizeEntityPayload(entityName, body, user);
  const data = {
    id,
    ...payload,
    created_at: now,
    updated_at: now,
  };

  const columns = config.columns.filter((column) => data[column] !== undefined);
  const placeholders = columns.map(() => '?').join(', ');
  const values = columns.map((column) => data[column]);

  db.prepare(
    `INSERT INTO ${config.table} (${columns.join(', ')}) VALUES (${placeholders})`
  ).run(...values);

  if (entityName === 'lease' && data.property_id) {
    db.prepare('UPDATE properties SET status = ?, updated_at = ? WHERE id = ?').run('leased', now, data.property_id);
  }

  if (entityName === 'payment' && data.lease_id) {
    const lease = getEntityRow('leases', data.lease_id);
    if (!lease) {
      throw createHttpError(400, 'Lease not found');
    }
  }

  return getEntityRow(config.table, id);
}

function updateEntityRow(entityName, config, entityId, body, user) {
  const current = getEntityRow(config.table, entityId);
  if (!current) {
    throw createHttpError(404, 'Record not found');
  }
  if (!canAccessRow(entityName, current, user) && user.role !== 'admin') {
    throw createHttpError(403, 'Forbidden');
  }

  const payload = sanitizeEntityPayload(entityName, body, user, true);
  const entries = Object.entries(payload).filter(([, value]) => value !== undefined);
  if (entries.length === 0) {
    return current;
  }

  const now = isoNow();
  const updates = entries.map(([key]) => `${key} = ?`).join(', ');
  const values = entries.map(([, value]) => value);
  values.push(now, entityId);
  db.prepare(`UPDATE ${config.table} SET ${updates}, updated_at = ? WHERE id = ?`).run(...values);

  const updated = getEntityRow(config.table, entityId);
  if (entityName === 'lease' && payload.status === 'terminated' && current.property_id) {
    db.prepare('UPDATE properties SET status = ?, updated_at = ? WHERE id = ?').run('available', now, current.property_id);
  }

  return updated;
}

function deleteEntityRow(table, entityId) {
  db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(entityId);
}

function sanitizeEntityPayload(entityName, body, user, isUpdate = false) {
  const normalized = { ...body };

  if (entityName === 'property') {
    normalized.monthly_rent = normalizeInteger(normalized.monthly_rent);
    normalized.bedrooms = normalizeIntegerOrNull(normalized.bedrooms);
    normalized.bathrooms = normalizeNumberOrNull(normalized.bathrooms);
    normalized.size_sqft = normalizeIntegerOrNull(normalized.size_sqft);
  }

  if (entityName === 'lease') {
    normalized.rent_amount = normalizeInteger(normalized.rent_amount);
    normalized.deposit_amount = normalizeIntegerOrNull(normalized.deposit_amount);
    if (!isUpdate) {
      normalized.tenant_id = normalized.tenant_id || user.id;
    }
  }

  if (entityName === 'payment') {
    normalized.amount = normalizeInteger(normalized.amount);
    if (!isUpdate) {
      normalized.tenant_id = user.id;
    }
  }

  const config = ENTITY_CONFIG[entityName];
  const payload = {};
  for (const column of config.columns) {
    if (column === 'id' || column === 'created_at' || column === 'updated_at') {
      continue;
    }
    if (normalized[column] !== undefined) {
      payload[column] = normalized[column];
    }
  }

  if (entityName === 'payment' && !isUpdate) {
    const lease = getEntityRow('leases', payload.lease_id);
    if (!lease) {
      throw createHttpError(400, 'Lease not found');
    }
    if (user.role !== 'admin' && lease.tenant_id !== user.id) {
      throw createHttpError(403, 'Forbidden');
    }
    payload.tenant_id = user.role === 'admin' ? (payload.tenant_id || lease.tenant_id) : user.id;
    payload.tenant_name = payload.tenant_name || lease.tenant_name || user.full_name || user.email;
    payload.property_id = payload.property_id || lease.property_id;
    payload.property_name = payload.property_name || lease.property_name;
    payload.submitted_date = payload.submitted_date || todayDate();
    payload.status = payload.status || 'pending';
  }

  if (entityName === 'lease' && !isUpdate) {
    const property = getEntityRow('properties', payload.property_id);
    if (!property) {
      throw createHttpError(400, 'Property not found');
    }
    if (property.status === 'leased') {
      throw createHttpError(409, 'Property is already leased');
    }
    payload.property_name = payload.property_name || property.name;
    payload.status = payload.status || 'active';
  }

  if (entityName === 'property' && !isUpdate) {
    payload.status = payload.status || 'available';
    payload.property_type = payload.property_type || 'residential';
  }

  return payload;
}

function canAccessRow(entityName, row, user) {
  if (user.role === 'admin') {
    return true;
  }
  if (entityName === 'lease' || entityName === 'payment') {
    return row.tenant_id === user.id;
  }
  return true;
}

function enforceWriteAccess(entityName, operation, user) {
  if (entityName === 'property' && user.role !== 'admin') {
    throw createHttpError(403, 'Property management is restricted to admins');
  }
  if (entityName === 'lease' && user.role !== 'admin') {
    throw createHttpError(403, 'Lease management is restricted to admins');
  }
  if (entityName === 'payment' && operation === 'create' && user.role === 'tenant') {
    return;
  }
  if (entityName === 'payment' && user.role !== 'admin' && operation !== 'create') {
    throw createHttpError(403, 'Payment review is restricted to admins');
  }
}

function getEntityRow(table, id) {
  return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) || null;
}

function requireAuth(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    throw createHttpError(401, 'Authentication required');
  }

  const payload = verifyToken(token);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  if (!user) {
    throw createHttpError(401, 'Authentication required');
  }

  return user;
}

function verifyToken(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) {
    throw createHttpError(401, 'Authentication required');
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  const content = `${headerPart}.${payloadPart}`;
  const expected = createHmac('sha256', authSecret).update(content).digest('base64url');
  const actual = Buffer.from(signaturePart);
  const expectedBuffer = Buffer.from(expected);

  if (actual.length !== expectedBuffer.length || !timingSafeEqual(actual, expectedBuffer)) {
    throw createHttpError(401, 'Authentication required');
  }

  const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
    throw createHttpError(401, 'Authentication required');
  }

  return payload;
}

function signToken(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const finalPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
  };
  const headerPart = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadPart = Buffer.from(JSON.stringify(finalPayload)).toString('base64url');
  const signature = createHmac('sha256', authSecret).update(`${headerPart}.${payloadPart}`).digest('base64url');
  return `${headerPart}.${payloadPart}.${signature}`;
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expectedHash] = String(storedHash).split(':');
  if (!salt || !expectedHash) {
    return false;
  }

  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function hashText(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function attachDates(row) {
  if (!row) {
    return row;
  }
  return {
    ...row,
    created_date: row.created_at,
    updated_date: row.updated_at,
  };
}

function publicUser(user) {
  const { password_hash, reset_token_hash, reset_token_expires_at, ...publicFields } = user;
  return publicFields;
}

function normalizeSort(value, fallback) {
  const rawSort = String(value || fallback || '-created_at');
  const direction = rawSort.startsWith('-') ? 'DESC' : 'ASC';
  const field = rawSort.replace(/^-/, '');
  const column = field === 'created_date' ? 'created_at' : field === 'updated_date' ? 'updated_at' : field;
  return { column, direction };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeInteger(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeIntegerOrNull(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return normalizeInteger(value);
}

function normalizeNumberOrNull(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isoNow() {
  return new Date().toISOString();
}

function todayDate() {
  return new Date().toISOString().split('T')[0];
}

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function firstOfMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

function nextYearDate() {
  const now = new Date();
  return `${now.getFullYear() + 1}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) {
    return {};
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw createHttpError(400, 'Invalid JSON body');
  }
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  res.end(JSON.stringify(payload));
}

function setCommonHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
}

function serveUpload(pathname, res) {
  const fileName = path.basename(pathname);
  const filePath = path.join(uploadsDir, fileName);
  if (!existsSync(filePath)) {
    sendJson(res, 404, { message: 'File not found' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === '.png' ? 'image/png' :
    ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' :
    ext === '.gif' ? 'image/gif' :
    ext === '.webp' ? 'image/webp' :
    ext === '.svg' ? 'image/svg+xml' :
    'application/octet-stream';

  res.writeHead(200, { 'Content-Type': contentType });
  createReadStream(filePath).pipe(res);
}

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}