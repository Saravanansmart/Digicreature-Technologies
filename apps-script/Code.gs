/**
 * Digicreature Technologies — lead intake
 *
 * Receives leads from BOTH the contact form and the "Digi" chatbot on
 * index.html and appends one row per lead to the Leads tab.
 *
 * Sheet: https://docs.google.com/spreadsheets/d/1Xrdgd0gTjNPJYHo_K1h3WN766dGqaxXopXUSE3lz1Go/edit
 *
 * DEPLOY
 *   1. Extensions → Apps Script in that spreadsheet, paste this file.
 *   2. Deploy → New deployment → type "Web app".
 *        Execute as:      Me
 *        Who has access:  Anyone
 *   3. Copy the /exec URL and set LEAD_ENDPOINT in index.html to it.
 *   4. Run testAppend() once to create headers and approve the auth scopes.
 *
 * The site reads this response: visitors only see "Thanks" when it says
 * ok:true, so always return ok:false if the row was not saved.
 *
 * EMAILS: notify() tells the team about each lead and acknowledges it to the
 * customer. If the deployed script has changed since this copy, just add
 * notify() and TEAM_EMAIL to it, call notify(payload) after appendRow(), and
 * deploy a new version of the SAME deployment so the /exec URL stays the same.
 */

var SHEET_ID  = '1Xrdgd0gTjNPJYHo_K1h3WN766dGqaxXopXUSE3lz1Go';
var TAB_NAME  = 'Leads';
var TEAM_EMAIL = 'digicreaturetechnologies@gmail.com';

// Column order — must stay in sync with buildLead() in index.html.
var HEADERS = [
  'Timestamp',   // A — ISO 8601 from the browser
  'Source',      // B — "Contact form" | "Chatbot (Digi)"
  'Name',        // C
  'Email',       // D
  'Phone',       // E
  'Company',     // F — blank for chatbot leads
  'Message',     // G
  'Page',        // H — path + query the lead came from
  'Referrer'     // I — document.referrer, or "direct"
];

function doPost(e) {
  try {
    var payload = parseBody(e);
    if (!payload) return json({ ok: false, error: 'Empty or unparseable body' });

    // Minimum viable lead: we need a way to reply.
    if (!payload.email && !payload.phone) {
      return json({ ok: false, error: 'Lead needs at least an email or a phone' });
    }

    var sheet = getSheet();
    sheet.appendRow([
      payload.timestamp || new Date().toISOString(),
      payload.source    || 'Unknown',
      payload.name      || '',
      payload.email     || '',
      payload.phone     || '',
      payload.company   || '',
      payload.message   || '',
      payload.page      || '',
      payload.referrer  || ''
    ]);

    var row = sheet.getLastRow();
    notify(payload);
    return json({ ok: true, row: row });
  } catch (err) {
    // Keep a trace in the Apps Script execution log — the browser can't see this.
    console.error('doPost failed: ' + err);
    return json({ ok: false, error: String(err) });
  }
}

/** Emails are a bonus: a failure here must never lose or reject a saved lead. */
function notify(payload) {
  if (!underLimit('team', 30)) return;
  try {
    MailApp.sendEmail({
      to: TEAM_EMAIL,
      subject: 'New enquiry from the website',
      body: ['name', 'phone', 'email', 'company', 'message', 'source', 'page']
        .map(function (k) { return k + ': ' + (payload[k] || '-'); }).join('\n')
    });
  } catch (err) {
    console.error('Team email failed: ' + err);
  }

  // Fixed wording only. Never echo what was typed, or the form could be used
  // to send someone else a message in our name.
  var email = String(payload.email || '').trim();
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) return;
  if (!underLimit('ack:' + email.toLowerCase().slice(0, 200), 1) || !underLimit('ack', 20)) return;
  try {
    MailApp.sendEmail({
      to: email,
      replyTo: TEAM_EMAIL,
      name: 'Digicreature Technologies',
      subject: 'We got your enquiry',
      body: 'Hello,\n\nThanks for getting in touch. Your enquiry has reached us. Our team will reach you within one hour to collect your requirements.\n\nIf you have anything to add, just reply to this email.\n\nDigicreature Technologies'
    });
  } catch (err) {
    console.error('Acknowledgement failed: ' + err);
  }
}

/** Allows max calls per key per hour, so nobody can use the form to flood inboxes. */
function underLimit(key, max) {
  var cache = CacheService.getScriptCache();
  var used = Number(cache.get(key) || 0);
  if (used >= max) return false;
  cache.put(key, String(used + 1), 3600);
  return true;
}

function doGet() {
  return json({ ok: true, service: 'Digicreature lead intake', tab: TAB_NAME });
}

/**
 * The site sends no custom headers, so the request body arrives
 * as text/plain — so read e.postData.contents directly rather than trusting the
 * declared type. Falls back to form-encoded params if posted that way.
 */
function parseBody(e) {
  if (!e) return null;
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      // not JSON — fall through to parameters
    }
  }
  if (e.parameter && Object.keys(e.parameter).length) return e.parameter;
  return null;
}

function getSheet() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(TAB_NAME);
  if (!sheet) sheet = ss.insertSheet(TAB_NAME);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length)
         .setFontWeight('bold')
         .setBackground('#FFE83D');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1, 180); // Timestamp
    sheet.setColumnWidth(7, 380); // Message
  }
  return sheet;
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor to create headers and grant permissions. */
function testAppend() {
  var res = doPost({
    postData: {
      contents: JSON.stringify({
        timestamp: new Date().toISOString(),
        source: 'Contact form',
        name: 'Test Lead',
        email: 'test@example.com',
        phone: '+91 90000 00000',
        company: 'Test Co.',
        message: 'Verifying the sheet mapping.',
        page: '/',
        referrer: 'direct'
      })
    }
  });
  Logger.log(res.getContent());
}
