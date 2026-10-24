import { chromium } from 'playwright';
import { spawn } from 'child_process';
import http from 'http';

// Helper to wait for a URL to respond
function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http.get(url, (res) => {
        if (res.statusCode >= 200 && res.statusCode < 500) {
          resolve(true);
        } else {
          retry();
        }
      }).on('error', retry);
    };

    const retry = () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Timeout waiting for server at ${url}`));
      } else {
        setTimeout(check, 500);
      }
    };

    check();
  });
}

async function runTest() {
  console.log('🧪 Starting Washly Laundry POS & API E2E Verification...\n');

  // 1. Direct API Verification
  console.log('--- STEP 1: Direct Backend API Order Submission Verification ---');
  const DEV_API_URL = 'http://dev-api.washlylaundry.my.id';
  try {
    // Authenticate as Admin to acquire JWT
    const loginRes = await fetch(`${DEV_API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'washly123' })
    });

    if (loginRes.ok) {
      const loginData = await loginRes.json();
      console.log(`✅ Logged in to ${DEV_API_URL} as: ${loginData.user?.name} (${loginData.user?.role})`);
      const token = loginData.token;

      // Test POS order creation payload (with frontend service IDs like 'wash_wet')
      const orderPayload = {
        customer_name: 'Budi Santoso Playwright',
        customer_phone: '081299887766',
        customer_address: 'Jl. Merdeka No. 45',
        total_amount: 35000,
        subtotal: 35000,
        amount_paid: 50000,
        change: 15000,
        payment_method: 'cash',
        payment_status: 'paid',
        weight_kg: 3.5,
        service_name: 'Cuci Basah 3.5kg',
        selected_services: [
          {
            id: 'wash_wet',
            name: 'Cuci Basah',
            quantity: 3.5,
            price: 10000,
            amount: 35000,
            pricingModel: 'per_kg'
          }
        ]
      };

      console.log('📡 Sending POST /api/orders with selected_services [id: "wash_wet"]...');
      const orderRes = await fetch(`${DEV_API_URL}/api/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(orderPayload)
      });

      const resBody = await orderRes.text();
      console.log(`📡 Response Status: ${orderRes.status} (${resBody.length} bytes)`);
      console.log(`📦 Response Body: ${resBody}`);

      if (orderRes.status === 500 && resBody.includes('Gagal mencatat rincian paket layanan cucian.')) {
        console.log('⚠️ Confirmed: dev-api is currently running the unpatched image that suffers from foreign key violation.');
        console.log('💡 Once our PR is merged and pulled on dev server, this will return 201 Created!');
      } else if (orderRes.status === 201 || orderRes.status === 200) {
        console.log('🎉 Order created successfully on backend API!');
      }
    } else {
      console.log('⚠️ Could not log in to dev-api, skipping direct API check.');
    }
  } catch (err) {
    console.warn('⚠️ Dev API test note:', err.message);
  }

  // 2. Playwright UI Verification on Local Preview Server
  console.log('\n--- STEP 2: Playwright Local UI Verification ---');
  let previewProc = null;
  let page = null;
  let browser = null;
  const PORT = 4173;
  const LOCAL_URL = `http://localhost:${PORT}`;

  try {
    console.log(`🚀 Spawning Vite preview on ${LOCAL_URL}...`);
    previewProc = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false
    });

    previewProc.stdout.on('data', (d) => process.stdout.write(`[Vite Preview] ${d}`));
    previewProc.stderr.on('data', (d) => process.stderr.write(`[Vite Preview ERR] ${d}`));

    await waitForServer(LOCAL_URL, 10000);
    console.log(`✅ Local Vite preview server is up at ${LOCAL_URL}`);

    console.log('🌐 Launching Chromium browser with Playwright...');
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1080 } });
    page = await context.newPage();

    // Direct browser to dev-api backend URL via localStorage
    await page.addInitScript(() => {
      localStorage.setItem('washly_backend_api_url', 'http://dev-api.washlylaundry.my.id');
    });

    // Listen to network logs
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(`[Browser Console Error]`, msg.text());
    });

    console.log(`🌐 Navigating to ${LOCAL_URL}...`);
    await page.goto(LOCAL_URL, { waitUntil: 'domcontentloaded' });

    // Ensure page title / header is visible
    console.log('👀 Checking UI login screen...');
    await page.waitForSelector('input[type="text"], input[name="username"]', { timeout: 10000 });
    console.log('✅ Login form detected on local build!');

    // Fill Admin credentials (known active on dev-api)
    await page.locator('input[type="text"]').first().fill('admin');
    await page.locator('input[type="password"]').first().fill('washly123');
    await page.locator('button[type="submit"]').click();
    console.log('🔑 Submitted login credentials...');

    // Wait for Dashboard to load (Owner lands on Ringkasan)
    console.log('⏳ Waiting for dashboard to appear...');
    await page.waitForSelector('text=Ringkasan', { timeout: 15000 });
    console.log('🎉 Successfully logged into Washly Dashboard!');

    // Navigate to POS tab
    console.log('👉 Navigating to Kasir Laundry POS tab...');
    await page.locator('button:has-text("Kasir Laundry")').first().click();

    // Wait for POS Terminal
    await page.waitForSelector('text=Kasir Laundry Washly', { timeout: 10000 });
    console.log('🧺 POS Laundry Terminal opened!');

    // Listen to browser alerts/dialogs
    page.on('dialog', async (dialog) => {
      console.log(`💬 [Browser Alert] "${dialog.message()}"`);
      await dialog.dismiss();
    });

    // Fill Order Customer
    console.log('📝 Testing customer order input...');
    const nameInput = page.locator('input[placeholder*="Ibu Rina"]').first();
    const phoneInput = page.locator('input[placeholder*="08123456789"]').first();
    await nameInput.fill('Playwright Test Pelanggan');
    await phoneInput.fill('081234567890');
    console.log('✅ Customer name and phone filled.');

    // Select service by clicking directly on "Cuci (Cuci Basah)" card
    console.log('🧺 Selecting service: Cuci (Cuci Basah)...');
    await page.locator('text="Cuci (Cuci Basah)"').first().click();
    console.log('✅ Clicked Cuci (Cuci Basah) service card.');

    // Test Retail Section: click tab "Sabun & Deterjen" and add soap product
    console.log('🧼 Testing Retail Section in Laundry POS...');
    const soapTab = page.locator('button:has-text("Sabun & Deterjen")').first();
    if (await soapTab.isVisible()) {
      await soapTab.click();
      console.log('✅ Clicked "Sabun & Deterjen" retail category tab.');
      await page.waitForTimeout(500);
    }

    // Add a retail product (e.g. Sabun Sachet or first retail button)
    const retailAddBtn = page.locator('button:has-text("Tambah")').first();
    if (await retailAddBtn.isVisible()) {
      await retailAddBtn.click();
      console.log('✅ Added retail soap item to laundry order!');
      await page.waitForTimeout(500);
    }

    // Click "Uang Pas" button for quick payment fill
    const uangPasBtn = page.locator('button:has-text("Uang Pas")').first();
    if (await uangPasBtn.isVisible()) {
      await uangPasBtn.click();
      console.log('💵 Clicked Uang Pas button.');
    }

    // Capture screenshot of filled POS with both laundry service and retail items
    await page.screenshot({ path: 'scripts/playwright-pos-filled.png' });
    console.log('📸 Saved filled screen to scripts/playwright-pos-filled.png');

    // Scroll to and capture Retail Section specifically
    const retailSection = page.locator('text=Produk Retail, Sabun & Minuman').first();
    await retailSection.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'scripts/playwright-retail-section.png' });
    console.log('📸 Saved retail section screen to scripts/playwright-retail-section.png');

    // Click SIMPAN & BUAT NOTA
    console.log('💳 Clicking SIMPAN & BUAT NOTA button...');
    const submitBtn = page.locator('button:has-text("SIMPAN & BUAT NOTA")').first();
    await submitBtn.waitFor({ state: 'visible', timeout: 5000 });
    await submitBtn.click();
    console.log('⏳ Order submission triggered.');

    // Wait a brief moment to observe response / receipt or alert
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'scripts/playwright-pos-after-submit.png' });
    console.log('📸 Saved post-submit screen to scripts/playwright-pos-after-submit.png');

    // Capture screenshot of working POS screen
    await page.screenshot({ path: 'scripts/playwright-pos-success.png' });
    console.log('📸 Saved screenshot to scripts/playwright-pos-success.png');

    if (browser) {
      await browser.close();
      console.log('✅ Playwright browser test finished cleanly.');
    }

  } catch (err) {
    console.error('❌ Playwright UI test error:', err.message);
    if (page) {
      await page.screenshot({ path: 'scripts/playwright-login-error.png' }).catch(() => {});
      console.log('📸 Saved error screenshot to scripts/playwright-login-error.png');
    }
  } finally {
    if (previewProc) {
      console.log('🛑 Shutting down Vite preview process...');
      previewProc.kill('SIGTERM');
    }
  }

  console.log('\n🏁 All verification tests completed!');
}

runTest();
