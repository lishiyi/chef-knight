/**
 * Chef Knight — Google Apps Script Crash Log Receiver
 *
 * Setup (takes ~1 minute):
 * 1. Open your "Chef Knight Crash Logs" Google Sheet:
 *    https://docs.google.com/spreadsheets/d/1Tc4nrGB_cIOkZ-Ibunh17J6YXoYnRIUtttr39DjV7iU/edit
 * 2. Menu: Extensions -> Apps Script
 * 3. Paste this entire file into Code.gs and click Save.
 * 4. Click "Deploy" -> "New deployment" -> Type: "Web app":
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the resulting Web App URL (https://script.google.com/macros/s/.../exec)
 *    and set it as GitHub repository variable VITE_CRASH_WEBHOOK_URL.
 */

const SHEET_NAME = 'CrashLogs';
// Set to true to also email the spreadsheet owner on every crash report.
const SEND_EMAIL_NOTIFICATION = true;
// Max characters per cell (Google Sheets limit is 50,000).
const MAX_CELL_LEN = 45000;

function trimCell(val) {
  const s = val == null ? '' : String(val);
  return s.length > MAX_CELL_LEN ? s.slice(0, MAX_CELL_LEN) + '...[trimmed]' : s;
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];

    const buildId = data.build ? data.build.id || '' : '';
    const errName = data.error ? data.error.name || '' : '';
    const errMsg = data.error ? data.error.message || '' : '';
    const stack = data.error
      ? [data.error.stack || '', data.error.componentStack || ''].filter(Boolean).join('\n---\n')
      : '';
    const gameState = data.gameState ? JSON.stringify(data.gameState) : '';
    const envStr = data.env
      ? `${data.env.viewport || ''} @${data.env.dpr || 1}x | PWA=${Boolean(data.env.pwaStandalone)} | ${data.env.userAgent || ''}`
      : '';
    const crumbs = Array.isArray(data.breadcrumbs)
      ? data.breadcrumbs.map((b) => `[t+${b.tSec}s][${b.cat}] ${b.msg}`).join('\n')
      : '';

    sheet.appendRow([
      trimCell(data.timestamp || new Date().toISOString()),
      trimCell(data.reportId || ''),
      trimCell(buildId),
      trimCell(data.source || ''),
      trimCell(errName),
      trimCell(errMsg),
      trimCell(data.userNote || ''),
      trimCell(gameState),
      trimCell(envStr),
      trimCell(crumbs),
      trimCell(stack),
      trimCell(data.saveBase64 || ''),
    ]);

    if (SEND_EMAIL_NOTIFICATION) {
      const ownerEmail = Session.getEffectiveUser().getEmail();
      if (ownerEmail) {
        const subject = `[Chef Knight Crash][${data.source || 'unknown'}] ${errName}: ${errMsg}`.slice(0, 120);
        const body = [
          `Report ID: ${data.reportId || 'n/a'}`,
          `Build: ${buildId}`,
          `Source: ${data.source || 'n/a'}`,
          `User Note: ${data.userNote || '(none)'}`,
          `Error: ${errName}: ${errMsg}`,
          `Env: ${envStr}`,
          '',
          `Game State: ${gameState}`,
          '',
          'Recent Breadcrumbs:',
          crumbs,
          '',
          'Stack:',
          stack,
          '',
          `Sheet: ${ss.getUrl()}`,
        ].join('\n');
        MailApp.sendEmail(ownerEmail, subject, body);
      }
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, reportId: data.reportId || '' }),
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, service: 'chef-knight-crash-webhook' }),
  ).setMimeType(ContentService.MimeType.JSON);
}
