import type { PaperSize } from '@pos/shared';
import { api } from './api';

export interface PrintableBill {
  id: string;
  billNumber: string;
  createdAt: string;
  customerName?: string | null;
  customerMobile?: string | null;
  subtotal: number;
  packagingTotal?: number;
  discountAmount: number;
  additionalCharges: number;
  gstEnabled: boolean;
  gstRatePercent: number;
  isInterstate?: boolean;
  taxableAmount?: number;
  taxAmount: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  tableNumber?: string | null;
  orderType?: string;
  discountReason?: string | null;
  roundOff: number;
  finalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  items: Array<{
    itemName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    remarks?: string | null;
  }>;
  packagingItems?: Array<{
    packagingName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    isFree?: boolean;
  }>;
  payments?: Array<{ method: string; amount: number }>;
  billPayments?: Array<{ method: string; amount: number; verificationStatus?: string }>;
  tipAmount?: number;
  changeReturned?: number;
  token?: { displayToken: string; tokenNumber: number } | null;
}

export interface BusinessPrintSettings {
  restaurantName: string;
  address: string;
  mobile: string;
  gstNumber?: string | null;
  currencySymbol: string;
  paperSize: PaperSize;
  printerName: string;
  printBridgeUrl?: string | null;
  silentPrintEnabled: boolean;
  receiptFooter: string;
}

function getPageWidthCss(paperSize: PaperSize): string {
  switch (paperSize) {
    case 'THERMAL_58':
      return '58mm';
    case 'THERMAL_80':
      return '80mm';
    case 'A5':
      return '148mm';
    case 'A4':
    default:
      return '210mm';
  }
}

export function buildBillHtml(bill: PrintableBill, settings: BusinessPrintSettings, isReprint = false): string {
  const cur = settings.currencySymbol || '₹';
  const width = getPageWidthCss(settings.paperSize);
  const isThermal = settings.paperSize === 'THERMAL_58' || settings.paperSize === 'THERMAL_80';
  const fontSize = settings.paperSize === 'THERMAL_58' ? '11px' : isThermal ? '12px' : '13px';
  const effectivePayments =
    bill.billPayments && bill.billPayments.length > 0
      ? bill.billPayments.filter((p) => p.verificationStatus !== 'FAILED')
      : bill.payments ?? [];

  const paymentRows =
    effectivePayments.length > 0
      ? effectivePayments
          .map(
            (p) =>
              `<tr><td>Paid (${p.method})</td><td style="text-align:right;">${cur}${p.amount.toFixed(2)}</td></tr>`
          )
          .join('')
      : `<tr><td>Paid</td><td style="text-align:right;">${cur}${bill.paidAmount.toFixed(2)}</td></tr>`;

  const rows = bill.items
    .map(
      (it, idx) => `
      <tr>
        <td style="padding:3px 2px;vertical-align:top;">${idx + 1}</td>
        <td style="padding:3px 2px;vertical-align:top;">
          <div>${it.itemName}</div>
          ${it.remarks ? `<div style="font-size:10px;color:#555;">Note: ${it.remarks}</div>` : ''}
        </td>
        <td style="padding:3px 3px;text-align:right;vertical-align:top;">${it.quantity}</td>
        <td style="padding:3px 3px;text-align:right;vertical-align:top;">${it.unitPrice.toFixed(2)}</td>
        <td style="padding:3px 0;text-align:right;vertical-align:top;font-weight:600;">${it.totalPrice.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const packagingRows = (bill.packagingItems ?? [])
    .map(
      (pk, idx) =>
        `<tr>
          <td style="padding:2px 2px;">P${idx + 1}</td>
          <td style="padding:2px 2px;">${pk.packagingName}</td>
          <td style="padding:2px 3px;text-align:right;">${pk.quantity}</td>
          <td style="padding:2px 3px;text-align:right;">${pk.isFree ? '0.00' : pk.unitPrice.toFixed(2)}</td>
          <td style="padding:2px 0;text-align:right;">${pk.isFree || pk.totalPrice === 0 ? 'FREE' : pk.totalPrice.toFixed(2)}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${bill.billNumber}</title>
  <style>
    @page { size: ${width} auto; margin: ${isThermal ? '2mm' : '10mm'}; }
    body { font-family: ${isThermal ? "'Courier New', monospace" : "system-ui, -apple-system, sans-serif"}; width: ${width}; margin: 0 auto; font-size: ${fontSize}; color: #111; }
    .center { text-align: center; }
    .line { border-top: 1px dashed #444; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    .totals td { padding: 2px 0; }
    .grand { font-size: 1.2em; font-weight: 700; }
    .terms { font-size: ${isThermal ? '9px' : '10px'}; color: #444; line-height: 1.35; }
  </style>
</head>
<body>
  <div class="center">
    <div style="font-size:1.25em;font-weight:800;text-transform:uppercase;">${settings.restaurantName}</div>
    <div>${settings.address}</div>
    <div>Ph No: ${settings.mobile}</div>
    ${bill.gstEnabled && settings.gstNumber ? `<div>GSTIN: ${settings.gstNumber}</div>` : ''}
    ${isReprint ? '<div style="font-weight:700;margin-top:4px;">*** DUPLICATE / REPRINT ***</div>' : ''}
  </div>
  <div class="line"></div>
  <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;">
    <span><strong>Bill No:</strong> ${bill.billNumber}</span>
    <span><strong>Date:</strong> ${new Date(bill.createdAt).toLocaleString()}</span>
  </div>
  <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;">
    ${bill.orderType ? `<span><strong>Type:</strong> ${bill.orderType}</span>` : ''}
    ${bill.tableNumber ? `<span><strong>Table:</strong> ${bill.tableNumber}</span>` : ''}
    ${bill.token ? `<span><strong>Token:</strong> ${bill.token.displayToken}</span>` : ''}
  </div>
  ${bill.customerName || bill.customerMobile ? `<div><strong>Customer:</strong> ${bill.customerName || 'Walk-in'} ${bill.customerMobile ? `(${bill.customerMobile})` : ''}</div>` : ''}
  <div class="line"></div>
  <table>
    <thead>
      <tr style="border-bottom:1px solid #444;">
        <th style="text-align:left;padding-bottom:3px;">Sl.No</th>
        <th style="text-align:left;padding-bottom:3px;">Items</th>
        <th style="text-align:right;padding-bottom:3px;">Qty</th>
        <th style="text-align:right;padding-bottom:3px;">Price</th>
        <th style="text-align:right;padding-bottom:3px;">Total</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
      ${packagingRows}
    </tbody>
  </table>
  <div class="line"></div>
  <table class="totals">
    <tr><td>Food Subtotal</td><td style="text-align:right;">${cur}${bill.subtotal.toFixed(2)}</td></tr>
    ${bill.packagingTotal && bill.packagingTotal > 0 ? `<tr><td>Packaging Charges</td><td style="text-align:right;">${cur}${bill.packagingTotal.toFixed(2)}</td></tr>` : ''}
    ${bill.discountAmount > 0 ? `<tr><td>Discount ${bill.discountReason ? `(${bill.discountReason})` : ''}</td><td style="text-align:right;">-${cur}${bill.discountAmount.toFixed(2)}</td></tr>` : ''}
    ${bill.additionalCharges > 0 ? `<tr><td>Additional Charges</td><td style="text-align:right;">${cur}${bill.additionalCharges.toFixed(2)}</td></tr>` : ''}
    ${
      bill.gstEnabled && bill.taxAmount > 0
        ? `<tr><td>Taxable Amount</td><td style="text-align:right;">${cur}${(bill.taxableAmount ?? bill.subtotal).toFixed(2)}</td></tr>` +
          (bill.isInterstate
            ? `<tr><td>IGST</td><td style="text-align:right;">${cur}${(bill.igstAmount ?? bill.taxAmount).toFixed(2)}</td></tr>`
            : `<tr><td>CGST</td><td style="text-align:right;">${cur}${(bill.cgstAmount ?? bill.taxAmount / 2).toFixed(2)}</td></tr>
               <tr><td>SGST</td><td style="text-align:right;">${cur}${(bill.sgstAmount ?? bill.taxAmount - bill.taxAmount / 2).toFixed(2)}</td></tr>`)
        : ''
    }
    ${bill.roundOff !== 0 ? `<tr><td>Round Off</td><td style="text-align:right;">${bill.roundOff.toFixed(2)}</td></tr>` : ''}
    <tr class="grand"><td>GRAND TOTAL</td><td style="text-align:right;">${cur}${bill.finalAmount.toFixed(2)}</td></tr>
    ${paymentRows}
    ${bill.changeReturned && bill.changeReturned > 0 ? `<tr><td>Change Returned</td><td style="text-align:right;">${cur}${bill.changeReturned.toFixed(2)}</td></tr>` : ''}
    ${bill.tipAmount && bill.tipAmount > 0 ? `<tr><td>Tip / Donation</td><td style="text-align:right;">${cur}${bill.tipAmount.toFixed(2)}</td></tr>` : ''}
    ${bill.balanceAmount > 0 ? `<tr><td>Balance Due</td><td style="text-align:right;font-weight:700;">${cur}${bill.balanceAmount.toFixed(2)}</td></tr>` : ''}
  </table>
  <div class="line"></div>
  <div style="margin-top:6px;">
    <div><strong>Acknowledgement:</strong> Received with thanks.</div>
    <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:${isThermal ? '10px' : '11px'};">
      <span>Customer Sign</span>
      <span>Authorized Signatory</span>
    </div>
  </div>
  <div class="line"></div>
  <div class="terms">
    <div><strong>Terms &amp; Conditions:</strong></div>
    <div>1. Please check items and balance before leaving the counter.</div>
    <div>2. Food once prepared/served cannot be returned or exchanged.</div>
    <div>3. All disputes subject to local jurisdiction.</div>
  </div>
  <div class="center" style="margin-top:6px;font-weight:600;">${settings.receiptFooter}</div>
</body>
</html>`;
}

export function buildTokenHtml(
  token: { displayToken: string; itemsSummary: string; customerName?: string | null; createdAt?: string },
  billNumber: string,
  settings: BusinessPrintSettings
): string {
  const width = getPageWidthCss(settings.paperSize);
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>Token ${token.displayToken}</title>
<style>@page { size: ${width} auto; margin: 2mm; } body { font-family: 'Courier New', monospace; width: ${width}; margin: 0 auto; font-size: 13px; }</style>
</head>
<body>
  <div style="text-align:center;">
    <div style="font-weight:700;">${settings.restaurantName}</div>
    <div style="font-size:24px;font-weight:800;margin:6px 0;border:2px solid #000;padding:4px;">${token.displayToken}</div>
    <div>Bill: ${billNumber}</div>
    ${token.customerName ? `<div>Customer: ${token.customerName}</div>` : ''}
    <div>${new Date(token.createdAt || Date.now()).toLocaleTimeString()}</div>
  </div>
  <div style="border-top:1px dashed #000;margin:6px 0;"></div>
  <div style="font-weight:700;">Items:</div>
  <div style="margin-top:4px;line-height:1.4;">${token.itemsSummary}</div>
</body>
</html>`;
}

export interface PrintDispatchResult {
  ok: boolean;
  mode: 'LOCAL_BRIDGE' | 'WINDOWS_SPOOLER' | 'BROWSER_DIALOG';
  message: string;
}

export async function printBillDocument(
  bill: PrintableBill,
  _settings: BusinessPrintSettings,
  isReprint = false
): Promise<PrintDispatchResult> {
  try {
    const res = await api.post<{
      printed: boolean;
      printerName?: string;
      mode?: 'LOCAL_BRIDGE' | 'WINDOWS_SPOOLER';
      reason?: string;
    }>(`/bills/${bill.id}/direct-print`, { isReprint });

    if (res.printed) {
      return {
        ok: true,
        mode: res.mode || 'WINDOWS_SPOOLER',
        message: `Printed directly to ${res.printerName || 'connected printer'}.`,
      };
    }

    return {
      ok: false,
      mode: 'WINDOWS_SPOOLER',
      message: res.reason || 'No physical printer connected. Bill saved — use Reprint when printer is connected.',
    };
  } catch (err: any) {
    return {
      ok: false,
      mode: 'WINDOWS_SPOOLER',
      message: `Direct print error (${err?.message || 'failed'}). Bill is saved safely — use Reprint.`,
    };
  }
}

export function openBrowserPrint(bill: PrintableBill, settings: BusinessPrintSettings, isReprint = false): boolean {
  return printHtmlSnippet(buildBillHtml(bill, settings, isReprint));
}

export function printHtmlSnippet(html: string): boolean {
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) return false;
    doc.open();
    doc.write(html);
    doc.close();
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe);
    }, 2000);
    return true;
  } catch {
    return false;
  }
}
