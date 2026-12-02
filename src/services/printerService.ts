import { LaundryOrder, StoreProfile } from '../types';
import { formatRupiah, formatDateTime } from '../utils/formatters';
import { isIronServiceItem } from '../utils/orderWorkflow';
import { getPaymentMethodLabel } from '../utils/paymentMethods';

export interface PrinterState {
  connected: boolean;
  deviceName: string | null;
  isConnecting: boolean;
  error: string | null;
  autoPrint: boolean;
}

const STORAGE_KEY_AUTO_PRINT = 'washly_eppos_auto_print';
const STORAGE_KEY_LAST_DEVICE = 'washly_eppos_last_device';

// Known Bluetooth GATT Primary Services for 58mm POS thermal printers (Eppos, MTP, RPP, ESC/POS)
const KNOWN_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard POS Printer Service
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Common ESC/POS Service
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent UART
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / CC2541 BLE UART
  '0000ff00-0000-1000-8000-00805f9b34fb', // General Custom UART
];

class PrinterService {
  private device: any | null = null;
  private characteristic: any | null = null;
  private state: PrinterState = {
    connected: false,
    deviceName: null,
    isConnecting: false,
    error: null,
    autoPrint: false,
  };
  private listeners: Set<(state: PrinterState) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      const savedAuto = localStorage.getItem(STORAGE_KEY_AUTO_PRINT);
      this.state.autoPrint = savedAuto === 'true';
      this.state.deviceName = localStorage.getItem(STORAGE_KEY_LAST_DEVICE);
    }
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  public getState(): PrinterState {
    return { ...this.state };
  }

  public subscribe(listener: (state: PrinterState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const current = this.getState();
    this.listeners.forEach((fn) => fn(current));
  }

  public setAutoPrint(enabled: boolean) {
    this.state.autoPrint = enabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_AUTO_PRINT, String(enabled));
    }
    this.notify();
  }

  public isConnected(): boolean {
    return Boolean(this.device && this.device.gatt && this.device.gatt.connected && this.characteristic);
  }

  /**
   * Request pairing and connect to an Eppos / Bluetooth Thermal Printer via Web Bluetooth
   */
  public async connect(): Promise<boolean> {
    if (!this.isSupported()) {
      const err = 'Browser tidak mendukung Web Bluetooth. Gunakan Google Chrome atau Edge pada Android/Laptop.';
      this.state.error = err;
      this.notify();
      throw new Error(err);
    }

    this.state.isConnecting = true;
    this.state.error = null;
    this.notify();

    try {
      const bluetooth = (navigator as any).bluetooth;

      // Filter by common Eppos prefixes or accept all with optional services
      const device = await bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: KNOWN_SERVICES,
      });

      if (!device) {
        throw new Error('Tidak ada perangkat printer yang dipilih.');
      }

      device.addEventListener('gattserverdisconnected', this.handleDisconnected.bind(this));
      this.device = device;

      const server = await device.gatt.connect();
      const characteristic = await this.findWritableCharacteristic(server);

      if (!characteristic) {
        throw new Error('Karakteristik cetak ESC/POS tidak ditemukan pada perangkat ini.');
      }

      this.characteristic = characteristic;
      this.state.connected = true;
      this.state.deviceName = device.name || 'EPPOS EP-5881';
      this.state.isConnecting = false;
      this.state.error = null;

      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_LAST_DEVICE, this.state.deviceName || '');
      }

      this.notify();
      return true;
    } catch (err: any) {
      this.state.connected = false;
      this.state.isConnecting = false;
      this.state.error = err.message || 'Gagal menghubungkan ke printer Bluetooth.';
      this.notify();
      throw err;
    }
  }

  public async disconnect(): Promise<void> {
    try {
      if (this.device && this.device.gatt && this.device.gatt.connected) {
        this.device.gatt.disconnect();
      }
    } catch (err) {
      console.warn('[Printer] Error disconnecting:', err);
    } finally {
      this.handleDisconnected();
    }
  }

  private handleDisconnected() {
    this.characteristic = null;
    this.state.connected = false;
    this.state.isConnecting = false;
    this.notify();
  }

  private async findWritableCharacteristic(server: any): Promise<any> {
    // 1. Try known thermal printer GATT services first
    for (const serviceUuid of KNOWN_SERVICES) {
      try {
        const service = await server.getPrimaryService(serviceUuid);
        const chars = await service.getCharacteristics();
        for (const char of chars) {
          if (char.properties.write || char.properties.writeWithoutResponse) {
            return char;
          }
        }
      } catch {
        // service not present on this device, check next
      }
    }

    // 2. Fallback: inspect all primary services on device
    try {
      const services = await server.getPrimaryServices();
      for (const service of services) {
        try {
          const chars = await service.getCharacteristics();
          for (const char of chars) {
            if (char.properties.write || char.properties.writeWithoutResponse) {
              return char;
            }
          }
        } catch {
          // continue
        }
      }
    } catch (err) {
      console.warn('[Printer] Failed to inspect all services:', err);
    }

    return null;
  }

  /**
   * Send binary byte stream to the printer in safe BLE chunks (max 100 bytes per chunk)
   */
  public async write(data: Uint8Array): Promise<void> {
    if (!this.isConnected() || !this.characteristic) {
      throw new Error('Printer Bluetooth belum terhubung. Silakan sambungkan printer Eppos terlebih dahulu.');
    }

    const CHUNK_SIZE = 80;
    for (let i = 0; i < data.length; i += CHUNK_SIZE) {
      const chunk = data.slice(i, i + CHUNK_SIZE);
      if (this.characteristic.writeValueWithoutResponse) {
        await this.characteristic.writeValueWithoutResponse(chunk);
      } else {
        await this.characteristic.writeValue(chunk);
      }
      // Brief pause to avoid buffer overflow on mini thermal printer microcontrollers
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  /**
   * Print a test receipt to verify Eppos EP-5881 connectivity and font quality
   */
  public async printTestReceipt(storeName: string): Promise<boolean> {
    const b = new EscPosBuilder();
    b.init()
      .alignCenter()
      .bold(true)
      .doubleHeight(true)
      .text(storeName || 'WASHLY LAUNDRY')
      .feed()
      .doubleHeight(false)
      .bold(false)
      .text('KONEKSI PRINTER BERHASIL')
      .feed()
      .text('Model: EPPOS EP-5881 (58mm)')
      .feed()
      .divider()
      .alignLeft()
      .text('Status: Siap Mencetak Struk POS')
      .feed()
      .text(`Waktu : ${new Date().toLocaleString('id-ID')}`)
      .feed()
      .divider()
      .alignCenter()
      .bold(true)
      .text('*** TEST PRINT OK ***')
      .feed(4);

    await this.write(b.build());
    return true;
  }

  /**
   * Print full 58mm customer receipt from a LaundryOrder
   */
  public async printOrderReceipt(order: LaundryOrder, storeProfile: StoreProfile): Promise<boolean> {
    const b = new EscPosBuilder();

    // 1. Header Toko
    b.init()
      .alignCenter()
      .bold(true)
      .doubleHeight(true)
      .text((storeProfile.storeName || 'WASHLY LAUNDRY').toUpperCase())
      .feed()
      .doubleHeight(false);

    if (storeProfile.tagline) {
      b.bold(false).text(storeProfile.tagline).feed();
    }
    if (storeProfile.address) {
      b.bold(false).text(storeProfile.address).feed();
    }
    if (storeProfile.phone) {
      b.bold(false).text(`WA: ${storeProfile.phone}`).feed();
    }

    b.divider();

    // 2. Info Nota & Waktu
    b.alignLeft().bold(false);
    b.twoColumns('No. Nota', order.invoiceNo);
    b.twoColumns('Tanggal', formatDateTime(order.createdAt));
    b.twoColumns('Pelanggan', order.customerName);
    if (order.customerPhone) {
      b.twoColumns('Telepon', order.customerPhone);
    }

    b.divider();

    // 3. Rincian Cucian / Layanan Utama
    const orderWeight = Number(order.weightKg ?? (order as any).weight_kg ?? 0);
    const rawIronWeight = order.ironWeightKg ?? (order as any).iron_weight_kg;
    const numIronWeight = Number(rawIronWeight);
    const hasIronWeight = rawIronWeight !== undefined && rawIronWeight !== null && !isNaN(numIronWeight) && numIronWeight > 0;

    b.bold(true).text('RINCIAN CUCIAN:').feed().bold(false);
    if (order.selectedServices && order.selectedServices.length > 0) {
      for (const svc of order.selectedServices) {
        b.text(svc.name).feed();
        const isIron = isIronServiceItem(svc);
        const svcWeight = isIron && hasIronWeight ? numIronWeight : (svc.weightKg || orderWeight);
        const displayQty = svc.qtyText || (
          svc.pricingModel === 'per_kg' || (svc.unit && svc.unit.toLowerCase() === 'kg')
            ? `${svcWeight > 0 ? svcWeight : (svc.quantity || 1)} kg`
            : `${svc.quantity || 1}x`
        );
        b.twoColumns(
          `  ${displayQty}`,
          formatRupiah(svc.amount || svc.price * (svc.quantity || 1))
        );
      }
    } else {
      b.text(order.serviceName).feed();
      const qtyText = orderWeight > 0 ? `${orderWeight} kg` : 'Satuan';
      const priceText = formatRupiah(
        order.totalAmount - (order.retailItems?.reduce((s, i) => s + (i.totalPrice || (i as any).subtotal || 0), 0) || 0)
      );
      b.twoColumns(`  ${qtyText}`, priceText);
    }

    const rawWeight = order.weightKg ?? (order as any).weight_kg;
    const numWeight = Number(rawWeight);
    const weightText = !isNaN(numWeight) && numWeight > 0 ? `${numWeight} kg` : '-';
    b.twoColumns('  Berat Timbangan', weightText);

    const hasIronSvc = order.ironOption || (order.selectedServices && order.selectedServices.some(s => isIronServiceItem(s)));
    if (hasIronSvc) {
      const ironWeightText = hasIronWeight ? `${numIronWeight} kg` : (weightText !== '-' ? weightText : '-');
      b.twoColumns('  Timbangan Gosok', ironWeightText);
    }

    if (order.ironOption && !hasIronWeight) {
      b.twoColumns('  Finishing', 'Setrika Rapi');
    }

    // 4. Item Retail (Sabun / Minuman / Snack) jika ada
    const validRetailItems = (order.retailItems || []).map((it: any) => {
      const name = it.name || it.item_name || '';
      const qty = Number(it.quantity ?? it.qty ?? 0);
      const unitPrice = Number(it.unitPrice ?? it.unit_price ?? 0);
      const totalPrice = Number(it.totalPrice ?? it.subtotal ?? (qty * unitPrice));
      return { name, quantity: qty, unitPrice, totalPrice };
    }).filter((it) => it.name.trim() !== '' && it.quantity > 0 && !isNaN(it.totalPrice));

    if (validRetailItems.length > 0) {
      b.feed();
      b.bold(true).text('TAMBAHAN / RETAIL:').feed().bold(false);
      for (const item of validRetailItems) {
        b.text(item.name).feed();
        b.twoColumns(`  ${item.quantity}x @${formatRupiah(item.unitPrice)}`, formatRupiah(item.totalPrice));
      }
    }

    b.divider();

    // 5. Total & Pembayaran
    b.bold(true);
    b.twoColumns('TOTAL TAGIHAN', formatRupiah(order.totalAmount));

    const isPaid = order.paymentStatus === 'paid';
    const statusLabel = isPaid ? 'LUNAS' : 'BELUM LUNAS';
    const methodLabel = isPaid ? getPaymentMethodLabel(order.paymentMethod, 'receipt') : '-';
    b.twoColumns('Status Bayar', isPaid ? `${statusLabel} (${methodLabel})` : statusLabel);

    if (order.amountPaid && order.amountPaid > 0) {
      b.bold(false);
      b.twoColumns('Jumlah Dibayar', formatRupiah(order.amountPaid));
      if (order.change && order.change > 0) {
        b.twoColumns('Kembalian', formatRupiah(order.change));
      }
    }

    if (order.notes) {
      b.alignLeft().bold(false);
      b.text(`Catatan: ${order.notes}`).feed();
    }

    // Feed lines past the serrated tear bar of Eppos EP-5881 (struk pendek & hemat kertas)
    b.feed(3);

    await this.write(b.build());
    return true;
  }

  /**
   * Print 58mm Closing Shift Slip (Struk Tutup Kasir)
   */
  public async printClosingSlipReceipt(data: {
    periodLabel: string;
    printTime: string;
    totalOrdersCount: number;
    totalLaundryKg: number;
    totalGrossRevenue: number;
    totalRealCashIn: number;
    totalPeriodExpenses: number;
    netCashIn: number;
    netProfit: number;
    totalUnpaidReceivables: number;
    cashAmount: number;
    qrisAmount: number;
    selfScanQrisAmount?: number;
    cashBalanceInDrawer: number;
    storeProfile: StoreProfile;
  }): Promise<boolean> {
    const b = new EscPosBuilder();
    const { storeProfile } = data;

    // 1. Header Toko
    b.init()
      .alignCenter()
      .bold(true)
      .doubleHeight(true)
      .text((storeProfile.storeName || 'WASHLY LAUNDRY').toUpperCase())
      .feed()
      .doubleHeight(false)
      .bold(false)
      .text('LAPORAN TUTUP KASIR')
      .feed();

    if (storeProfile.address) {
      b.text(storeProfile.address).feed();
    }

    b.divider();

    // 2. Info Periode & Waktu
    b.alignLeft().bold(false);
    b.twoColumns('Periode', data.periodLabel);
    b.twoColumns('Waktu Cetak', data.printTime);
    b.twoColumns('Total Nota', `${data.totalOrdersCount} Transaksi`);
    b.twoColumns('Total Berat', `${data.totalLaundryKg.toFixed(1)} Kg`);

    b.divider();

    // 3. Ringkasan Omzet & Keuangan
    b.bold(true);
    b.twoColumns('TOTAL OMZET', formatRupiah(data.totalGrossRevenue));
    b.twoColumns('UANG DITERIMA', formatRupiah(data.totalRealCashIn));
    b.bold(false);
    b.twoColumns('Pengeluaran Kas', `-${formatRupiah(data.totalPeriodExpenses)}`);
    b.bold(true);
    b.twoColumns('ARUS KAS BERSIH', formatRupiah(data.netCashIn));
    b.bold(false);
    b.twoColumns('Piutang Tertunda', formatRupiah(data.totalUnpaidReceivables));

    b.divider();

    // 4. Rekonsiliasi Kas Laci
    b.bold(true).text('REKONSILIASI KAS LACI:').feed().bold(false);
    b.twoColumns('1. Tunai di Laci', formatRupiah(data.cashAmount));
    b.twoColumns('2. Pengeluaran Tunai', `-${formatRupiah(data.totalPeriodExpenses)}`);
    b.bold(true);
    b.twoColumns('Sisa Kas di Laci', formatRupiah(data.cashBalanceInDrawer));
    b.bold(false);

    b.divider();

    // 5. Pembayaran Digital / Non-Tunai
    const selfScanAmt = data.selfScanQrisAmount || 0;
    b.bold(true).text('NON-TUNAI (DIGITAL):').feed().bold(false);
    b.twoColumns('QRIS (Toko)', formatRupiah(data.qrisAmount));
    b.twoColumns('Scan Qris Sendiri', formatRupiah(selfScanAmt));
    b.bold(true);
    b.twoColumns('Total Non-Tunai', formatRupiah(data.qrisAmount + selfScanAmt));
    b.bold(false);

    b.divider();

    // 6. Tanda Tangan Kasir
    b.alignCenter();
    b.text('Kasir Bertugas    Supervisor').feed(3);
    b.text('( ............ )  ( ............ )').feed();
    b.divider();
    b.text('Dicetak otomatis dari Washly POS').feed(4);

    await this.write(b.build());
    return true;
  }
}

/**
 * ESC/POS Binary Command Builder tailored for 58mm thermal printers (32 chars line width)
 */
class EscPosBuilder {
  private buffer: number[] = [];
  private readonly maxChars = 32;

  public init(): this {
    this.buffer.push(0x1b, 0x40); // ESC @
    return this;
  }

  public alignLeft(): this {
    this.buffer.push(0x1b, 0x61, 0x00); // ESC a 0
    return this;
  }

  public alignCenter(): this {
    this.buffer.push(0x1b, 0x61, 0x01); // ESC a 1
    return this;
  }

  public alignRight(): this {
    this.buffer.push(0x1b, 0x61, 0x02); // ESC a 2
    return this;
  }

  public bold(enable: boolean): this {
    this.buffer.push(0x1b, 0x45, enable ? 0x01 : 0x00); // ESC E n
    return this;
  }

  public doubleHeight(enable: boolean): this {
    this.buffer.push(0x1d, 0x21, enable ? 0x01 : 0x00); // GS ! n
    return this;
  }

  public feed(lines = 1): this {
    for (let i = 0; i < lines; i++) {
      this.buffer.push(0x0a); // LF
    }
    return this;
  }

  public text(str: string): this {
    // Strip non-ASCII characters & emojis to prevent gibberish on 58mm thermal printer firmware
    const sanitized = str.replace(/[^\x20-\x7E\n\r\t]/g, '');
    const bytes = new TextEncoder().encode(sanitized);
    for (const b of bytes) {
      this.buffer.push(b);
    }
    return this;
  }

  public divider(char = '-'): this {
    this.text(char.repeat(this.maxChars)).feed();
    return this;
  }

  /**
   * Two columns left and right justified within 32 character line
   */
  public twoColumns(left: string, right: string): this {
    const leftTrim = left.trim();
    const rightTrim = right.trim();
    const spaceCount = this.maxChars - leftTrim.length - rightTrim.length;

    if (spaceCount > 0) {
      this.text(leftTrim + ' '.repeat(spaceCount) + rightTrim).feed();
    } else {
      // If it doesn't fit in 32 chars, print on two lines
      this.text(leftTrim).feed();
      const pad = Math.max(0, this.maxChars - rightTrim.length);
      this.text(' '.repeat(pad) + rightTrim).feed();
    }
    return this;
  }

  /**
   * Print standard ESC/POS QR Code for 58mm POS thermal printers
   */
  public qrCode(data: string, moduleSize = 5): this {
    const textBytes = new TextEncoder().encode(data);
    const len = textBytes.length + 3;
    const pL = len % 256;
    const pH = Math.floor(len / 256);

    // 1. Select QR Model (Model 2)
    this.buffer.push(0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);

    // 2. Set module size (1-16, 5 is standard for 58mm POS thermal)
    this.buffer.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, Math.min(16, Math.max(1, moduleSize)));

    // 3. Set error correction level (49 = Level M, 15% recovery)
    this.buffer.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31);

    // 4. Store data in symbol storage area
    this.buffer.push(0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30);
    for (const b of textBytes) {
      this.buffer.push(b);
    }

    // 5. Print the QR code
    this.buffer.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);
    return this;
  }

  public build(): Uint8Array {
    return new Uint8Array(this.buffer);
  }
}

export const printerService = new PrinterService();
