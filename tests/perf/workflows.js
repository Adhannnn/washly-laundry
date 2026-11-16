import http from 'k6/http';
import { check, sleep } from 'k6';
import { config, enforceSafetyCheck, getAuthHeaders } from './config.js';

function getRandomPacing(min = 0.5, max = 1.5) {
  return min + Math.random() * (max - min);
}

function getTodayISODate() {
  return new Date().toISOString().slice(0, 10);
}

export function runUserScenario(token) {
  enforceSafetyCheck();
  const headers = getAuthHeaders(token);
  const base = config.baseUrl;

  // 1. Dashboard summary (read)
  {
    const res = http.get(`${base}/api/store/summary`, headers);
    check(res, {
      'get store summary status is 200': (r) => r.status === 200,
      'get store summary returns valid body': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body && ('today_revenue' in body || 'todayRevenue' in body);
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.3, 0.8));
  }

  // 2. Orders list pagination (read-heavy)
  {
    const res = http.get(`${base}/api/orders?page=1&limit=20`, headers);
    check(res, {
      'get orders status is 200': (r) => r.status === 200,
      'get orders returns orders array': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body && Array.isArray(body.orders);
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.4, 1.0));
  }

  // 3. Customers list (read)
  {
    const res = http.get(`${base}/api/customers`, headers);
    check(res, {
      'get customers status is 200': (r) => r.status === 200,
      'get customers returns array': (r) => {
        try {
          const body = JSON.parse(r.body);
          return Array.isArray(body);
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.3, 0.7));
  }

  // 4. Services list (read)
  {
    const res = http.get(`${base}/api/services`, headers);
    check(res, {
      'get services status is 200': (r) => r.status === 200,
      'get services returns array': (r) => {
        try {
          const body = JSON.parse(r.body);
          return Array.isArray(body);
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.3, 0.7));
  }

  // 5. Inventory products list (read)
  {
    const res = http.get(`${base}/api/inventory`, headers);
    check(res, {
      'get inventory status is 200': (r) => r.status === 200,
      'get inventory returns array': (r) => {
        try {
          const body = JSON.parse(r.body);
          return Array.isArray(body);
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.3, 0.7));
  }

  // 6. Expenses list (read)
  {
    const res = http.get(`${base}/api/expenses`, headers);
    check(res, {
      'get expenses status is 200': (r) => r.status === 200,
      'get expenses returns array': (r) => {
        try {
          const body = JSON.parse(r.body);
          return Array.isArray(body);
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.3, 0.8));
  }

  // 7. Write Action 1: Create Order (~15% of iterations simulate realistic order creation)
  const rollOrder = Math.random();
  if (rollOrder < 0.15) {
    const uniqueTag = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const orderPayload = JSON.stringify({
      customer_name: `PerfTest User ${uniqueTag}`,
      customer_phone: '',
      order_type: 'laundry',
      payment_method: 'cash',
      payment_status: 'paid',
      service_name: 'Cuci Komplit Reguler',
      weight_kg: 3.5,
      unit_price: 7000,
      subtotal: 24500,
      total_amount: 24500,
      amount_paid: 24500,
      notes: 'Automated performance test order',
    });

    const res = http.post(`${base}/api/orders`, orderPayload, headers);
    check(res, {
      'create order status is 201': (r) => r.status === 201,
      'create order returns invoice': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body && typeof body.invoice_no === 'string' && body.invoice_no.length > 0;
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.5, 1.2));
  }

  // 8. Write Action 2: Create Expense (~10% of iterations simulate operational logging)
  const rollExpense = Math.random();
  if (rollExpense < 0.10) {
    const expensePayload = JSON.stringify({
      date: getTodayISODate(),
      category: 'other',
      amount: 10000,
      notes: 'Automated performance test operational expense',
      recorded_by: 'k6-perf-runner',
    });

    const res = http.post(`${base}/api/expenses`, expensePayload, headers);
    check(res, {
      'create expense status is 201': (r) => r.status === 201,
      'create expense returns id': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body && typeof body.id === 'string' && body.id.length > 0;
        } catch {
          return false;
        }
      },
    });
    sleep(getRandomPacing(0.5, 1.2));
  }
}
