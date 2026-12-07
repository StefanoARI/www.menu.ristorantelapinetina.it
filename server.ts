import express from 'express';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { fullWineMenu } from './src/data/wineData.js';
import { fullBusinessLunchMenu } from './src/data/businessLunchData.js';
import { fullAllaCartaMenu } from './src/data/allaCartaData.js';
import { fullSerataBollitoMenu } from './src/data/serataBollitoData.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

const ALLOWED_ORIGINS = new Set([
  'https://ristorantelapinetina.it',
  'https://www.ristorantelapinetina.it',
  'https://menu.ristorantelapinetina.it',
  'http://ristorantelapinetina.it',
  'http://www.ristorantelapinetina.it',
  'http://menu.ristorantelapinetina.it',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173'
]);

app.use((req, res, next) => {
  res.removeHeader('X-Frame-Options');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://ristorantelapinetina.it https://www.ristorantelapinetina.it https://*.ristorantelapinetina.it http://ristorantelapinetina.it http://www.ristorantelapinetina.it;"
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

const PORT = process.env.PORT || 3000;

// Real SMTP Transporter configuration (loaded from environment variables)
const smtpHost = process.env.SMTP_HOST || '';
const smtpUser = process.env.SMTP_USER || '';
const smtpPass = process.env.SMTP_PASS || '';
const smtpTransporter = smtpHost && smtpUser && smtpPass
  ? nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      },
      tls: {
        rejectUnauthorized: process.env.SMTP_INSECURE_TLS !== 'true'
      }
    })
  : null;

const europeanAllergens = [
  {
    id: 1,
    name: "1. Cereali contenenti glutine (grano, segale, orzo, avena, farro, kamut)",
    subAllergens: ["Grano", "Segale", "Orzo", "Avena", "Farro", "Kamut"]
  },
  { id: 2, name: "2. Crostacei", subAllergens: [] },
  { id: 3, name: "3. Uova", subAllergens: [] },
  { id: 4, name: "4. Pesce", subAllergens: [] },
  { id: 5, name: "5. Arachidi", subAllergens: [] },
  { id: 6, name: "6. Soia", subAllergens: [] },
  {
    id: 7,
    name: "7. Latte e derivati (latte vaccino, latte ovino, latte caprino)",
    subAllergens: ["Latte vaccino", "Latte ovino", "Latte caprino"]
  },
  {
    id: 8,
    name: "8. Frutta a guscio (mandorle, noci, nocciole, anacardi, pistacchi)",
    subAllergens: ["Mandorle", "Noci", "Nocciole", "Anacardi", "Pistacchi"]
  },
  { id: 9, name: "9. Sedano", subAllergens: [] },
  { id: 10, name: "10. Senape", subAllergens: [] },
  { id: 11, name: "11. Sesamo", subAllergens: [] },
  {
    id: 12,
    name: "12. Anidride solforosa e solfiti (prodotto congelato, vino Bianco)",
    subAllergens: ["Prodotto congelato", "Vino Bianco"]
  },
  { id: 13, name: "13. Lupini", subAllergens: [] },
  {
    id: 14,
    name: "14. Molluschi (gasteropodi, bivalvi, cefalopodi)",
    subAllergens: ["Gasteropodi", "Bivalvi", "Cefalopodi"]
  }
];

interface AdminUser {
  id: string;
  username: string;
  email: string;
  role: string;
  password?: string;
}

let adminUsers: AdminUser[] = [
  { id: '1', username: 'assistenza@arimediagroup.it', email: 'assistenza@arimediagroup.it', role: 'Super Admin', password: process.env.ADMIN_DEV_PASSWORD || '' },
  { id: '2', username: 'risto114_gestore', email: 'assistenza@arimediagroup.it', role: 'Gestore', password: process.env.ADMIN_DEV_PASSWORD || '' }
];

let menuData: Record<string, any> = {
  alla_carta: fullAllaCartaMenu,
  business_lunch: fullBusinessLunchMenu,
  vini: fullWineMenu,
  serata_bollito: fullSerataBollitoMenu
};

let active2FACode: { code: string; username: string; email: string; expires: number; attempts: number } | null = null;
const activeSessions = new Map<string, { username: string; email: string; expiresAt: number }>();

const parseCookies = (cookieHeader?: string): Record<string, string> => {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
};

const getBearerToken = (req: express.Request): string => {
  const auth = req.headers.authorization || '';
  const match = auth.match(/^Bearer\s+([a-f0-9]{32,128})$/i);
  return match ? match[1] : '';
};

const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

const getAuthenticatedSession = (req: express.Request, requireBearer: boolean) => {
  const cookies = parseCookies(req.headers.cookie);
  const cookieSid = cookies['pinetina_sid'] || '';
  const bearer = getBearerToken(req);

  const token = bearer || cookieSid;
  if (!token) return null;
  if (requireBearer && (!bearer || !cookieSid || !safeEqual(bearer, cookieSid))) {
    return null;
  }
  if (bearer && cookieSid && !safeEqual(bearer, cookieSid)) {
    return null;
  }

  const sess = activeSessions.get(token);
  if (!sess || sess.expiresAt <= Date.now()) {
    if (sess) activeSessions.delete(token);
    return null;
  }
  return { token, ...sess };
};

const requireAdminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const sess = getAuthenticatedSession(req, true);
  if (!sess) {
    return res.status(401).json({ success: false, error: 'Autenticazione richiesta o sessione scaduta.' });
  }
  next();
};

const sanitizeUsers = () => adminUsers.map(({ id, username, email, role }) => ({ id, username, email, role }));

const maskEmail = (email: string): string => {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const prefix = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${prefix}***@${domain}`;
};

app.get('/api/menus', (req, res) => {
  const sess = getAuthenticatedSession(req, false);
  res.json({
    menus: menuData,
    allergens: europeanAllergens,
    users: sess ? sanitizeUsers() : []
  });
});

app.get('/api/menus/:type', (req, res) => {
  const rawType = req.params.type;
  const type = decodeURIComponent(rawType).trim();
  const matchedKey = Object.keys(menuData).find(k => k === type || k.toLowerCase() === type.toLowerCase());
  if (matchedKey && menuData[matchedKey]) {
    res.json({ menu: menuData[matchedKey], allergens: europeanAllergens });
  } else {
    res.status(404).json({ error: 'Menu not found' });
  }
});

app.post('/api/menus/:type', requireAdminAuth, (req, res) => {
  const rawType = req.params.type;
  const type = decodeURIComponent(rawType).trim();
  if (!/^[a-zA-Z0-9_-]{1,50}$/.test(type)) {
    return res.status(400).json({ success: false, error: 'Chiave menù non valida' });
  }
  const updatedMenu = req.body;
  if (!updatedMenu || typeof updatedMenu.title !== 'string' || !Array.isArray(updatedMenu.categories)) {
    return res.status(400).json({ success: false, error: 'Struttura menù non valida' });
  }
  const matchedKey = Object.keys(menuData).find(k => k === type || k.toLowerCase() === type.toLowerCase()) || type;
  menuData[matchedKey] = updatedMenu;
  res.json({ success: true, menu: menuData[matchedKey] });
});

app.post('/api/menus', requireAdminAuth, (req, res) => {
  const { key, title, slug, seoTitle, seoDescription } = req.body;
  if (!key || !title || !slug) {
    return res.status(400).json({ error: 'Parametri mancanti' });
  }
  const cleanKey = String(key).trim();
  if (!/^[a-zA-Z0-9_-]{1,50}$/.test(cleanKey)) {
    return res.status(400).json({ error: 'Chiave menù non valida' });
  }
  if (menuData[cleanKey]) {
    return res.status(400).json({ error: 'Esiste già un menù con questa chiave' });
  }

  menuData[cleanKey] = {
    title,
    slug,
    seoTitle: seoTitle || title + " | Ristorante La Pinetina",
    seoDescription: seoDescription || "Esplora il nostro menù ufficiale.",
    categories: [
      {
        id: "default_cat",
        name: "Portate Principali",
        description: "Seleziona i piatti del menù",
        items: [
          { id: "i1", name: "Piatto Esempio", description: "Descrizione", price: "15.00", allergens: [], isFeatured: false, extras: [] }
        ]
      }
    ]
  };

  res.json({ success: true, menus: menuData });
});

app.delete('/api/menus/:type', requireAdminAuth, (req, res) => {
  const rawType = req.params.type;
  const type = decodeURIComponent(rawType).trim();
  if (!/^[a-zA-Z0-9_-]{1,50}$/.test(type)) {
    return res.status(400).json({ error: 'Chiave menù non valida' });
  }
  if (Object.keys(menuData).length <= 1) {
    return res.status(400).json({ error: 'Deve rimanere almeno un menù attivo nel sistema.' });
  }
  const matchedKey = Object.keys(menuData).find(k => k === type || k.toLowerCase() === type.toLowerCase());
  if (matchedKey && menuData[matchedKey]) {
    delete menuData[matchedKey];
    res.json({ success: true, menus: menuData });
  } else {
    res.status(404).json({ error: 'Menù non trovato' });
  }
});

app.get('/api/users', requireAdminAuth, (req, res) => {
  res.json({ success: true, users: sanitizeUsers() });
});

app.post('/api/users', requireAdminAuth, (req, res) => {
  const { username, email, role, password } = req.body;
  const cleanUsername = String(username || '').trim();
  const cleanEmail = String(email || '').trim();
  const cleanPassword = String(password || '').trim();

  if (!cleanUsername || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Username ed email valida sono obbligatori' });
  }
  if (cleanPassword.length < 10) {
    return res.status(400).json({ error: 'La password deve contenere almeno 10 caratteri' });
  }
  if (adminUsers.some(u => u.username.toLowerCase() === cleanUsername.toLowerCase())) {
    return res.status(409).json({ error: 'Esiste già un utente con questo username' });
  }

  const newUser = {
    id: String(Date.now()),
    username: cleanUsername,
    email: cleanEmail,
    role: role || 'Gestore',
    password: cleanPassword
  };
  adminUsers.push(newUser);
  res.json({ success: true, users: sanitizeUsers() });
});

app.delete('/api/users/:id', requireAdminAuth, (req, res) => {
  const id = req.params.id;
  const target = adminUsers.find(u => u.id === id);
  if (!target) {
    return res.status(404).json({ error: 'Utente non trovato' });
  }
  if (['assistenza@arimediagroup.it', 'risto114_gestore'].includes(target.username.toLowerCase())) {
    return res.status(403).json({ error: 'Impossibile eliminare un amministratore principale' });
  }
  adminUsers = adminUsers.filter(u => u.id !== id);
  res.json({ success: true, users: sanitizeUsers() });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const cleanUser = (username || '').trim().toLowerCase();
  const cleanPass = (password || '').trim();
  const matchedUser = adminUsers.find(u => u.username.toLowerCase() === cleanUser || u.email.toLowerCase() === cleanUser);

  // Check password validity against configured dev password or per-user password
  const envPass = process.env.ADMIN_DEV_PASSWORD || '';
  const userPassMatch = matchedUser?.password ? matchedUser.password === cleanPass : false;
  const isPassValid = Boolean(cleanPass) && ((Boolean(envPass) && cleanPass === envPass) || userPassMatch);

  const isUserValid = Boolean(matchedUser) || ['assistenza@arimediagroup.it', 'risto114_gestore', 'gestore', 'admin'].includes(cleanUser);
  const isMatch = isUserValid && isPassValid;

  if (isMatch) {
    const code = crypto.randomInt(100000, 1000000).toString();
    const targetEmail = matchedUser?.email || 'assistenza@arimediagroup.it';
    active2FACode = {
      code,
      username: matchedUser?.username || username.trim(),
      email: targetEmail,
      expires: Date.now() + 15 * 60 * 1000,
      attempts: 0
    };

    // Send real email via SMTP if configured
    if (smtpTransporter) {
      try {
        await smtpTransporter.sendMail({
          from: `"Ristorante La Pinetina" <${smtpUser}>`,
          to: targetEmail,
          subject: `Codice di Verifica 2FA: ${code} - Ristorante La Pinetina`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff;">
              <div style="text-align: center; margin-bottom: 20px;">
                <h2 style="color: #27684a; margin: 0; font-size: 24px;">Ristorante La Pinetina</h2>
                <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Pannello di Gestione Menù Digitali</p>
              </div>
              <p style="font-size: 15px; color: #374151;">Gentile Gestore,</p>
              <p style="font-size: 15px; color: #374151;">È stato richiesto l'accesso all'Area Riservata. Utilizza il seguente codice temporaneo a 6 cifre per completare l'autenticazione:</p>
              <div style="font-size: 32px; font-weight: bold; color: #27684a; letter-spacing: 6px; margin: 25px 0; padding: 18px; background: #f0fdf4; border: 2px dashed #27684a; text-align: center; border-radius: 10px;">
                ${code}
              </div>
              <p style="font-size: 13px; color: #9ca3af; line-height: 1.5;">Il codice scadrà tra 15 minuti. Se non sei stato tu a richiedere questo codice, ti preghiamo di ignorare questo messaggio.</p>
            </div>
          `
        });
        console.log(`[SMTP] Email successfully sent to ${maskEmail(targetEmail)}`);
      } catch (smtpErr) {
        console.error('[SMTP Error]: Could not send email', smtpErr);
      }
    } else {
      console.warn('[SMTP Warning]: SMTP environment variables not configured.');
    }

    res.json({ success: true, requires2FA: true, email: maskEmail(targetEmail) });
  } else {
    res.status(401).json({ error: 'Credenziali non valide.' });
  }
});

app.post('/api/auth/verify-2fa', (req, res) => {
  const { code } = req.body;
  const cleanCode = (code || '').trim();
  if (!active2FACode || active2FACode.expires < Date.now()) {
    active2FACode = null;
    return res.status(400).json({ error: 'Codice 2FA scaduto o non richiesto.' });
  }
  active2FACode.attempts += 1;
  if (active2FACode.attempts > 5) {
    active2FACode = null;
    return res.status(429).json({ error: 'Troppi tentativi errati. Ripeti il login.' });
  }
  if (cleanCode && safeEqual(cleanCode, active2FACode.code)) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
    const { username, email } = active2FACode;
    active2FACode = null;
    activeSessions.set(token, { username, email, expiresAt });

    const isProd = process.env.NODE_ENV === 'production';
    res.setHeader(
      'Set-Cookie',
      `pinetina_sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${isProd ? '; Secure' : ''}`
    );
    res.json({ success: true, token, username });
  } else {
    res.status(400).json({ error: 'Codice 2FA errato.' });
  }
});

app.get('/api/auth/session', (req, res) => {
  const sess = getAuthenticatedSession(req, false);
  if (!sess) {
    return res.status(401).json({ success: false, authenticated: false });
  }
  res.json({ success: true, authenticated: true, username: sess.username });
});

app.post('/api/auth/logout', (req, res) => {
  const sess = getAuthenticatedSession(req, false);
  if (sess) {
    activeSessions.delete(sess.token);
  }
  res.setHeader('Set-Cookie', 'pinetina_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ success: true });
});

app.get('/api/export-php', requireAdminAuth, (req, res) => {
  res.json({
    success: true,
    message: 'PHP backend ready for deployment'
  });
});

if (process.env.NODE_ENV !== 'production') {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({ server: { middlewareMode: true } });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
