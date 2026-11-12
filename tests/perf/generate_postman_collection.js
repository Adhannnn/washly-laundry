// Generator script for Postman Collection v2.1.0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function standardTests(expectedStatus = 200, checkName = 'Status is ok') {
  return [
    `pm.test("${checkName} (${expectedStatus})", function () {`,
    `    pm.response.to.have.status(${expectedStatus});`,
    `});`,
    `pm.test("Response time is under 500ms", function () {`,
    `    pm.expect(pm.response.responseTime).to.be.below(500);`,
    `});`,
  ];
}

function parseUrl(rawUrl) {
  // rawUrl e.g. "{{baseUrl}}/api/orders?page=1&limit=20"
  const [pathPart, queryPart] = rawUrl.split('?');
  const pathSegments = pathPart
    .replace(/^\{\{baseUrl\}\}\/?/, '')
    .split('/')
    .filter(Boolean);

  const query = [];
  if (queryPart) {
    for (const param of queryPart.split('&')) {
      const [k, v] = param.split('=');
      query.push({ key: k, value: v || '' });
    }
  }

  return {
    raw: rawUrl,
    host: ['{{baseUrl}}'],
    path: pathSegments,
    ...(query.length > 0 ? { query } : {}),
  };
}

function makeRequestItem({ name, method = 'GET', url, body, auth, tests }) {
  const item = {
    name,
    request: {
      method,
      header: [
        {
          key: 'Accept',
          value: 'application/json',
          type: 'text',
        },
      ],
      url: parseUrl(url),
    },
  };

  if (auth) {
    item.request.auth = auth;
  }

  if (body) {
    item.request.header.push({
      key: 'Content-Type',
      value: 'application/json',
      type: 'text',
    });
    item.request.body = {
      mode: 'raw',
      raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2),
      options: {
        raw: {
          language: 'json',
        },
      },
    };
  }

  if (tests && tests.length > 0) {
    item.event = [
      {
        listen: 'test',
        script: {
          type: 'text/javascript',
          exec: tests,
        },
      },
    ];
  }

  return item;
}

const collection = {
  info: {
    _postman_id: 'a9b2c3d4-e5f6-47a8-b9c0-washlypostman',
    name: 'Washly Laundry API - Performance',
    description:
      'Postman Collection for Washly Laundry Backend API.\n' +
      'Configured with automatic JWT authentication, read-heavy endpoints, and write endpoints for Postman Performance Testing.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: {
    type: 'bearer',
    bearer: [
      {
        key: 'token',
        value: '{{token}}',
        type: 'string',
      },
    ],
  },
  event: [],
  variable: [
    {
      key: 'baseUrl',
      value: 'https://dev-api.washlylaundry.my.id',
      type: 'string',
    },
    {
      key: 'username',
      value: 'admin',
      type: 'string',
    },
    {
      key: 'password',
      value: 'washly123',
      type: 'string',
    },
    {
      key: 'token',
      value: '',
      type: 'string',
    },
    {
      key: 'sampleInvoiceNo',
      value: 'INV-SAMPLE',
      type: 'string',
    },
  ],
  item: [
    // 0. Setup
    {
      name: '0. Setup',
      description: 'Authentication and token setup. Run this first to populate {{token}}.',
      item: [
        makeRequestItem({
          name: 'POST Login (Authenticate & Set Token)',
          method: 'POST',
          url: '{{baseUrl}}/api/auth/login',
          auth: {
            type: 'noauth',
          },
          body: {
            username: '{{username}}',
            password: '{{password}}',
          },
          tests: [
            'pm.test("Status code is 200", function () {',
            '    pm.response.to.have.status(200);',
            '});',
            'pm.test("Extract JWT token and store in variables", function () {',
            '    const res = pm.response.json();',
            '    pm.expect(res.token).to.be.a("string");',
            '    pm.collectionVariables.set("token", res.token);',
            '    if (pm.environment) {',
            '        pm.environment.set("token", res.token);',
            '    }',
            '});',
          ],
        }),
      ],
    },

    // 1. Reads
    {
      name: '1. Reads',
      description: 'Read-heavy endpoints representing high-frequency queries during business operations.',
      item: [
        {
          name: 'dashboard',
          item: [
            makeRequestItem({
              name: 'GET Dashboard Summary',
              url: '{{baseUrl}}/api/store/summary',
              tests: [
                ...standardTests(200, 'Dashboard summary loaded'),
                'pm.test("Has valid summary fields", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res).to.be.an("object");',
                '    pm.expect("today_revenue" in res || "todayRevenue" in res).to.be.true;',
                '});',
              ],
            }),
          ],
        },
        {
          name: 'orders',
          item: [
            makeRequestItem({
              name: 'GET List Orders (Paginated)',
              url: '{{baseUrl}}/api/orders?page=1&limit=20',
              tests: [
                ...standardTests(200, 'Orders list retrieved'),
                'pm.test("Response has orders array", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res.orders).to.be.an("array");',
                '});',
              ],
            }),
          ],
        },
        {
          name: 'customers',
          item: [
            makeRequestItem({
              name: 'GET List Customers',
              url: '{{baseUrl}}/api/customers',
              tests: [
                ...standardTests(200, 'Customers list retrieved'),
                'pm.test("Response is array of customers", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res).to.be.an("array");',
                '});',
              ],
            }),
          ],
        },
        {
          name: 'services',
          item: [
            makeRequestItem({
              name: 'GET List Services',
              url: '{{baseUrl}}/api/services',
              tests: [
                ...standardTests(200, 'Services list retrieved'),
                'pm.test("Response is array of services", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res).to.be.an("array");',
                '});',
              ],
            }),
            makeRequestItem({
              name: 'GET List Addons',
              url: '{{baseUrl}}/api/services/addons',
              tests: standardTests(200, 'Addons list retrieved'),
            }),
          ],
        },
        {
          name: 'inventory',
          item: [
            makeRequestItem({
              name: 'GET List Products & Stock',
              url: '{{baseUrl}}/api/inventory',
              tests: [
                ...standardTests(200, 'Inventory list retrieved'),
                'pm.test("Response is array of inventory products", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res).to.be.an("array");',
                '});',
              ],
            }),
            makeRequestItem({
              name: 'GET Stock Movements',
              url: '{{baseUrl}}/api/inventory/movements',
              tests: standardTests(200, 'Stock movements retrieved'),
            }),
          ],
        },
        {
          name: 'expenses',
          item: [
            makeRequestItem({
              name: 'GET List Expenses',
              url: '{{baseUrl}}/api/expenses',
              tests: [
                ...standardTests(200, 'Expenses list retrieved'),
                'pm.test("Response is array of expenses", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res).to.be.an("array");',
                '});',
              ],
            }),
          ],
        },
        {
          name: 'categories',
          item: [
            makeRequestItem({
              name: 'GET Product Categories',
              url: '{{baseUrl}}/api/categories/products',
              tests: standardTests(200, 'Product categories retrieved'),
            }),
            makeRequestItem({
              name: 'GET Service Categories',
              url: '{{baseUrl}}/api/categories/services',
              tests: standardTests(200, 'Service categories retrieved'),
            }),
          ],
        },
        {
          name: 'store',
          item: [
            makeRequestItem({
              name: 'GET Store Profile',
              url: '{{baseUrl}}/api/store',
              tests: standardTests(200, 'Store profile retrieved'),
            }),
          ],
        },
        {
          name: 'auth',
          item: [
            makeRequestItem({
              name: 'GET Current User Profile (Me)',
              url: '{{baseUrl}}/api/auth/me',
              tests: standardTests(200, 'Current user retrieved'),
            }),
          ],
        },
        {
          name: 'whatsapp',
          item: [
            makeRequestItem({
              name: 'GET WhatsApp Gateway Status',
              url: '{{baseUrl}}/api/whatsapp/status',
              tests: standardTests(200, 'WA status retrieved'),
            }),
            makeRequestItem({
              name: 'GET WhatsApp Message Templates',
              url: '{{baseUrl}}/api/whatsapp/templates',
              tests: standardTests(200, 'WA templates retrieved'),
            }),
          ],
        },
        {
          name: 'tracking',
          item: [
            makeRequestItem({
              name: 'GET Track Order (Cek Resi Pelanggan)',
              url: '{{baseUrl}}/api/track/{{sampleInvoiceNo}}',
              auth: {
                type: 'noauth',
              },
              tests: [
                ...standardTests(200, 'Order tracking retrieved'),
                'pm.test("Contains order and store info", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res.order).to.be.an("object");',
                '    pm.expect(res.store).to.be.an("object");',
                '});',
              ],
            }),
          ],
        },
      ],
    },

    // 2. Writes
    {
      name: '2. Writes',
      description: 'Write / transaction endpoints for creating orders, expenses, and customer records.',
      item: [
        {
          name: 'orders',
          item: [
            makeRequestItem({
              name: 'POST Create Laundry Order',
              method: 'POST',
              url: '{{baseUrl}}/api/orders',
              body: {
                customer_name: 'Pelanggan Postman PerfTest',
                customer_phone: '',
                order_type: 'laundry',
                payment_method: 'cash',
                payment_status: 'paid',
                service_name: 'Cuci Komplit Reguler',
                weight_kg: 3.0,
                unit_price: 7000,
                subtotal: 21000,
                total_amount: 21000,
                amount_paid: 21000,
                notes: 'Order otomatis via Postman Performance Runner',
              },
              tests: [
                ...standardTests(201, 'Order created successfully'),
                'pm.test("Order returns invoice number", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res.invoice_no).to.be.a("string");',
                '    pm.expect(res.id).to.be.a("string");',
                '});',
              ],
            }),
          ],
        },
        {
          name: 'expenses',
          item: [
            makeRequestItem({
              name: 'POST Create Operational Expense',
              method: 'POST',
              url: '{{baseUrl}}/api/expenses',
              body: {
                date: new Date().toISOString().slice(0, 10),
                category: 'other',
                amount: 15000,
                notes: 'Biaya operasional uji coba Postman',
                recorded_by: 'Postman Tester',
              },
              tests: [
                ...standardTests(201, 'Expense created successfully'),
                'pm.test("Expense returns id", function () {',
                '    const res = pm.response.json();',
                '    pm.expect(res.id).to.be.a("string");',
                '});',
              ],
            }),
          ],
        },
        {
          name: 'customers',
          item: [
            makeRequestItem({
              name: 'POST Create Customer',
              method: 'POST',
              url: '{{baseUrl}}/api/customers',
              body: {
                name: 'Pelanggan Baru Postman',
                phone: '',
                address: 'Jl. Testing Performance No. 8',
              },
              tests: standardTests(201, 'Customer created successfully'),
            }),
          ],
        },
      ],
    },
  ],
};

const outputPath = path.join(__dirname, 'Washly_Laundry_API.postman_collection.json');
fs.writeFileSync(outputPath, JSON.stringify(collection, null, 2), 'utf-8');
console.log(`Successfully generated Postman collection at: ${outputPath}`);
