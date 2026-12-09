'use strict';
module.exports = function mountRouterManagement(app, { auth, col, ownerOf }) {
  const express = require('express');
  const router = express.Router();
  const nbiBase = String(process.env.GENIEACS_NBI_URL || '').replace(/\/+$/, '');
  const nbiToken = String(process.env.GENIEACS_NBI_TOKEN || '');
  const nbiUser = String(process.env.GENIEACS_NBI_USERNAME || '');
  const nbiPass = String(process.env.GENIEACS_NBI_PASSWORD || '');
  const owner = req => String(ownerOf(req.user) || '').trim().toLowerCase();
  const collection = () => col('router_devices');
  const validId = value => {
    const id = String(value || '').trim();
    return id && id.length <= 256 && !/[\r\n]/.test(id) ? id : '';
  };
  const errorText = e => String(e && e.message || 'ACS request failed').slice(0, 220);
  async function acs(path, options = {}) {
    if (!nbiBase) { const e = new Error('GenieACS NBI is not configured'); e.status = 503; throw e; }
    const headers = { accept: 'application/json', ...(options.headers || {}) };
    if (nbiToken) headers.authorization = 'Bearer ' + nbiToken;
    else if (nbiUser && nbiPass) headers.authorization = 'Basic ' + Buffer.from(nbiUser + ':' + nbiPass).toString('base64');
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(nbiBase + path, {
      method: options.method || 'GET', headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(10000)
    });
    const raw = await response.text();
    if (!response.ok) { const e = new Error('GenieACS returned HTTP ' + response.status); e.status = response.status === 404 ? 404 : 502; throw e; }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (_) { return raw; }
  }
  async function getLinked(req, res) {
    const id = validId(req.params.id);
    if (!id) { res.status(400).json({ error: 'Invalid router ID' }); return null; }
    const devices = collection();
    if (!devices) { res.status(503).json({ error: 'Cloud database unavailable' }); return null; }
    const row = await devices.findOne({ owner: owner(req), acsDeviceId: id });
    if (!row) { res.status(404).json({ error: 'Router is not linked to this company' }); return null; }
    return row;
  }
  router.use((req, res, next) => {
    if (!req.user || String(req.user.role || '') !== 'owner') return res.status(403).json({ error: 'Company owner access required' });
    next();
  });
  // Company-scoped manual inventory only. No remote credentials or open management ports are stored.
  router.get('/manual-devices', async (req, res) => {
    try {
      const devices = collection();
      if (!devices) return res.status(503).json({ error: 'Cloud database unavailable' });
      const rows = await devices.find({ owner: owner(req), mode: 'manual' }).sort({ updatedAt: -1 }).limit(1000).toArray();
      return res.json({ ok: true, devices: rows.map(x => ({ id: String(x._id), customerId: x.customerId, customerName: x.customerName || '', brand: x.brand || '', model: x.model || '', mac: x.mac || '', localIp: x.localIp || '', notes: x.notes || '', updatedAt: x.updatedAt, remoteReady: false, status: 'Not monitored' })) });
    } catch (_) { return res.status(500).json({ error: 'Could not load manual router inventory' }); }
  });
  router.post('/manual-devices', async (req, res) => {
    try {
      const b = req.body || {}, customerId = String(b.customerId || '').trim();
      const brand = String(b.brand || '').trim().slice(0, 60), model = String(b.model || '').trim().slice(0, 100);
      const mac = String(b.mac || '').trim().toUpperCase(), localIp = String(b.localIp || '').trim(), notes = String(b.notes || '').trim().slice(0, 300);
      if (!customerId || !brand || !model) return res.status(400).json({ error: 'Customer, brand and model are required' });
      if (mac && !/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) return res.status(400).json({ error: 'MAC must use format AA:BB:CC:DD:EE:FF' });
      if (localIp && (!/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(localIp) || localIp.split('.').some(n => Number(n) > 255))) return res.status(400).json({ error: 'Enter a valid local IPv4 address' });
      const states = col('app_state'), devices = collection();
      if (!states || !devices) return res.status(503).json({ error: 'Cloud database unavailable' });
      const state = await states.findOne({ owner: owner(req) });
      const customers = state && state.data && Array.isArray(state.data.customers) ? state.data.customers : [];
      const customer = customers.find(x => String(x.id || '') === customerId || String(x.clientCode || '').toLowerCase() === customerId.toLowerCase());
      if (!customer) return res.status(404).json({ error: 'Customer not found in this company' });
      if (mac && await devices.findOne({ owner: owner(req), mode: 'manual', mac })) return res.status(409).json({ error: 'This MAC address is already registered' });
      const now = new Date().toISOString();
      const row = { owner: owner(req), mode: 'manual', customerId: String(customer.id || customerId), customerName: String(customer.name || ''), brand, model, mac, localIp, notes, createdAt: now, updatedAt: now };
      const result = await devices.insertOne(row);
      return res.status(201).json({ ok: true, device: { id: String(result.insertedId), customerId: row.customerId, customerName: row.customerName, brand, model, mac, localIp, notes, remoteReady: false, status: 'Not monitored' }, message: 'Router saved to inventory; remote control requires a supported secure connection.' });
    } catch (e) { return res.status(500).json({ error: errorText(e) }); }
  });
  router.delete('/manual-devices/:id', async (req, res) => {
    try {
      const devices = collection();
      if (!devices) return res.status(503).json({ error: 'Cloud database unavailable' });
      let objectId;
      try { objectId = new (require('mongodb').ObjectId)(String(req.params.id)); } catch (_) { return res.status(400).json({ error: 'Invalid router record ID' }); }
      const result = await devices.deleteOne({ _id: objectId, owner: owner(req), mode: 'manual' });
      return result.deletedCount ? res.json({ ok: true }) : res.status(404).json({ error: 'Router record not found' });
    } catch (_) { return res.status(500).json({ error: 'Could not remove router record' }); }
  });
  router.get('/status', async (req, res) => {
    try {
      const devices = collection();
      if (!devices) return res.status(503).json({ error: 'Cloud database unavailable' });
      const mapped = await devices.countDocuments({ owner: owner(req) });
      if (!nbiBase) return res.json({ ok: true, configured: false, connected: false, mapped });
      await acs('/devices/?projection=%7B%22_id%22%3A1%7D');
      return res.json({ ok: true, configured: true, connected: true, mapped });
    } catch (e) { return res.status(e.status || 502).json({ ok: false, configured: !!nbiBase, connected: false, error: errorText(e) }); }
  });
  router.get('/devices', async (req, res) => {
    try {
      const devices = collection();
      if (!devices) return res.status(503).json({ error: 'Cloud database unavailable' });
      const rows = await devices.find({ owner: owner(req) }).sort({ updatedAt: -1 }).limit(1000).toArray();
      return res.json({ ok: true, devices: rows.map(x => ({
        id: String(x.acsDeviceId), customerId: x.customerId, customerName: x.customerName || '',
        manufacturer: x.manufacturer || '', model: x.model || '', serialNumber: x.serialNumber || '',
        lastInform: x.lastInform || null, linkedAt: x.createdAt
      })) });
    } catch (_) { return res.status(500).json({ error: 'Could not load routers' }); }
  });
  router.post('/devices/link', async (req, res) => {
    try {
      const id = validId(req.body && req.body.acsDeviceId);
      const customerId = String(req.body && req.body.customerId || '').trim();
      if (!id || !customerId) return res.status(400).json({ error: 'ACS device ID and customer ID are required' });
      const states = col('app_state'), devices = collection();
      if (!states || !devices) return res.status(503).json({ error: 'Cloud database unavailable' });
      const state = await states.findOne({ owner: owner(req) });
      const customers = state && state.data && Array.isArray(state.data.customers) ? state.data.customers : [];
      const customer = customers.find(x => String(x.id || '') === customerId || String(x.clientCode || '').toLowerCase() === customerId.toLowerCase());
      if (!customer) return res.status(404).json({ error: 'Customer not found in this company' });
      const now = new Date().toISOString();
      await devices.updateOne({ owner: owner(req), acsDeviceId: id }, {
        $set: { owner: owner(req), acsDeviceId: id, customerId: String(customer.id || customerId), customerName: String(customer.name || ''), updatedAt: now },
        $setOnInsert: { createdAt: now }
      }, { upsert: true });
      return res.json({ ok: true, message: 'Router linked to customer', customerId });
    } catch (e) { return res.status(500).json({ error: errorText(e) }); }
  });
  router.delete('/devices/:id/link', async (req, res) => {
    try {
      const devices = collection(), id = validId(req.params.id);
      if (!devices) return res.status(503).json({ error: 'Cloud database unavailable' });
      if (!id) return res.status(400).json({ error: 'Invalid router ID' });
      const result = await devices.deleteOne({ owner: owner(req), acsDeviceId: id });
      return result.deletedCount ? res.json({ ok: true }) : res.status(404).json({ error: 'Router mapping not found' });
    } catch (_) { return res.status(500).json({ error: 'Could not unlink router' }); }
  });
  router.get('/devices/:id/summary', async (req, res) => {
    try {
      const row = await getLinked(req, res); if (!row) return;
      const query = encodeURIComponent(JSON.stringify({ _id: row.acsDeviceId }));
      const data = await acs('/devices/?query=' + query);
      const device = Array.isArray(data) ? data[0] : null;
      if (!device) return res.status(404).json({ error: 'Device is not yet known to GenieACS' });
      const p = device._deviceId || {};
      return res.json({ ok: true, device: {
        id: row.acsDeviceId, customerId: row.customerId,
        manufacturer: p.Manufacturer || row.manufacturer || '',
        model: p.ProductClass || p.ModelName || row.model || '',
        serialNumber: p.SerialNumber || row.serialNumber || '',
        lastInform: device._lastInform || null, softwareVersion: p.SoftwareVersion || ''
      } });
    } catch (e) { return res.status(e.status || 502).json({ error: errorText(e) }); }
  });
  router.post('/devices/:id/actions/:action', async (req, res) => {
    try {
      const row = await getLinked(req, res); if (!row) return;
      const action = String(req.params.action || '');
      let task;
      if (action === 'reboot') task = { name: 'reboot' };
      else if (action === 'refresh') task = { name: 'refreshObject', objectName: 'Device.' };
      else return res.status(400).json({ error: 'Unsupported router action' });
      const result = await acs('/devices/' + encodeURIComponent(row.acsDeviceId) + '/tasks?connection_request', { method: 'POST', body: task });
      return res.json({ ok: true, task: result, message: action + ' task queued' });
    } catch (e) { return res.status(e.status || 502).json({ error: errorText(e) }); }
  });
  router.post('/devices/:id/wifi', async (req, res) => {
    try {
      const row = await getLinked(req, res); if (!row) return;
      const ssid = String(req.body && req.body.ssid || '').trim();
      const password = String(req.body && req.body.password || '');
      const band = String(req.body && req.body.band || '2.4');
      if (!ssid || ssid.length > 32 || /[\r\n]/.test(ssid)) return res.status(400).json({ error: 'Wi-Fi name must be 1–32 characters' });
      if (password.length < 8 || password.length > 63) return res.status(400).json({ error: 'Wi-Fi password must be 8–63 characters' });
      if (!['2.4', '5'].includes(band)) return res.status(400).json({ error: 'Band must be 2.4 or 5' });
      const instance = band === '5' ? '2' : '1';
      const values = [
        ['Device.WiFi.SSID.' + instance + '.SSID', ssid, 'xsd:string'],
        ['Device.WiFi.AccessPoint.' + instance + '.Security.KeyPassphrase', password, 'xsd:string']
      ];
      const result = await acs('/devices/' + encodeURIComponent(row.acsDeviceId) + '/tasks?connection_request', {
        method: 'POST', body: { name: 'setParameterValues', parameterValues: values }
      });
      return res.json({ ok: true, task: result, message: 'Wi-Fi task queued; verify model-specific parameter support.' });
    } catch (e) { return res.status(e.status || 502).json({ error: errorText(e) }); }
  });
  app.use('/api/router-management', auth, router);
};
