import http from 'k6/http';
import { check, sleep } from 'k6';
import { config, enforceSafetyCheck, getAuthHeaders, getPublicHeaders } from './config.js';
import { login } from './auth.js';

export const options = {
  stages: [
    { duration: '30s', target: 20 },   // 20 pelanggan cek resi bersamaan
    { duration: '1m', target: 50 },    // Naik ke 50 pelanggan simultan
    { duration: '2m', target: 50 },    // Tahan di 50 pelanggan simultan
    { duration: '1m', target: 100 },   // Puncak lonjakan: 100 pelanggan bersamaan
    { duration: '1m', target: 100 },   // Tahan di beban puncak
    { duration: '30s', target: 0 },    // Ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  enforceSafetyCheck();
  const token = login();
  const headers = getAuthHeaders(token);
  const base = config.baseUrl;

  // Ambil daftar nomor nota & tracking token aktif yang valid dari database dev
  const res = http.get(`${base}/api/orders?page=1&limit=30`, headers);
  const invoices = [];

  try {
    const data = JSON.parse(res.body);
    if (data && Array.isArray(data.orders)) {
      for (const ord of data.orders) {
        if (ord.invoice_no) invoices.push(ord.invoice_no);
        if (ord.tracking_token) invoices.push(ord.tracking_token);
      }
    }
  } catch (err) {
    console.error(`Gagal membaca orders: ${err}`);
  }

  // Jika belum ada order di database dev, buat 1 order sampel untuk target pelacakan
  if (invoices.length === 0) {
    const createRes = http.post(
      `${base}/api/orders`,
      JSON.stringify({
        customer_name: 'Pelanggan Resi Tester',
        order_type: 'laundry',
        payment_method: 'cash',
        payment_status: 'paid',
        service_name: 'Cuci Komplit Reguler',
        weight_kg: 3.0,
        unit_price: 7000,
        subtotal: 21000,
        total_amount: 21000,
        amount_paid: 21000,
      }),
      headers
    );
    try {
      const created = JSON.parse(createRes.body);
      if (created.invoice_no) invoices.push(created.invoice_no);
      if (created.tracking_token) invoices.push(created.tracking_token);
    } catch {
      // fallback jika gagal
      invoices.push('INV-SAMPLE');
    }
  }

  return { invoices };
}

export default function (data) {
  enforceSafetyCheck();
  const base = config.baseUrl;
  const invoices = data.invoices;
  if (!invoices || invoices.length === 0) return;

  // Pilih resi/token nota secara acak
  const targetInvoice = invoices[Math.floor(Math.random() * invoices.length)];

  // Simulasikan IP publik unik per virtual user (seperti pelanggan dengan HP/provider seluler berbeda)
  // agar rate limiter per-IP tidak memblokir simulasi multi-user
  const simulatedIp = `182.253.${(__VU % 250) + 1}.${((__ITER || 0) % 250) + 1}`;
  const reqHeaders = {
    headers: {
      ...getPublicHeaders().headers,
      'X-Forwarded-For': simulatedIp,
    },
  };

  const res = http.get(`${base}/api/track/${encodeURIComponent(targetInvoice)}`, reqHeaders);

  check(res, {
    'track order status is 200': (r) => r.status === 200,
    'track order returns valid order data': (r) => {
      try {
        const body = JSON.parse(r.body);
        return (
          body &&
          body.order &&
          (typeof body.order.invoice_no === 'string' || typeof body.order.tracking_token === 'string')
        );
      } catch {
        return false;
      }
    },
    'track order response time < 500ms': (r) => r.timings.duration < 500,
  });

  // Jeda alami pelanggan saat membaca status cucian (1 - 2.5 detik)
  sleep(1.0 + Math.random() * 1.5);
}
