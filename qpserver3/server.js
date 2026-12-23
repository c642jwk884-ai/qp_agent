"use strict";

/*
 * QazaqPrime — сервер (Node.js, сыртқы кітапханасыз).
 * Іске қосу:  node server.js   →   http://localhost:3000
 *
 * Не істейді:
 *  1) public/ ішіндегі сайт файлдарын береді (HTML, CSS, JS);
 *  2) жүктелген фотоларды береді (/uploads/...);
 *  3) API береді: тіркелу, кіру, профиль, пәтерлер (қосу, өшіру, қаралым санағыш);
 *  4) деректерді data/db.json файлында сақтайды (қарапайым база).
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");
const SEED_FILE = path.join(DATA_DIR, "seed.json");

const SESSION_COOKIE = "qp_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 100 * 1024;          // әдеттегі сұраныс
const MAX_UPLOAD_BODY_BYTES = 8 * 1024 * 1024; // пәтер қосу (фотолармен)
const MAX_PHOTO_BYTES = 1024 * 1024;        // бір фото
const MAX_PHOTOS = 6;

const ROLES = ["tenant", "landlord", "agency"];            // сатып алушы / сатушы / агенттік
const CONDITIONS = ["Жөндеусіз", "Косметикалық жөндеу", "Евроремонт", "Дизайнерлік жөндеу"];
const FURNITURE = ["Жиһазсыз", "Ішінара жиһазды", "Толық жиһазды"];

const DEFAULT_PHOTOS = [
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=900&q=80"
];

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".ico": "image/x-icon"
};

/* ------------------------------ База деректер ------------------------------ */

function saveDb(data) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, DB_FILE); // файл жартылай жазылып қалмауы үшін
}

function loadDb() {
    if (fs.existsSync(DB_FILE)) {
        try {
            const existing = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
            // Ескі нұсқадағы базаны жаңа өрістермен толықтыру
            existing.apartments.forEach(a => {
                if (a.views === undefined) a.views = 0;
                if (!a.createdAt) a.createdAt = new Date().toISOString();
                if (!a.floor) a.floor = 1;
                if (!a.floors) a.floors = 5;
                if (!a.condition) a.condition = CONDITIONS[1];
                if (!a.furniture) a.furniture = FURNITURE[0];
            });
            return existing;
        } catch (e) {
            const backup = `${DB_FILE}.broken-${Date.now()}`;
            fs.copyFileSync(DB_FILE, backup);
            console.error(`db.json бүлінген, көшірмесі сақталды: ${backup}. Жаңа база жасалады.`);
        }
    }
    const now = Date.now();
    const apartments = JSON.parse(fs.readFileSync(SEED_FILE, "utf8")).map(a => {
        const { daysAgo, ...rest } = a;
        return { ...rest, createdAt: new Date(now - (daysAgo || 0) * 86400000).toISOString() };
    });
    const fresh = { users: [], sessions: {}, apartments };
    saveDb(fresh);
    return fresh;
}

const db = loadDb();

/* ------------------------------ Құпиясөз және сессия ------------------------------ */

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
    const hash = crypto.scryptSync(password, salt, 64).toString("hex");
    return { salt, hash };
}

function checkPassword(password, user) {
    const { hash } = hashPassword(password, user.salt);
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.hash, "hex"));
}

const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");

function normalizePhone(raw) {
    let digits = String(raw || "").replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("8")) digits = "7" + digits.slice(1);
    return digits;
}

function publicUser(user) {
    return {
        id: user.id,
        name: user.name,
        agencyName: user.agencyName || "",
        phone: user.phone,
        role: user.role,
        registeredAt: user.registeredAt
    };
}

function parseCookies(req) {
    const out = {};
    (req.headers.cookie || "").split(";").forEach(part => {
        const i = part.indexOf("=");
        if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    });
    return out;
}

function createSession(res, userId) {
    const token = crypto.randomBytes(32).toString("hex");
    db.sessions[sha256(token)] = { userId, expires: Date.now() + SESSION_TTL_MS };
    saveDb(db);
    res.setHeader("Set-Cookie",
        `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`);
}

function clearCookie(res) {
    res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function destroySession(req, res) {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (token) {
        delete db.sessions[sha256(token)];
        saveDb(db);
    }
    clearCookie(res);
}

function getCurrentUser(req) {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (!token) return null;
    const key = sha256(token);
    const session = db.sessions[key];
    if (!session) return null;
    if (session.expires < Date.now()) {
        delete db.sessions[key];
        saveDb(db);
        return null;
    }
    return db.users.find(u => u.id === session.userId) || null;
}

/* Кіру әрекеттерін шектеу (құпиясөзді іріктеп табудан қорғау) */
const failedLogins = new Map();
function tooManyAttempts(ip) {
    const rec = failedLogins.get(ip);
    return !!rec && rec.count >= 10 && Date.now() - rec.first < 10 * 60 * 1000;
}
function registerFailure(ip) {
    const rec = failedLogins.get(ip);
    if (!rec || Date.now() - rec.first >= 10 * 60 * 1000) failedLogins.set(ip, { count: 1, first: Date.now() });
    else rec.count++;
}

/* ------------------------------ Көмекші функциялар ------------------------------ */

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
        "Cache-Control": "no-store"
    });
    res.end(body);
}

function readJsonBody(req, limit = MAX_BODY_BYTES) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on("data", chunk => {
            size += chunk.length;
            if (size > limit) {
                reject(new HttpError(413, "Сұраныс тым үлкен (фото көлемін азайтыңыз)."));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => {
            if (!chunks.length) return resolve({});
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            } catch (e) {
                reject(new HttpError(400, "Деректер форматы дұрыс емес."));
            }
        });
        req.on("error", reject);
    });
}

const text = (value, max) => String(value ?? "").trim().slice(0, max);
const nextId = (list, start) => (list.length ? Math.max(...list.map(x => x.id)) + 1 : start);

/* Фотоны тексеріп, файл ретінде сақтау. data:image/jpeg;base64,... → /uploads/1234-0.jpg */
function savePhoto(dataUrl, aptId, index) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
    if (!m) throw new HttpError(400, "Фото форматы дұрыс емес (JPG, PNG немесе WebP).");
    const buf = Buffer.from(m[2], "base64");
    if (buf.length > MAX_PHOTO_BYTES) throw new HttpError(413, "Бір фото 1 МБ-тан аспауы керек.");

    // Файлдың шын мазмұнын тексеру (атауы емес, алғашқы байттары бойынша)
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf.slice(0, 4).toString("hex") === "89504e47";
    const isWebp = buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP";
    if (!(isJpeg || isPng || isWebp)) throw new HttpError(400, "Бұл файл сурет емес.");

    const ext = isJpeg ? "jpg" : isPng ? "png" : "webp";
    const name = `${aptId}-${index}.${ext}`;
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    return `/uploads/${name}`;
}

function deleteUploads(apt) {
    (apt.images || []).forEach(url => {
        if (typeof url === "string" && url.startsWith("/uploads/")) {
            const file = path.join(UPLOAD_DIR, path.basename(url));
            fs.rm(file, { force: true }, () => {});
        }
    });
}

/* ------------------------------ API ------------------------------ */

async function handleApi(req, res, pathname) {
    const method = req.method;

    // CSRF-тен қорғау: өзгертетін сұраныстарда арнайы тақырып міндетті
    if (method !== "GET" && req.headers["x-requested-with"] !== "qazaqprime") {
        throw new HttpError(403, "Рұқсат жоқ.");
    }

    if (method === "GET" && pathname === "/api/me") {
        const user = getCurrentUser(req);
        return sendJson(res, 200, { user: user ? publicUser(user) : null });
    }

    if (method === "GET" && pathname === "/api/apartments") {
        return sendJson(res, 200, { apartments: db.apartments });
    }

    /* ----- Тіркелу / кіру / шығу ----- */

    if (method === "POST" && pathname === "/api/register") {
        const body = await readJsonBody(req);
        const name = text(body.name, 60);
        const phone = normalizePhone(body.phone);
        const password = String(body.password || "");
        const role = ROLES.includes(body.role) ? body.role : "tenant";
        const agencyName = role === "agency" ? text(body.agencyName, 80) : "";

        if (!name) throw new HttpError(400, "Аты-жөніңізді енгізіңіз.");
        if (role === "agency" && !agencyName) throw new HttpError(400, "Агенттіктің атауын енгізіңіз.");
        if (phone.length < 10 || phone.length > 15) throw new HttpError(400, "Телефон нөмірін дұрыс енгізіңіз.");
        if (password.length < 6 || password.length > 100) throw new HttpError(400, "Құпиясөз кемінде 6 таңба болуы керек.");
        if (db.users.some(u => u.phoneDigits === phone)) throw new HttpError(409, "Бұл нөмірмен тіркелген пайдаланушы бар. «Кіру» бөлімін қолданыңыз.");

        const { salt, hash } = hashPassword(password);
        const user = {
            id: nextId(db.users, 1),
            name,
            agencyName,
            phone: text(body.phone, 25),
            phoneDigits: phone,
            role,
            salt,
            hash,
            registeredAt: new Date().toISOString().slice(0, 10)
        };
        db.users.push(user);
        createSession(res, user.id); // saveDb ішінде шақырылады
        return sendJson(res, 201, { user: publicUser(user) });
    }

    if (method === "POST" && pathname === "/api/login") {
        const ip = req.socket.remoteAddress || "unknown";
        if (tooManyAttempts(ip)) throw new HttpError(429, "Тым көп әрекет. 10 минуттан кейін қайталаңыз.");

        const body = await readJsonBody(req);
        const phone = normalizePhone(body.phone);
        const user = db.users.find(u => u.phoneDigits === phone);

        if (!user || !checkPassword(String(body.password || ""), user)) {
            registerFailure(ip);
            throw new HttpError(401, "Телефон нөмірі немесе құпиясөз қате.");
        }
        failedLogins.delete(ip);
        createSession(res, user.id);
        return sendJson(res, 200, { user: publicUser(user) });
    }

    if (method === "POST" && pathname === "/api/logout") {
        destroySession(req, res);
        return sendJson(res, 200, { ok: true });
    }

    /* ----- Профиль ----- */

    if (method === "PUT" && pathname === "/api/me") {
        const user = getCurrentUser(req);
        if (!user) throw new HttpError(401, "Алдымен жүйеге кіріңіз.");
        const body = await readJsonBody(req);
        const name = text(body.name, 60);
        if (!name) throw new HttpError(400, "Аты-жөніңізді енгізіңіз.");
        user.name = name;
        if (user.role === "agency") {
            const agencyName = text(body.agencyName, 80);
            if (!agencyName) throw new HttpError(400, "Агенттіктің атауын енгізіңіз.");
            user.agencyName = agencyName;
        }
        saveDb(db);
        return sendJson(res, 200, { user: publicUser(user) });
    }

    // Барлық құрылғылардан шығу: осы пайдаланушының барлық сессиясы жойылады
    if (method === "POST" && pathname === "/api/logout-all") {
        const user = getCurrentUser(req);
        if (!user) throw new HttpError(401, "Алдымен жүйеге кіріңіз.");
        Object.keys(db.sessions).forEach(key => {
            if (db.sessions[key].userId === user.id) delete db.sessions[key];
        });
        saveDb(db);
        clearCookie(res);
        return sendJson(res, 200, { ok: true });
    }

    /* ----- Пәтерлер ----- */

    if (method === "POST" && pathname === "/api/apartments") {
        const user = getCurrentUser(req);
        if (!user) throw new HttpError(401, "Алдымен жүйеге кіріңіз.");
        if (user.role === "tenant") throw new HttpError(403, "Хабарландыру қосу үшін «Сатушы» немесе «Агенттік» аккаунты қажет.");

        const b = await readJsonBody(req, MAX_UPLOAD_BODY_BYTES);
        const price = Number(b.price);
        const rooms = Number(b.rooms);
        const area = Number(b.area);
        const floor = Number(b.floor);
        const floors = Number(b.floors);
        const contactPhone = text(b.contactPhone, 25) || user.phone;
        const contactDigits = normalizePhone(contactPhone);
        const photos = Array.isArray(b.photos) ? b.photos : [];

        const city = text(b.city, 60);
        const district = text(b.district, 150);
        const address = text(b.address, 200);
        const description = text(b.description, 2000);
        const microdistrict = text(b.microdistrict, 100);

        if (!city || !district || !address || !description) throw new HttpError(400, "Барлық міндетті өрістерді толтырыңыз.");
        if (!(price > 0 && price <= 1e11)) throw new HttpError(400, "Баға нөлден үлкен болуы керек.");
        if (!(Number.isInteger(rooms) && rooms >= 1 && rooms <= 10)) throw new HttpError(400, "Бөлме саны 1-ден 10-ға дейін болуы керек.");
        if (!(area > 0 && area <= 10000)) throw new HttpError(400, "Ауданы нөлден үлкен болуы керек.");
        if (!(Number.isInteger(floor) && floor >= 1 && floor <= 100)) throw new HttpError(400, "Қабатты дұрыс көрсетіңіз.");
        if (!(Number.isInteger(floors) && floors >= floor && floors <= 100)) throw new HttpError(400, "Қабаттылық қабаттан кем болмауы керек.");
        if (!CONDITIONS.includes(b.condition)) throw new HttpError(400, "Пәтер күйін таңдаңыз.");
        if (!FURNITURE.includes(b.furniture)) throw new HttpError(400, "Жиһаз туралы ақпаратты таңдаңыз.");
        if (contactDigits.length < 10 || contactDigits.length > 15) throw new HttpError(400, "Байланыс телефонын дұрыс енгізіңіз.");
        if (photos.length > MAX_PHOTOS) throw new HttpError(400, `Ең көбі ${MAX_PHOTOS} фото жүктеуге болады.`);

        const id = nextId(db.apartments, 1001);
        const images = photos.length ? photos.map((p, i) => savePhoto(p, id, i)) : DEFAULT_PHOTOS;
        const dealType = b.dealType === "buy" ? "buy" : "rent";
        const shortPlace = microdistrict || district.split(" (")[0];

        const apt = {
            id,
            dealType,
            city,
            district,
            microdistrict,
            title: `${rooms} бөлмелі пәтер, ${area} м², ${shortPlace}`,
            address,
            price,
            rooms,
            area,
            floor,
            floors,
            condition: b.condition,
            furniture: b.furniture,
            maxPeople: dealType === "rent" ? "Келісім бойынша" : "—",
            landlordName: user.role === "agency" ? user.agencyName : user.name,
            ownerType: user.role,
            ownerId: user.id,
            phone: contactPhone,
            whatsapp: contactDigits,
            images,
            description,
            views: 0,
            createdAt: new Date().toISOString()
        };

        db.apartments.unshift(apt);
        saveDb(db);
        return sendJson(res, 201, { apartment: apt });
    }

    // Қаралым санағышы: бет ашылғанда +1
    const viewMatch = pathname.match(/^\/api\/apartments\/(\d+)\/view$/);
    if (method === "POST" && viewMatch) {
        const apt = db.apartments.find(a => a.id === Number(viewMatch[1]));
        if (!apt) throw new HttpError(404, "Хабарландыру табылмады.");
        apt.views = (apt.views || 0) + 1;
        saveDb(db);
        return sendJson(res, 200, { views: apt.views });
    }

    const delMatch = pathname.match(/^\/api\/apartments\/(\d+)$/);
    if (method === "DELETE" && delMatch) {
        const user = getCurrentUser(req);
        if (!user) throw new HttpError(401, "Алдымен жүйеге кіріңіз.");
        const id = Number(delMatch[1]);
        const idx = db.apartments.findIndex(a => a.id === id);
        if (idx === -1) throw new HttpError(404, "Хабарландыру табылмады.");
        if (db.apartments[idx].ownerId !== user.id) throw new HttpError(403, "Тек өз хабарландыруыңызды өшіре аласыз.");
        deleteUploads(db.apartments[idx]);
        db.apartments.splice(idx, 1);
        saveDb(db);
        return sendJson(res, 200, { ok: true });
    }

    throw new HttpError(404, "Мұндай API жоқ.");
}

/* ------------------------------ Статикалық файлдар ------------------------------ */

function serveFileFrom(rootDir, relPath, res, cacheControl) {
    let rel;
    try {
        rel = decodeURIComponent(relPath);
    } catch (e) {
        res.writeHead(400);
        return res.end("Bad request");
    }
    const filePath = path.normalize(path.join(rootDir, rel));
    if (!filePath.startsWith(rootDir + path.sep)) { // ../ арқылы басқа файлдарға өтуден қорғау
        res.writeHead(403);
        return res.end("Forbidden");
    }
    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            return res.end("404 — бет табылмады");
        }
        const headers = {
            "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
            "X-Content-Type-Options": "nosniff"
        };
        if (cacheControl) headers["Cache-Control"] = cacheControl;
        res.writeHead(200, headers);
        res.end(data);
    });
}

function serveStatic(req, res, pathname) {
    if (pathname.startsWith("/uploads/")) {
        return serveFileFrom(UPLOAD_DIR, pathname.slice("/uploads/".length), res, "public, max-age=86400");
    }
    serveFileFrom(PUBLIC_DIR, pathname === "/" ? "/index.html" : pathname, res);
}

/* ------------------------------ Сервер ------------------------------ */

const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");
    try {
        if (pathname.startsWith("/api/")) {
            await handleApi(req, res, pathname);
        } else if (req.method === "GET" || req.method === "HEAD") {
            serveStatic(req, res, pathname);
        } else {
            throw new HttpError(405, "Әдіс рұқсат етілмеген.");
        }
    } catch (err) {
        if (err instanceof HttpError) {
            if (!res.headersSent) sendJson(res, err.status, { error: err.message });
        } else {
            console.error(err);
            if (!res.headersSent) sendJson(res, 500, { error: "Сервер қатесі." });
        }
    }
});

if (require.main === module) {
    server.listen(PORT, HOST, () => {
        console.log(`QazaqPrime сервері іске қосылды: http://localhost:${PORT}`);
        console.log("Тоқтату: Ctrl + C");
    });
}

module.exports = server;
