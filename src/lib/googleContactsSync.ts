import { ContactDoc } from '../types/calendar';
import { ContactPayloadInput } from './firestoreService';

const PEOPLE_API = 'https://people.googleapis.com/v1';

export interface GoogleContactGroup {
  resourceName: string; // e.g. contactGroups/123 or contactGroups/myContacts
  name: string;
  formattedName: string;
  groupType: string;
  memberCount: number;
}

export interface GoogleImportedContact {
  resourceName: string;
  etag: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  tags: string[];
  groupResourceNames: string[];
  notes: string;
  birthday?: { year: number; month: number; day: number } | null;
}

const SYSTEM_GROUP_HEBREW: Record<string, string> = {
  myContacts: 'אנשי הקשר שלי',
  starred: 'מועדפים (מסומנים בכוכב)',
  family: 'משפחה',
  friends: 'חברים',
  coworkers: 'עמיתים לעבודה',
};

function peopleHeaders(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
}

async function parseGoogleError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as {
      error?: { message?: string; status?: string; code?: number };
    };
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 401) {
      return 'פג תוקף ההרשאה ל-Google Contacts. יש לאשר גישה מחדש.';
    }
    if (res.status === 403) {
      return `אין הרשאה לגישה לאנשי הקשר של Google (${msg}). אם הרשאת אנשי הקשר טרם אושרה בחשבון, ניתן להשתמש בייבוא/ייצוא קובץ vCard או CSV.`;
    }
    return msg;
  } catch {
    return `שגיאת תקשורת מול Google Contacts (קוד ${res.status})`;
  }
}

export async function listGoogleContactGroups(
  accessToken: string
): Promise<GoogleContactGroup[]> {
  const groups: GoogleContactGroup[] = [];
  let pageToken = '';

  do {
    const url = new URL(`${PEOPLE_API}/contactGroups`);
    url.searchParams.set('pageSize', '200');
    url.searchParams.set('groupFields', 'name,groupType,memberCount');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), {
      headers: peopleHeaders(accessToken),
    });
    if (!res.ok) {
      throw new Error(await parseGoogleError(res));
    }
    const json = (await res.json()) as {
      contactGroups?: Array<{
        resourceName?: string;
        name?: string;
        formattedName?: string;
        groupType?: string;
        memberCount?: number;
      }>;
      nextPageToken?: string;
    };
    for (const g of json.contactGroups || []) {
      if (!g.resourceName) continue;
      // Skip system chatContacts/all/blocked unless helpful
      const rawId = g.resourceName.replace('contactGroups/', '');
      if (rawId === 'all' || rawId === 'chatContacts' || rawId === 'blocked') continue;
      const label =
        SYSTEM_GROUP_HEBREW[rawId] || g.formattedName || g.name || rawId;
      groups.push({
        resourceName: g.resourceName,
        name: g.name || label,
        formattedName: label,
        groupType: g.groupType || 'USER_CONTACT_GROUP',
        memberCount: Number(g.memberCount || 0),
      });
    }
    pageToken = json.nextPageToken || '';
  } while (pageToken);

  return groups;
}

export async function fetchGoogleContacts(
  accessToken: string
): Promise<{ groups: GoogleContactGroup[]; contacts: GoogleImportedContact[] }> {
  const groups = await listGoogleContactGroups(accessToken);
  const groupNameMap = new Map<string, string>();
  for (const g of groups) {
    if (g.resourceName !== 'contactGroups/myContacts') {
      groupNameMap.set(g.resourceName, g.formattedName);
    }
  }

  const contacts: GoogleImportedContact[] = [];
  let pageToken = '';

  do {
    const url = new URL(`${PEOPLE_API}/people/me/connections`);
    url.searchParams.set('pageSize', '1000');
    url.searchParams.set(
      'personFields',
      'names,emailAddresses,phoneNumbers,memberships,biographies,birthdays'
    );
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), {
      headers: peopleHeaders(accessToken),
    });
    if (!res.ok) {
      throw new Error(await parseGoogleError(res));
    }

    const json = (await res.json()) as {
      connections?: Array<{
        resourceName?: string;
        etag?: string;
        names?: Array<{
          givenName?: string;
          familyName?: string;
          displayName?: string;
        }>;
        emailAddresses?: Array<{ value?: string; metadata?: { primary?: boolean } }>;
        phoneNumbers?: Array<{ value?: string; metadata?: { primary?: boolean } }>;
        memberships?: Array<{
          contactGroupMembership?: { contactGroupResourceName?: string };
        }>;
        biographies?: Array<{ value?: string }>;
        birthdays?: Array<{ date?: { year?: number; month?: number; day?: number } }>;
      }>;
      nextPageToken?: string;
    };

    for (const p of json.connections || []) {
      const primaryName = p.names?.[0];
      let firstName = (primaryName?.givenName || '').trim();
      let lastName = (primaryName?.familyName || '').trim();
      if (!firstName && !lastName && primaryName?.displayName) {
        const parts = primaryName.displayName.trim().split(/\s+/);
        firstName = parts[0] || '';
        lastName = parts.slice(1).join(' ');
      }

      const emails = p.emailAddresses || [];
      const primaryEmail =
        emails.find((e) => e.metadata?.primary)?.value || emails[0]?.value || '';

      const phones = p.phoneNumbers || [];
      const primaryPhone =
        phones.find((ph) => ph.metadata?.primary)?.value || phones[0]?.value || '';

      if (!firstName && !lastName && !primaryEmail && !primaryPhone) {
        continue;
      }

      const groupResourceNames: string[] = [];
      const tags: string[] = [];
      for (const m of p.memberships || []) {
        const resName = m.contactGroupMembership?.contactGroupResourceName;
        if (resName) {
          groupResourceNames.push(resName);
          const tagLabel = groupNameMap.get(resName);
          if (tagLabel && !tags.includes(tagLabel)) {
            tags.push(tagLabel);
          }
        }
      }

      const bdayObj = p.birthdays?.find((b) => b.date?.month && b.date?.day)?.date;
      const birthday =
        bdayObj && bdayObj.month && bdayObj.day
          ? {
              year: Number(bdayObj.year || 0),
              month: Number(bdayObj.month),
              day: Number(bdayObj.day),
            }
          : null;

      contacts.push({
        resourceName: p.resourceName || '',
        etag: p.etag || '',
        firstName: firstName || primaryEmail || primaryPhone || 'ללא שם',
        lastName,
        email: primaryEmail.trim(),
        phone: primaryPhone.trim(),
        tags,
        groupResourceNames,
        notes: (p.biographies?.[0]?.value || '').trim().slice(0, 500),
        birthday,
      });
    }

    pageToken = json.nextPageToken || '';
  } while (pageToken);

  return { groups, contacts };
}

async function ensureGoogleContactGroup(
  accessToken: string,
  groupName: string
): Promise<string | null> {
  const cleanName = groupName.trim();
  if (!cleanName) return null;

  const groups = await listGoogleContactGroups(accessToken);
  const existing = groups.find(
    (g) =>
      g.groupType === 'USER_CONTACT_GROUP' &&
      (g.name.toLowerCase() === cleanName.toLowerCase() ||
        g.formattedName.toLowerCase() === cleanName.toLowerCase())
  );
  if (existing) return existing.resourceName;

  const createRes = await fetch(`${PEOPLE_API}/contactGroups`, {
    method: 'POST',
    headers: peopleHeaders(accessToken),
    body: JSON.stringify({
      contactGroup: { name: cleanName },
    }),
  });
  if (!createRes.ok) {
    throw new Error(await parseGoogleError(createRes));
  }
  const created = (await createRes.json()) as { resourceName?: string };
  return created.resourceName || null;
}

export async function exportContactsToGoogle(params: {
  accessToken: string;
  contacts: ContactDoc[];
  targetGroupName?: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<{
  created: number;
  updated: number;
  updatedRefs: Array<{ id: string; googleResourceName: string; googleEtag: string }>;
}> {
  const { accessToken, contacts, targetGroupName, onProgress } = params;
  if (contacts.length === 0) {
    return { created: 0, updated: 0, updatedRefs: [] };
  }

  let groupResourceName: string | null = null;
  if (targetGroupName && targetGroupName.trim()) {
    groupResourceName = await ensureGoogleContactGroup(accessToken, targetGroupName);
  }

  let created = 0;
  let updated = 0;
  const updatedRefs: Array<{ id: string; googleResourceName: string; googleEtag: string }> = [];
  const groupMemberResourceNames: string[] = [];

  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    const personBody: Record<string, unknown> = {
      names: [
        {
          givenName: c.firstName || '',
          familyName: c.lastName || '',
        },
      ],
      ...(c.email.trim() ? { emailAddresses: [{ value: c.email.trim() }] } : {}),
      ...(c.phone.trim() ? { phoneNumbers: [{ value: c.phone.trim() }] } : {}),
      ...(c.notes.trim() ? { biographies: [{ value: c.notes.trim(), contentType: 'TEXT_PLAIN' }] } : {}),
    };

    let doneOk = false;

    if (c.googleResourceName && c.googleEtag) {
      try {
        const updateUrl = new URL(`${PEOPLE_API}/${c.googleResourceName}:updateContact`);
        updateUrl.searchParams.set(
          'updatePersonFields',
          'names,emailAddresses,phoneNumbers,biographies'
        );
        const upRes = await fetch(updateUrl.toString(), {
          method: 'PATCH',
          headers: peopleHeaders(accessToken),
          body: JSON.stringify({
            etag: c.googleEtag,
            ...personBody,
          }),
        });
        if (upRes.ok) {
          const upJson = (await upRes.json()) as { resourceName?: string; etag?: string };
          const rn = upJson.resourceName || c.googleResourceName;
          const et = upJson.etag || c.googleEtag;
          updatedRefs.push({ id: c.id, googleResourceName: rn, googleEtag: et });
          groupMemberResourceNames.push(rn);
          updated++;
          doneOk = true;
        }
      } catch {
        // fallback to creating a new contact
      }
    }

    if (!doneOk) {
      const crRes = await fetch(`${PEOPLE_API}/people:createContact`, {
        method: 'POST',
        headers: peopleHeaders(accessToken),
        body: JSON.stringify(personBody),
      });
      if (!crRes.ok) {
        throw new Error(await parseGoogleError(crRes));
      }
      const crJson = (await crRes.json()) as { resourceName?: string; etag?: string };
      if (crJson.resourceName) {
        updatedRefs.push({
          id: c.id,
          googleResourceName: crJson.resourceName,
          googleEtag: crJson.etag || '',
        });
        groupMemberResourceNames.push(crJson.resourceName);
      }
      created++;
    }

    onProgress?.(i + 1, contacts.length);
  }

  if (groupResourceName && groupMemberResourceNames.length > 0) {
    for (let i = 0; i < groupMemberResourceNames.length; i += 500) {
      const chunk = groupMemberResourceNames.slice(i, i + 500);
      await fetch(`${PEOPLE_API}/${groupResourceName}/members:modify`, {
        method: 'POST',
        headers: peopleHeaders(accessToken),
        body: JSON.stringify({
          resourceNamesToAdd: chunk,
        }),
      });
    }
  }

  return { created, updated, updatedRefs };
}

// ---------- Offline File Export & Import (vCard .vcf & Google Contacts CSV) ----------

function escapeVCard(s: string): string {
  return (s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function generateVCardContent(contacts: ContactDoc[]): string {
  const blocks: string[] = [];
  for (const c of contacts) {
    const fn = [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.email || c.phone;
    blocks.push('BEGIN:VCARD');
    blocks.push('VERSION:3.0');
    blocks.push(`FN:${escapeVCard(fn)}`);
    blocks.push(`N:${escapeVCard(c.lastName)};${escapeVCard(c.firstName)};;;`);
    if (c.email.trim()) blocks.push(`EMAIL;TYPE=INTERNET:${c.email.trim()}`);
    if (c.phone.trim()) blocks.push(`TEL;TYPE=CELL:${c.phone.trim()}`);
    if (c.tags.length > 0) {
      blocks.push(`CATEGORIES:${c.tags.map(escapeVCard).join(',')}`);
    }
    if (c.notes.trim()) blocks.push(`NOTE:${escapeVCard(c.notes.trim())}`);
    blocks.push('END:VCARD');
  }
  return blocks.join('\r\n') + '\r\n';
}

function csvCell(v: string): string {
  const s = (v || '').replace(/"/g, '""');
  return `"${s}"`;
}

export function generateGoogleContactsCsv(contacts: ContactDoc[]): string {
  const header = [
    'First Name',
    'Last Name',
    'E-mail 1 - Value',
    'Phone 1 - Value',
    'Labels',
    'Notes',
  ];
  const rows = contacts.map((c) =>
    [
      csvCell(c.firstName),
      csvCell(c.lastName),
      csvCell(c.email),
      csvCell(c.phone),
      csvCell(c.tags.join(' ::: ')),
      csvCell(c.notes),
    ].join(',')
  );
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }, 1000);
}

export function parseVCardFile(rawText: string): ContactPayloadInput[] {
  const unfolded = rawText.replace(/\r?\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const out: ContactPayloadInput[] = [];

  for (const card of cards) {
    const lines = card.split(/\r?\n/);
    let fn = '';
    let firstName = '';
    let lastName = '';
    let email = '';
    let phone = '';
    let notes = '';
    const tags: string[] = [];

    for (const line of lines) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).toUpperCase();
      const val = line.slice(idx + 1).replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').trim();
      if (!val) continue;

      if (key === 'FN') fn = val;
      else if (key.startsWith('N;') || key === 'N') {
        const parts = val.split(';');
        lastName = (parts[0] || '').trim();
        firstName = (parts[1] || '').trim();
      } else if (key.startsWith('EMAIL') && !email) {
        email = val.slice(0, 160);
      } else if (key.startsWith('TEL') && !phone) {
        phone = val.slice(0, 40);
      } else if (key.startsWith('CATEGORIES')) {
        for (const t of val.split(',')) {
          const ct = t.trim();
          if (ct && !tags.includes(ct)) tags.push(ct);
        }
      } else if (key.startsWith('NOTE') && !notes) {
        notes = val.slice(0, 500);
      }
    }

    if (!firstName && !lastName && fn) {
      const parts = fn.trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    }
    if (!firstName && !lastName && !email && !phone) continue;

    out.push({
      firstName: firstName || email || phone || 'ללא שם',
      lastName,
      email,
      phone,
      tags,
      notes,
    });
  }
  return out;
}

function splitCsvLine(line: string): string[] {
  const res: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      res.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur);
  return res;
}

export function parseGoogleCsvFile(rawText: string): ContactPayloadInput[] {
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());

  const idxOf = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const firstIdx = idxOf(['first name', 'given name', 'שם פרטי']);
  const lastIdx = idxOf(['last name', 'family name', 'שם משפחה']);
  const nameIdx = idxOf(['name', 'שם מלא']);
  const emailIdx = idxOf(['e-mail 1 - value', 'email 1 - value', 'email', 'מייל', 'אימייל']);
  const phoneIdx = idxOf(['phone 1 - value', 'phone', 'mobile', 'טלפון', 'נייד']);
  const labelsIdx = idxOf(['labels', 'group membership', 'תגיות', 'קבוצות']);
  const notesIdx = idxOf(['notes', 'הערות']);

  const out: ContactPayloadInput[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    let firstName = firstIdx >= 0 ? (cols[firstIdx] || '').trim() : '';
    let lastName = lastIdx >= 0 ? (cols[lastIdx] || '').trim() : '';
    if (!firstName && !lastName && nameIdx >= 0) {
      const full = (cols[nameIdx] || '').trim();
      const parts = full.split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    }
    const email = emailIdx >= 0 ? (cols[emailIdx] || '').trim().slice(0, 160) : '';
    const phone = phoneIdx >= 0 ? (cols[phoneIdx] || '').trim().slice(0, 40) : '';
    const rawLabels = labelsIdx >= 0 ? (cols[labelsIdx] || '').trim() : '';
    const tags = rawLabels
      .split(/\s*:::\s*|[,;]/)
      .map((t) => t.replace(/^\*\s*/, '').trim())
      .filter((t) => t && t.toLowerCase() !== 'mycontacts');
    const notes = notesIdx >= 0 ? (cols[notesIdx] || '').trim().slice(0, 500) : '';

    if (!firstName && !lastName && !email && !phone) continue;
    out.push({
      firstName: firstName || email || phone || 'ללא שם',
      lastName,
      email,
      phone,
      tags: Array.from(new Set(tags)).slice(0, 25),
      notes,
    });
  }
  return out;
}
