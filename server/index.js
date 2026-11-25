/**
 * HTTP Server tối giản cho tính năng Nhắc nhở Web Push (SmartBep)
 * Endpoints:
 *  - GET    /health
 *  - POST   /api/push/register
 *  - PUT    /api/push/schedule
 *  - DELETE /api/push/register
 */

import http from 'node:http';
import {
  loadSubscriptions,
  registerSubscription,
  updateSchedules,
  unregisterSubscription
} from './push/subscriptions.js';
import { processDueReminders } from './push/sendReminders.js';

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error('Payload quá lớn'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('JSON không hợp lệ'));
      }
    });
    req.on('error', reject);
  });
}

export function createPushServer() {
  loadSubscriptions();

  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      return res.end();
    }

    const url = new URL(req.url || '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { ok: true, service: 'smartbep-push' });
    }

    if (req.method === 'POST' && url.pathname === '/api/push/register') {
      try {
        const body = await readJsonBody(req);
        const record = registerSubscription({
          device_id: body.device_id,
          subscription: body.subscription,
          schedules: body.schedules
        });
        return sendJson(res, 200, {
          ok: true,
          device_id: record.device_id,
          schedules_count: record.schedules.length
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (req.method === 'PUT' && url.pathname === '/api/push/schedule') {
      try {
        const body = await readJsonBody(req);
        const updated = updateSchedules({
          device_id: body.device_id,
          schedules: body.schedules
        });
        if (!updated) {
          return sendJson(res, 404, { ok: false, error: 'Thiết bị chưa được đăng ký.' });
        }
        return sendJson(res, 200, {
          ok: true,
          device_id: updated.device_id,
          schedules_count: updated.schedules.length
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (req.method === 'DELETE' && url.pathname === '/api/push/register') {
      try {
        const body = await readJsonBody(req);
        const deviceId = body.device_id || url.searchParams.get('device_id');
        const removed = unregisterSubscription(deviceId);
        return sendJson(res, removed ? 200 : 404, { ok: removed });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    return sendJson(res, 404, { ok: false, error: 'Không tìm thấy endpoint.' });
  });
}

// Chạy server nếu được gọi trực tiếp bằng `node server/index.js`
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) {
  const port = Number(process.env.PORT) || 3001;
  const intervalMs = Number(process.env.REMINDER_CHECK_INTERVAL_MS) || 60000;
  const server = createPushServer();
  server.listen(port, () => {
    console.log(`SmartBep Push Server đang chạy tại http://localhost:${port}`);
  });
  const timer = setInterval(() => {
    processDueReminders().catch(() => {});
  }, intervalMs);
  timer.unref();
}
