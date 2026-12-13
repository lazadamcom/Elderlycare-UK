const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(__dirname));

const paymentEvents = [];
const adminActionsByUser = new Map();

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.post('/api/payment/notify', (req, res) => {
  const payload = req.body || {};
  const record = {
    id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    currency: 'EUR',
    amount: payload.amount || '€120',
    ...payload,
    receivedAt: new Date().toISOString(),
  };

  paymentEvents.push(record);

  const userKey = payload.userKey || 'default';
  const existingAction = adminActionsByUser.get(userKey);

  return res.json({
    ok: true,
    recordId: record.id,
    ...(existingAction || {}),
  });
});

app.get('/api/payment/action', (req, res) => {
  const userKey = String(req.query.userKey || 'default');
  const current = adminActionsByUser.get(userKey);
  if (!current) {
    return res.json({ status: 'pending' });
  }
  return res.json(current);
});

app.post('/api/payment/action', (req, res) => {
  const { userKey = 'default', action, status, message = '' } = req.body || {};
  const nextAction = String(action || status || '').trim().toLowerCase();
  if (!nextAction) {
    return res.status(400).json({ ok: false, error: 'Missing action or status' });
  }

  const entry = {
    userKey,
    action: nextAction,
    status: nextAction,
    message,
    updatedAt: new Date().toISOString(),
  };
  adminActionsByUser.set(userKey, entry);
  return res.json({ ok: true, ...entry });
});

app.get('/api/payment/events', (req, res) => {
  res.json({ ok: true, count: paymentEvents.length, events: paymentEvents });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
