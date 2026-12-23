const cityDistricts = {
    "Алматы": [
        "Жетісу ауданы (Айнабұлақ, Құлагер, Кемел)",
        "Бостандық ауданы (Орбита, Көктем, Атакент)",
        "Әуезов ауданы (Ақсай, Мамыр, Таугүл)",
        "Алмалы ауданы (Тастақ, Самал, Орталық)",
        "Медеу ауданы (Горный Гигант, Думан, Самал)",
        "Наурызбай ауданы (Таусамалы, Қалқаман, Шұғыла)",
        "Алатау ауданы (Ақбұлақ, Шаңырақ, Нұркент)",
        "Түрксіб ауданы (Маяк, Жас Қанат, Алтай)"
    ],
    "Астана": [
        "Есіл ауданы (Чубары, Комсомольский, Пригородный)",
        "Нұра ауданы (Үркер, Тельман, Жағалау маңы)",
        "Алматы ауданы (Юго-Восток, Промышленный, Шұбар)",
        "Сарыарқа ауданы (Көктал-1/2, Теміржолшылар)",
        "Байқоңыр ауданы (Киров, Өндіріс)"
    ],
    "Шымкент": [
        "Қаратау ауданы (Нұрсәт, Бозарық, Сайрам)",
        "Әл-Фараби ауданы (Орталық, Театр, Парк)",
        "Абай ауданы (Тұран, Қайтпас, Самал)",
        "Еңбекші ауданы (Чапаевка, Ынтымақ)"
    ],
    "Қарағанды": [
        "Қазыбек би атындағы аудан (Орталық, Степной-1/2, Гульдер)",
        "Әлихан Бөкейхан атындағы аудан (Майқұдық, Голубые Пруды, Восток)"
    ],
    "Ақтөбе": [
        "Астана ауданы (Батыс-2, 11-мкр, Нұр Ақтөбе)",
        "Алматы ауданы (Есет батыр, Жилгородок, Курмыш)"
    ],
    "Өскемен": [
        "Орталық аудан (КШТ, Стрелка, Самал)",
        "Сол жағалау / Аблакетка (Меновное, Защита)"
    ],
    "Павлодар": [
        "Солтүстік / Орталық (Химгородки, Сарыарқа, Дачный)",
        "Оңтүстік / Затон (Усолка, Зеленстрой)"
    ],
    "Атырау": [
        "Авангард (Авангард-1/2/3/4, Привокзальный)",
        "Нұрсая / Жилгородок (Нұрсая, Балықшы, Алмагүл)"
    ],
    "Ақтау": [
        "Теңіз жағалауы (1-15 шағынаудандар)",
        "Жаңа шағынаудандар (16-34 шағынаудандар)"
    ],
    "Тараз": [
        "Жібек Жолы / Орталық (1-15 шағынаудандар)",
        "Қаратау / Сүлейменов (Ақбулым, Шөлдала)"
    ],
    "Семей": [
        "Орталық / Сол жағалау (Жаңасемей, Цементный, Восточный)",
        "Оң жағалау (Энергетик, Красный Кордон, Мир)"
    ],
    "Қостанай": [
        "Орталық / КСК (Юбилейный, Аэропорт, Наурыз)",
        "Железнодорожный / 8-мкр (Дружба, Костанай-2)"
    ]
};

/* ==========================================================================
   QazaqPrime — логика сайта

   1. Қалалар мен аудандар (деректер)      4. Шапка, подвал, вход и регистрация
   2. Көмекші функциялар                    5. Карточки квартир, избранное
   3. Жалпы күй (состояние)                 6. Страницы: главная, каталог, квартира,
                                               избранное, добавление, кабинет
   ========================================================================== */


/* ---------- 2. КӨМЕКШІ ФУНКЦИЯЛАР ---------- */

// localStorage-тан қауіпсіз оқу: деректер бүлінсе де сайт құламайды
function readStorage(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value === null || value === undefined ? fallback : value;
    } catch (e) {
        return fallback;
    }
}

// HTML-ға қауіпсіз шығару (XSS-тен қорғау): пайдаланушы мәтіні код ретінде орындалмайды
function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
}

function formatTenge(value) {
    return `${Number(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸`;
}

// Серверге сұраныс жіберетін көмекші функция
async function api(path, options = {}) {
    const hasBody = options.body !== undefined;
    const res = await fetch(path, {
        method: options.method || "GET",
        credentials: "same-origin",
        headers: Object.assign({ "X-Requested-With": "qazaqprime" }, hasBody ? { "Content-Type": "application/json" } : {}),
        body: hasBody ? JSON.stringify(options.body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* бос жауап */ }
    if (!res.ok) throw new Error((data && data.error) || "Сервер қатесі. Қайталап көріңіз.");
    return data;
}

function errorText(e) {
    return e.message === "Failed to fetch" ? "Серверге қосылу мүмкін емес." : e.message;
}

const urlParams = () => new URLSearchParams(location.search);
const shortDistrict = d => String(d).split(" (")[0];
const cardTitle = a => `${a.rooms} бөлмелі пәтер, ${a.area} м²`;
const placeText = a => `${shortDistrict(a.district)}, ${a.city}`;
const priceHtml = a => `${formatTenge(a.price)}${a.dealType === "rent" ? " <small>/ ай</small>" : ""}`;
const dealLabel = a => (a.dealType === "rent" ? "Жалға беру" : "Сату");
const isNew = a => Date.now() - new Date(a.createdAt).getTime() < 7 * 86400000;
const formatDate = iso => new Date(iso).toLocaleDateString("ru-RU");

const ROLE_LABELS = {
    tenant: "Сатып алушы / жалға алушы",
    landlord: "Сатушы / жалға беруші",
    agency: "Агенттік"
};
const canPublish = user => !!user && user.role !== "tenant";

// Сурет жүктелмесе — бейтарап орын толтырғыш
const IMG_FALLBACK = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600"><rect width="900" height="600" fill="#EEE9DD"/><path d="M450 215 360 295v95h70v-55h40v55h70v-95z" fill="#D6CFBD"/></svg>');
document.addEventListener("error", e => {
    if (e.target.tagName === "IMG" && !e.target.dataset.fb) { e.target.dataset.fb = "1"; e.target.src = IMG_FALLBACK; }
}, true);

function showToast(msg) {
    const stack = document.getElementById("toastContainer");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast-msg";
    el.innerText = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3200);
}

function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("open");
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("open");
}


/* ---------- 3. ЖАЛПЫ КҮЙ ---------- */

let apartments = [];      // сервер береді: /api/apartments
let currentUser = null;   // сервер береді: /api/me
let favorites = readStorage("qp_favorites", []);          // таңдаулылар — браузерде
let viewedHistory = readStorage("qp_viewed", []);         // қаралғандар — браузерде
let savedSearches = readStorage("qp_saved_searches", []); // сақталған іздеулер — браузерде

const saveFavorites = () => localStorage.setItem("qp_favorites", JSON.stringify(favorites));
const saveViewed = () => localStorage.setItem("qp_viewed", JSON.stringify(viewedHistory));
const saveSearches = () => localStorage.setItem("qp_saved_searches", JSON.stringify(savedSearches));


/* ---------- 4. ШАПКА, ПОДВАЛ, ВХОД И РЕГИСТРАЦИЯ ---------- */

function buildHeader() {
    const header = document.getElementById("appHeader");
    if (!header) return;

    const page = document.body.dataset.page;
    const deal = urlParams().get("deal");
    const cls = condition => (condition ? "active" : "");

    header.innerHTML = `
        <div class="header-inner">
            <a href="index.html" class="brand">
                <img src="img/logo-mark.svg" alt="">
                <span class="brand-text">Qazaq<em>Prime</em></span>
            </a>

            <nav class="main-nav">
                <a class="nav-link ${cls(page === "catalog" && deal === "buy")}" href="catalog.html?deal=buy">Сатып алу</a>
                <a class="nav-link ${cls(page === "catalog" && deal === "rent")}" href="catalog.html?deal=rent">Жалға алу</a>
                <a class="nav-link ${cls(page === "add-apt")}" href="add-apartment.html">Хабарландыру қосу</a>
                <a class="nav-link ${cls(page === "profile")}" href="profile.html">Кабинет</a>
            </nav>

            <div class="header-controls">
                <a href="favorites.html" class="icon-link" aria-label="Таңдаулылар">
                    <i class="ph ph-heart"></i>
                    <span class="count" id="favCount">${favorites.length || ""}</span>
                </a>
                ${currentUser
                    ? `<a href="profile.html" class="btn btn-outline btn-sm">${escapeHtml(currentUser.name.split(" ")[0])}</a>`
                    : `<button type="button" class="btn btn-dark btn-sm" onclick="openAuthModal('login')">Кіру</button>`}
            </div>
        </div>
    `;
}

function buildModalsAndFooter() {
    const modals = document.getElementById("globalModals");
    if (!modals) return;

    modals.innerHTML = `
        <div class="modal-backdrop" id="authModal">
            <div class="modal-dialog">
                <div class="modal-top">
                    <h3 id="authTitle">Аккаунт жасау</h3>
                    <button type="button" class="modal-close" onclick="closeModal('authModal')" aria-label="Жабу">&times;</button>
                </div>
                <div class="modal-content">
                    <div class="auth-tabs">
                        <button type="button" class="auth-tab" id="tabLogin" onclick="setAuthMode('login')">Кіру</button>
                        <button type="button" class="auth-tab active" id="tabRegister" onclick="setAuthMode('register')">Тіркелу</button>
                    </div>

                    <div id="authRegisterOnly">
                        <div class="field-label">Аккаунт түрі</div>
                        <div class="role-list">
                            <div class="role-option selected" id="role-tenant" onclick="selectRole('tenant')">
                                <strong>Сатып алушы / жалға алушы</strong>
                                <span>Пәтер іздеймін, таңдаулыларға сақтаймын</span>
                            </div>
                            <div class="role-option" id="role-landlord" onclick="selectRole('landlord')">
                                <strong>Сатушы / жалға беруші</strong>
                                <span>Өз пәтерімнің хабарландыруын қоямын</span>
                            </div>
                            <div class="role-option" id="role-agency" onclick="selectRole('agency')">
                                <strong>Жылжымайтын мүлік агенттігі</strong>
                                <span>Бірнеше объектіні басқарамын</span>
                            </div>
                        </div>

                        <div class="field">
                            <label for="authName">Аты-жөні</label>
                            <input type="text" class="input" id="authName" maxlength="60" placeholder="Мысалы: Айдос Серіков">
                        </div>
                        <div class="field" id="agencyField" style="display: none;">
                            <label for="authAgency">Агенттіктің атауы</label>
                            <input type="text" class="input" id="authAgency" maxlength="80" placeholder="Мысалы: Алтын үй">
                        </div>
                    </div>

                    <div class="field">
                        <label for="authPhone">Телефон нөмірі</label>
                        <input type="tel" class="input" id="authPhone" placeholder="+7 777 000 00 00">
                    </div>
                    <div class="field">
                        <label for="authPassword">Құпиясөз</label>
                        <input type="password" class="input" id="authPassword" placeholder="Кемінде 6 таңба" onkeydown="if (event.key === 'Enter') submitAuth()">
                    </div>

                    <p class="auth-error" id="authError"></p>
                    <button type="button" class="btn btn-green btn-block" id="authSubmitBtn" onclick="submitAuth()">Тіркелу</button>
                </div>
            </div>
        </div>
    `;

    if (!document.getElementById("siteFooter")) {
        const footer = document.createElement("footer");
        footer.id = "siteFooter";
        footer.className = "site-footer";
        footer.innerHTML = `
            <div class="container">
                <div class="footer-grid">
                    <div>
                        <a href="index.html" class="brand">
                            <img src="img/logo-mark.svg" alt="">
                            <span class="brand-text">Qazaq<em>Prime</em></span>
                        </a>
                        <p class="footer-about">Қазақстанның 12 қаласындағы пәтерлерді жалға алу және сатып алу. Иесімен тікелей байланысыңыз.</p>
                    </div>
                    <div>
                        <h4>Іздеу</h4>
                        <ul>
                            <li><a href="catalog.html?deal=buy">Сатып алу</a></li>
                            <li><a href="catalog.html?deal=rent">Жалға алу</a></li>
                            <li><a href="catalog.html">Барлық ұсыныстар</a></li>
                        </ul>
                    </div>
                    <div>
                        <h4>Аккаунт</h4>
                        <ul>
                            <li><a href="profile.html">Жеке кабинет</a></li>
                            <li><a href="add-apartment.html">Хабарландыру қосу</a></li>
                            <li><a href="favorites.html">Таңдаулылар</a></li>
                        </ul>
                    </div>
                    <div>
                        <h4>Байланыс</h4>
                        <ul>
                            <li><a href="tel:+77003064729">+7 700 306 4729</a></li>
                            <li>Қазақстан, 12 қала</li>
                        </ul>
                    </div>
                </div>
                <div class="footer-bottom">© 2026 QazaqPrime. Оқу жобасы (курстық жұмыс).</div>
            </div>`;
        modals.parentNode.insertBefore(footer, modals);
    }
}

function showServerError() {
    document.body.insertAdjacentHTML("afterbegin", `
        <div class="server-alert">
            Серверге қосылу мүмкін емес. Терминалда <b>node server.js</b> командасын іске қосып,
            <b>http://localhost:3000</b> мекенжайын ашыңыз.
        </div>`);
}

let authMode = "register";
let selectedRole = "tenant";

function openAuthModal(mode = "register") {
    setAuthMode(mode);
    openModal("authModal");
}

function setAuthMode(mode) {
    authMode = mode;
    const isLogin = mode === "login";
    document.getElementById("tabLogin").classList.toggle("active", isLogin);
    document.getElementById("tabRegister").classList.toggle("active", !isLogin);
    document.getElementById("authRegisterOnly").style.display = isLogin ? "none" : "block";
    document.getElementById("authTitle").innerText = isLogin ? "Жүйеге кіру" : "Аккаунт жасау";
    document.getElementById("authSubmitBtn").innerText = isLogin ? "Кіру" : "Тіркелу";
    document.getElementById("authError").innerText = "";
}

function selectRole(role) {
    selectedRole = role;
    ["tenant", "landlord", "agency"].forEach(r => {
        document.getElementById(`role-${r}`).classList.toggle("selected", r === role);
    });
    document.getElementById("agencyField").style.display = role === "agency" ? "block" : "none";
}

async function submitAuth() {
    const errorBox = document.getElementById("authError");
    const btn = document.getElementById("authSubmitBtn");
    const phone = document.getElementById("authPhone").value.trim();
    const password = document.getElementById("authPassword").value;

    errorBox.innerText = "";
    btn.disabled = true;
    try {
        const result = authMode === "login"
            ? await api("/api/login", { method: "POST", body: { phone, password } })
            : await api("/api/register", { method: "POST", body: {
                name: document.getElementById("authName").value.trim(),
                agencyName: document.getElementById("authAgency").value.trim(),
                phone, password, role: selectedRole
            } });
        currentUser = result.user;
        location.reload();
    } catch (e) {
        errorBox.innerText = errorText(e);
        btn.disabled = false;
    }
}

async function logoutUser() {
    try { await api("/api/logout", { method: "POST" }); } catch (e) { /* сервер өшіп тұрса да шығамыз */ }
    window.location.href = "index.html";
}

async function logoutEverywhere() {
    try {
        await api("/api/logout-all", { method: "POST" });
        window.location.href = "index.html";
    } catch (e) {
        showToast(errorText(e));
    }
}


/* ---------- 5. КАРТОЧКИ КВАРТИР, ТАҢДАУЛЫЛАР ---------- */

function cardHtml(a) {
    const fav = favorites.includes(a.id);
    const href = `apartment.html?id=${a.id}`;
    return `
        <article class="card">
            <div class="card-media">
                <a class="card-photo" href="${href}">
                    <img src="${escapeHtml(a.images[0])}" alt="${escapeHtml(cardTitle(a))}" loading="lazy">
                </a>
                <div class="chips">
                    <span class="chip">${dealLabel(a)}</span>
                    ${isNew(a) ? `<span class="chip chip-new">Жаңа</span>` : ""}
                </div>
                <button type="button" class="heart ${fav ? "saved" : ""}" data-id="${a.id}" aria-label="Таңдаулыларға қосу" onclick="toggleFavorite(${a.id})">
                    <i class="${fav ? "ph-fill" : "ph"} ph-heart"></i>
                </button>
            </div>
            <div class="card-body">
                <div class="card-row">
                    <a class="card-title" href="${href}">${escapeHtml(cardTitle(a))}</a>
                    <span class="price">${priceHtml(a)}</span>
                </div>
                <div class="card-place">${escapeHtml(placeText(a))}</div>
                <p class="card-desc">${escapeHtml(a.description)}</p>
                <div class="card-specs">
                    <span>${a.floor} / ${a.floors} қабат</span>
                    <span>${escapeHtml(a.condition)}</span>
                </div>
            </div>
        </article>`;
}

function renderCards(list, containerId, emptyTitle = "Ештеңе табылмады", emptyText = "Фильтрлерді өзгертіп көріңіз.") {
    const box = document.getElementById(containerId);
    if (!box) return;
    box.innerHTML = list.length
        ? list.map(cardHtml).join("")
        : `<div class="empty">
               <i class="ph ph-buildings"></i>
               <h3>${emptyTitle}</h3>
               <p>${emptyText}</p>
               <a class="btn btn-outline" href="catalog.html">Каталогқа өту</a>
           </div>`;
}

function toggleFavorite(id) {
    const had = favorites.includes(id);
    favorites = had ? favorites.filter(x => x !== id) : [...favorites, id];
    saveFavorites();
    showToast(had ? "Таңдаулылардан алынды." : "Таңдаулыларға қосылды.");

    // Барлық жүрекшелерді жаңарту
    document.querySelectorAll(`.heart[data-id="${id}"]`).forEach(btn => {
        btn.classList.toggle("saved", !had);
        btn.innerHTML = `<i class="${!had ? "ph-fill" : "ph"} ph-heart"></i>`;
    });
    const count = document.getElementById("favCount");
    if (count) count.innerText = favorites.length || "";
    updateFavButton(id);

    const page = document.body.dataset.page;
    if (page === "favorites") renderFavoritesPage();
    if (page === "profile" && cabinetTab === "favorites") renderCabinetPanel();
}

function updateFavButton(id) {
    const btn = document.getElementById("favBtn");
    if (!btn || Number(btn.dataset.id) !== id) return;
    const saved = favorites.includes(id);
    btn.classList.toggle("saved", saved);
    btn.innerHTML = `<i class="${saved ? "ph-fill" : "ph"} ph-heart"></i> ${saved ? "Таңдаулыларда" : "Таңдаулыларға қосу"}`;
}


/* ---------- 6. БЕТТЕР ---------- */

/* ===== Басты бет ===== */
function initHome() {
    document.getElementById("heroCount").innerText = apartments.length;

    // Іздеу блогы
    const citySelect = document.getElementById("hsCity");
    citySelect.innerHTML = `<option value="">Барлық қалалар</option>` +
        Object.keys(cityDistricts).map(c => `<option value="${c}">${c}</option>`).join("");

    let deal = "buy";
    document.querySelectorAll(".deal-tab").forEach(tab => {
        tab.addEventListener("click", () => {
            deal = tab.dataset.deal;
            document.querySelectorAll(".deal-tab").forEach(t => t.classList.toggle("active", t === tab));
        });
    });

    document.getElementById("homeSearch").addEventListener("submit", e => {
        e.preventDefault();
        const q = new URLSearchParams({ deal });
        const city = citySelect.value;
        const rooms = document.getElementById("hsRooms").value;
        const maxPrice = document.getElementById("hsMaxPrice").value;
        if (city) q.set("city", city);
        if (rooms) q.set("rooms", rooms);
        if (maxPrice) q.set("maxPrice", maxPrice);
        location.href = `catalog.html?${q}`;
    });

    // Танымал ұсыныстар: ең көп қаралған 3 хабарландыру
    const popular = [...apartments].sort((a, b) => b.views - a.views).slice(0, 3);
    renderCards(popular, "popularGrid");

    // Жаңа хабарландырулар: ең соңғы 6
    const fresh = [...apartments].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 6);
    document.getElementById("newList").innerHTML = fresh.map(a => `
        <a class="row-item" href="apartment.html?id=${a.id}">
            <img src="${escapeHtml(a.images[0])}" alt="" loading="lazy">
            <div class="row-text">
                <span class="row-title">${escapeHtml(cardTitle(a))}</span>
                <span class="row-place">${escapeHtml(placeText(a))}</span>
            </div>
            <span class="row-price">${priceHtml(a)}</span>
        </a>`).join("");

    // Танымал қалалар: ұсыныс саны және жалға алудың ең төмен бағасы
    const stats = Object.keys(cityDistricts).map(city => {
        const inCity = apartments.filter(a => a.city === city);
        const rents = inCity.filter(a => a.dealType === "rent").map(a => a.price);
        return { city, count: inCity.length, minRent: rents.length ? Math.min(...rents) : null };
    }).filter(s => s.count > 0).sort((a, b) => b.count - a.count);

    document.getElementById("cityIndex").innerHTML = stats.map(s => `
        <a class="city-item" href="catalog.html?city=${encodeURIComponent(s.city)}">
            <div>
                <strong>${s.city}</strong>
                <span>${s.count} ұсыныс${s.minRent ? `, жалға алу ${formatTenge(s.minRent)}-ден` : ""}</span>
            </div>
            <i class="ph ph-arrow-up-right"></i>
        </a>`).join("");
}

/* ===== Каталог ===== */
const PAGE_SIZE = 12;
let catalogPage = 1;
let catalogView = readStorage("qp_view", "grid");

function initCatalog() {
    const q = urlParams();
    const citySelect = document.getElementById("fCity");
    citySelect.innerHTML = `<option value="">Барлық қалалар</option>` +
        Object.keys(cityDistricts).map(c => `<option value="${c}">${c}</option>`).join("");

    // URL-дан бастапқы мәндерді алу (басты беттен немесе сақталған іздеуден)
    document.getElementById("fDeal").value = q.get("deal") || "";
    citySelect.value = q.get("city") || "";
    fillDistricts();
    document.getElementById("fDistrict").value = q.get("district") || "";
    document.getElementById("fRooms").value = q.get("rooms") || "";
    document.getElementById("fMinPrice").value = q.get("minPrice") || "";
    document.getElementById("fMaxPrice").value = q.get("maxPrice") || "";
    document.getElementById("fSort").value = q.get("sort") || "new";
    catalogPage = Number(q.get("page")) || 1;

    ["fDeal", "fDistrict", "fRooms", "fSort"].forEach(id =>
        document.getElementById(id).addEventListener("change", () => { catalogPage = 1; applyCatalog(); }));
    ["fMinPrice", "fMaxPrice"].forEach(id =>
        document.getElementById(id).addEventListener("input", () => { catalogPage = 1; applyCatalog(); }));
    citySelect.addEventListener("change", () => { fillDistricts(); catalogPage = 1; applyCatalog(); });

    document.querySelectorAll(".view-toggle button").forEach(btn =>
        btn.addEventListener("click", () => {
            catalogView = btn.dataset.view;
            localStorage.setItem("qp_view", JSON.stringify(catalogView));
            applyCatalog();
        }));
    document.getElementById("saveSearchBtn").addEventListener("click", saveCurrentSearch);
    document.getElementById("resetBtn").addEventListener("click", () => {
        ["fDeal", "fCity", "fRooms", "fMinPrice", "fMaxPrice"].forEach(id => { document.getElementById(id).value = ""; });
        document.getElementById("fSort").value = "new";
        fillDistricts();
        catalogPage = 1;
        applyCatalog();
    });

    applyCatalog();
}

function fillDistricts() {
    const city = document.getElementById("fCity").value;
    const select = document.getElementById("fDistrict");
    select.innerHTML = `<option value="">Барлық аудандар</option>` +
        (cityDistricts[city] || []).map(d => `<option value="${d}">${d}</option>`).join("");
    select.disabled = !city;
}

function readFilters() {
    return {
        deal: document.getElementById("fDeal").value,
        city: document.getElementById("fCity").value,
        district: document.getElementById("fDistrict").value,
        rooms: document.getElementById("fRooms").value,
        minPrice: document.getElementById("fMinPrice").value,
        maxPrice: document.getElementById("fMaxPrice").value,
        sort: document.getElementById("fSort").value
    };
}

function filterApartments(f) {
    const min = parseFloat(f.minPrice);
    const max = parseFloat(f.maxPrice);
    const list = apartments.filter(a => {
        if (f.deal && a.dealType !== f.deal) return false;
        if (f.city && a.city !== f.city) return false;
        if (f.district && a.district !== f.district) return false;
        if (f.rooms === "4" ? a.rooms < 4 : (f.rooms && a.rooms !== Number(f.rooms))) return false;
        if (!isNaN(min) && a.price < min) return false;
        if (!isNaN(max) && max > 0 && a.price > max) return false;
        return true;
    });

    if (f.sort === "price_asc") list.sort((a, b) => a.price - b.price);
    else if (f.sort === "price_desc") list.sort((a, b) => b.price - a.price);
    else if (f.sort === "popular") list.sort((a, b) => b.views - a.views);
    else list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return list;
}

function filtersToQuery(f) {
    const q = new URLSearchParams();
    Object.entries(f).forEach(([key, value]) => {
        if (value && !(key === "sort" && value === "new")) q.set(key, value);
    });
    return q;
}

function filtersLabel(f) {
    const parts = [];
    if (f.deal) parts.push(f.deal === "buy" ? "Сатып алу" : "Жалға алу");
    if (f.city) parts.push(f.city);
    if (f.district) parts.push(shortDistrict(f.district));
    if (f.rooms) parts.push(f.rooms === "4" ? "4+ бөлме" : `${f.rooms} бөлме`);
    if (f.minPrice && f.maxPrice) parts.push(`${formatTenge(f.minPrice)} – ${formatTenge(f.maxPrice)}`);
    else if (f.minPrice) parts.push(`${formatTenge(f.minPrice)}-ден`);
    else if (f.maxPrice) parts.push(`${formatTenge(f.maxPrice)}-ге дейін`);
    return parts.join(", ") || "Барлық ұсыныстар";
}

function applyCatalog() {
    const f = readFilters();
    const list = filterApartments(f);
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (catalogPage > totalPages) catalogPage = totalPages;
    const slice = list.slice((catalogPage - 1) * PAGE_SIZE, catalogPage * PAGE_SIZE);

    // Көрініс: тор немесе тізім
    const grid = document.getElementById("catalogGrid");
    grid.classList.toggle("is-list", catalogView === "list");
    document.querySelectorAll(".view-toggle button").forEach(b => b.classList.toggle("active", b.dataset.view === catalogView));

    renderCards(slice, "catalogGrid");
    document.getElementById("resultsCount").innerText = `${list.length} ұсыныс`;
    document.getElementById("catalogLead").innerText = filtersLabel(f);
    renderPagination(totalPages);

    // Сілтемені бөлісуге болатындай URL жаңарту
    const q = filtersToQuery(f);
    if (catalogPage > 1) q.set("page", catalogPage);
    history.replaceState(null, "", q.toString() ? `?${q}` : location.pathname);
}

function renderPagination(totalPages) {
    const bar = document.getElementById("paginationBar");
    if (totalPages <= 1) { bar.innerHTML = ""; return; }
    let html = "";
    for (let p = 1; p <= totalPages; p++) {
        html += `<button type="button" class="page-num ${p === catalogPage ? "active" : ""}" onclick="goToPage(${p})">${p}</button>`;
    }
    bar.innerHTML = html;
}

function goToPage(p) {
    catalogPage = p;
    applyCatalog();
    document.querySelector(".toolbar").scrollIntoView({ behavior: "smooth", block: "start" });
}

function saveCurrentSearch() {
    const f = readFilters();
    const query = filtersToQuery(f).toString();
    if (savedSearches.some(s => s.query === query)) {
        showToast("Бұл іздеу бұрын сақталған.");
        return;
    }
    savedSearches.unshift({ id: Date.now(), label: filtersLabel(f), query });
    saveSearches();
    showToast("Іздеу сақталды. Оны кабинеттен көре аласыз.");
}

/* ===== Пәтер беті ===== */
let galleryIndex = 0;

function initApartment() {
    const page = document.getElementById("apartmentPage");
    const id = Number(urlParams().get("id"));
    const a = apartments.find(x => x.id === id);

    if (!a) {
        page.innerHTML = `
            <div class="notice">
                <h2>Хабарландыру табылмады</h2>
                <p>Ол өшірілген немесе сілтеме дұрыс емес болуы мүмкін.</p>
                <a class="btn btn-green" href="catalog.html">Каталогқа өту</a>
            </div>`;
        return;
    }

    document.title = `${a.title} — QazaqPrime`;

    // Қаралғандар тарихы және қаралым санағышы (бір сессияда бір рет)
    viewedHistory = [id, ...viewedHistory.filter(x => x !== id)].slice(0, 30);
    saveViewed();
    try {
        if (!sessionStorage.getItem(`qp_seen_${id}`)) {
            sessionStorage.setItem(`qp_seen_${id}`, "1");
            api(`/api/apartments/${id}/view`, { method: "POST" })
                .then(r => { const el = document.getElementById("viewsCount"); if (el) el.innerText = r.views; })
                .catch(() => {});
        }
    } catch (e) { /* sessionStorage қолжетімсіз */ }

    const ownerLabel = a.ownerType === "agency" ? "Агенттік" : a.ownerType === "landlord" ? "Сатушы / жалға беруші" : "Иесі";
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.city}, ${a.address}`)}`;
    const waText = `Сәлеметсіз бе! «${a.title}» хабарландыруы бойынша хабарласып тұрмын.`;
    const perSqm = Math.round(a.price / a.area);
    galleryIndex = 0;

    page.innerHTML = `
        <nav class="crumbs">
            <a href="index.html">Басты бет</a> /
            <a href="catalog.html?deal=${a.dealType}">${a.dealType === "rent" ? "Жалға алу" : "Сатып алу"}</a> /
            <a href="catalog.html?city=${encodeURIComponent(a.city)}">${escapeHtml(a.city)}</a>
        </nav>

        <div class="gallery">
            <div class="gallery-main"><img id="galleryMain" src="${escapeHtml(a.images[0])}" alt="${escapeHtml(a.title)}"></div>
            ${a.images.length > 1 ? `
                <div class="gallery-thumbs">
                    ${a.images.map((src, i) => `
                        <button type="button" class="gallery-thumb ${i === 0 ? "active" : ""}" onclick="selectPhoto(${i})" aria-label="Фото ${i + 1}">
                            <img src="${escapeHtml(src)}" alt="">
                        </button>`).join("")}
                </div>` : ""}
        </div>

        <div class="detail-layout">
            <div class="detail-main">
                <div class="detail-head">
                    <span class="chip" style="border: 1px solid var(--line-strong);">${dealLabel(a)}</span>
                    <h1>${escapeHtml(a.title)}</h1>
                    <div class="detail-place"><i class="ph ph-map-pin"></i> ${escapeHtml(a.city)}, ${escapeHtml(a.address)}</div>
                </div>

                <dl class="spec-bar">
                    <div><dt>Бөлме саны</dt><dd>${a.rooms}</dd></div>
                    <div><dt>Ауданы</dt><dd>${a.area} м²</dd></div>
                    <div><dt>Қабаты</dt><dd>${a.floor} / ${a.floors}</dd></div>
                    <div><dt>Пәтер күйі</dt><dd>${escapeHtml(a.condition)}</dd></div>
                    <div><dt>Жиһаз</dt><dd>${escapeHtml(a.furniture)}</dd></div>
                </dl>

                <h2>Сипаттамасы</h2>
                <p>${escapeHtml(a.description)}</p>

                <h2>Мекенжайы</h2>
                <p>${escapeHtml(a.city)}, ${escapeHtml(a.district)}, ${escapeHtml(a.address)}</p>
                <p style="margin-top: 14px;">
                    <a class="btn btn-outline btn-sm" href="${mapUrl}" target="_blank" rel="noopener">
                        <i class="ph ph-map-pin"></i> Картадан көру
                    </a>
                </p>
            </div>

            <aside class="contact-card">
                <div class="contact-price">${priceHtml(a)}</div>
                <div class="contact-sub">${formatTenge(perSqm)} / м²</div>

                <div class="seller">
                    <div class="avatar">${escapeHtml(a.landlordName.charAt(0).toUpperCase())}</div>
                    <div>
                        <strong>${escapeHtml(a.landlordName)}</strong>
                        <span>${ownerLabel}</span>
                    </div>
                </div>

                <a class="btn btn-green btn-block" target="_blank" rel="noopener"
                   href="https://wa.me/${a.whatsapp}?text=${encodeURIComponent(waText)}">
                    <i class="ph-fill ph-whatsapp-logo"></i> WhatsApp-қа жазу
                </a>
                <a class="btn btn-dark btn-block" href="tel:+${a.whatsapp}">
                    <i class="ph ph-phone"></i> ${escapeHtml(a.phone)}
                </a>
                <button type="button" class="btn btn-outline btn-block" id="favBtn" data-id="${a.id}" onclick="toggleFavorite(${a.id})"></button>

                <div class="contact-meta">
                    <span><i class="ph ph-eye"></i> <b id="viewsCount">${a.views}</b> қаралым</span>
                    <span><i class="ph ph-calendar-blank"></i> ${formatDate(a.createdAt)}</span>
                </div>
            </aside>
        </div>
    `;
    updateFavButton(a.id);
}

function selectPhoto(i) {
    const id = Number(urlParams().get("id"));
    const a = apartments.find(x => x.id === id);
    if (!a || !a.images[i]) return;
    galleryIndex = i;
    document.getElementById("galleryMain").src = a.images[i];
    document.querySelectorAll(".gallery-thumb").forEach((t, n) => t.classList.toggle("active", n === i));
}

/* ===== Таңдаулылар және қаралғандар ===== */
function renderFavoritesPage() {
    const list = favorites.map(id => apartments.find(a => a.id === id)).filter(Boolean);
    renderCards(list, "favoritesGrid", "Таңдаулылар әзірге бос", "Ұнаған пәтердің жүрекшесін басыңыз, ол осында сақталады.");
}

function renderViewedPage() {
    const list = viewedHistory.map(id => apartments.find(a => a.id === id)).filter(Boolean);
    renderCards(list, "viewedGrid", "Тарих бос", "Қараған пәтерлеріңіз осында көрінеді.");
}

function clearViewedHistory() {
    viewedHistory = [];
    saveViewed();
    renderViewedPage();
}

/* ===== Хабарландыру қосу ===== */
let newPhotos = []; // сығылған суреттер (data URL)

function initAddApartment() {
    const box = document.getElementById("addAptContainer");

    if (!currentUser) {
        box.innerHTML = `
            <div class="notice">
                <h2>Алдымен жүйеге кіріңіз</h2>
                <p>Хабарландыру қосу үшін аккаунт қажет. Тіркелу бір минут алады.</p>
                <button type="button" class="btn btn-green" onclick="openAuthModal('register')">Кіру / Тіркелу</button>
            </div>`;
        return;
    }
    if (!canPublish(currentUser)) {
        box.innerHTML = `
            <div class="notice">
                <h2>Бұл аккаунт хабарландыру қоя алмайды</h2>
                <p>Сіз «${ROLE_LABELS[currentUser.role]}» ретінде тіркелгенсіз. Пәтер жариялау үшін «Сатушы» немесе «Агенттік» түріндегі жаңа аккаунт ашыңыз.</p>
                <button type="button" class="btn btn-outline" onclick="logoutUser()">Шығу және жаңа аккаунт ашу</button>
            </div>`;
        return;
    }

    newPhotos = [];
    const cityOptions = Object.keys(cityDistricts).map(c => `<option value="${c}">${c}</option>`).join("");
    const options = list => list.map(x => `<option>${x}</option>`).join("");

    box.innerHTML = `
        <form id="addAptForm" onsubmit="handleAddApartment(event)">
            <div class="form-block" style="border-top: none; padding-top: 0;">
                <h2>Орналасуы</h2>
                <div class="form-row cols-3">
                    <div class="field">
                        <label for="newDealType">Мәміле түрі</label>
                        <select class="input" id="newDealType">
                            <option value="rent">Жалға беру (айлық)</option>
                            <option value="buy">Сату</option>
                        </select>
                    </div>
                    <div class="field">
                        <label for="newCity">Қала</label>
                        <select class="input" id="newCity" onchange="updateNewDistricts()">${cityOptions}</select>
                    </div>
                    <div class="field">
                        <label for="newDistrict">Аудан</label>
                        <select class="input" id="newDistrict"></select>
                    </div>
                </div>
                <div class="form-row cols-2">
                    <div class="field">
                        <label for="newMicro">Ықшамаудан / тұрғын кешен (міндетті емес)</label>
                        <input type="text" class="input" id="newMicro" maxlength="100" placeholder="Мысалы: Айнабұлақ-2">
                    </div>
                    <div class="field">
                        <label for="newAddress">Мекенжайы</label>
                        <input type="text" class="input" id="newAddress" maxlength="200" placeholder="Көше, үй нөмірі" required>
                    </div>
                </div>
            </div>

            <div class="form-block">
                <h2>Пәтер туралы</h2>
                <div class="form-row cols-4">
                    <div class="field">
                        <label for="newRooms">Бөлме саны</label>
                        <input type="number" class="input" id="newRooms" min="1" max="10" value="2" required>
                    </div>
                    <div class="field">
                        <label for="newArea">Ауданы, м²</label>
                        <input type="number" class="input" id="newArea" min="1" step="0.1" placeholder="56" required>
                    </div>
                    <div class="field">
                        <label for="newFloor">Қабаты</label>
                        <input type="number" class="input" id="newFloor" min="1" max="100" placeholder="3" required>
                    </div>
                    <div class="field">
                        <label for="newFloors">Қабаттылығы</label>
                        <input type="number" class="input" id="newFloors" min="1" max="100" placeholder="9" required>
                    </div>
                </div>
                <div class="form-row cols-3">
                    <div class="field">
                        <label for="newPrice">Бағасы, ₸</label>
                        <input type="number" class="input" id="newPrice" min="1" placeholder="180000" required>
                    </div>
                    <div class="field">
                        <label for="newCondition">Пәтер күйі</label>
                        <select class="input" id="newCondition">${options(["Жөндеусіз", "Косметикалық жөндеу", "Евроремонт", "Дизайнерлік жөндеу"])}</select>
                    </div>
                    <div class="field">
                        <label for="newFurniture">Жиһаз және техника</label>
                        <select class="input" id="newFurniture">${options(["Жиһазсыз", "Ішінара жиһазды", "Толық жиһазды"])}</select>
                    </div>
                </div>
                <div class="field">
                    <label for="newDesc">Сипаттамасы</label>
                    <textarea class="input" id="newDesc" rows="4" maxlength="2000" placeholder="Төлем шарттары, жиһаз, техника, жақын орналасқан нысандар..." required></textarea>
                </div>
            </div>

            <div class="form-block">
                <h2>Фотолар</h2>
                <label class="photo-drop">
                    <i class="ph ph-upload-simple" style="font-size: 22px;"></i>
                    Фото таңдау (ең көбі 6)
                    <input type="file" id="photoInput" accept="image/jpeg,image/png,image/webp" multiple onchange="handlePhotoFiles(this)">
                </label>
                <p class="hint">Бірінші фото басты сурет болады. Фотосыз қойсаңыз, үлгі сурет көрсетіледі.</p>
                <div class="photo-preview" id="photoPreview"></div>
            </div>

            <div class="form-block">
                <h2>Байланыс</h2>
                <div class="field" style="max-width: 320px;">
                    <label for="newContact">Телефон нөмірі (WhatsApp және қоңырау)</label>
                    <input type="tel" class="input" id="newContact" value="${escapeHtml(currentUser.phone)}" required>
                </div>
                <p class="hint">Хабарландыру «${escapeHtml(currentUser.role === "agency" ? currentUser.agencyName : currentUser.name)}» атынан жарияланады.</p>
            </div>

            <button type="submit" class="btn btn-green" id="addAptBtn" style="padding: 14px 34px;">Жариялау</button>
        </form>
    `;
    updateNewDistricts();
}

function updateNewDistricts() {
    const city = document.getElementById("newCity").value;
    document.getElementById("newDistrict").innerHTML = (cityDistricts[city] || [])
        .map(d => `<option value="${d}">${d}</option>`).join("");
}

// Суретті браузерде кішірейту: сервер ауыр файлдарды алмайды, жүктеу тез болады
function resizeImage(file, maxSide = 1400) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);

            let quality = 0.85;
            let data = canvas.toDataURL("image/jpeg", quality);
            while (data.length * 0.75 > 900 * 1024 && quality > 0.4) {
                quality -= 0.1;
                data = canvas.toDataURL("image/jpeg", quality);
            }
            resolve(data);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Суретті ашу мүмкін болмады.")); };
        img.src = url;
    });
}

async function handlePhotoFiles(input) {
    const files = Array.from(input.files).filter(f => f.type.startsWith("image/"));
    input.value = "";
    for (const file of files) {
        if (newPhotos.length >= 6) { showToast("Ең көбі 6 фото."); break; }
        try { newPhotos.push(await resizeImage(file)); } catch (e) { showToast(e.message); }
    }
    renderPhotoPreview();
}

function removePhoto(i) {
    newPhotos.splice(i, 1);
    renderPhotoPreview();
}

function renderPhotoPreview() {
    document.getElementById("photoPreview").innerHTML = newPhotos.map((src, i) => `
        <div>
            <img src="${src}" alt="">
            <button type="button" onclick="removePhoto(${i})" aria-label="Өшіру"><i class="ph ph-x"></i></button>
        </div>`).join("");
}

async function handleAddApartment(event) {
    event.preventDefault();
    const btn = document.getElementById("addAptBtn");
    const value = id => document.getElementById(id).value.trim();

    const payload = {
        dealType: value("newDealType"),
        city: value("newCity"),
        district: value("newDistrict"),
        microdistrict: value("newMicro"),
        address: value("newAddress"),
        rooms: Number(value("newRooms")),
        area: Number(value("newArea")),
        floor: Number(value("newFloor")),
        floors: Number(value("newFloors")),
        price: Number(value("newPrice")),
        condition: value("newCondition"),
        furniture: value("newFurniture"),
        description: value("newDesc"),
        contactPhone: value("newContact"),
        photos: newPhotos
    };

    if (payload.floors < payload.floor) {
        showToast("Қабаттылық қабаттан кем болмауы керек.");
        return;
    }

    btn.disabled = true;
    btn.innerText = "Жарияланып жатыр...";
    try {
        const { apartment } = await api("/api/apartments", { method: "POST", body: payload });
        window.location.href = `apartment.html?id=${apartment.id}`;
    } catch (e) {
        showToast(errorText(e));
        btn.disabled = false;
        btn.innerText = "Жариялау";
    }
}

/* ===== Жеке кабинет ===== */
let cabinetTab = "overview";

function renderProfileView() {
    const box = document.getElementById("profileContent");

    if (!currentUser) {
        box.innerHTML = `
            <div class="notice">
                <h2>Жеке кабинет</h2>
                <p>Профиль мен хабарландыруларыңызды көру үшін жүйеге кіріңіз.</p>
                <button type="button" class="btn btn-green" onclick="openAuthModal('login')">Кіру / Тіркелу</button>
            </div>`;
        return;
    }

    const tabs = [
        ["overview", "Шолу", "ph-user-circle"],
        ...(canPublish(currentUser) ? [["listings", "Менің хабарландыруларым", "ph-buildings"]] : []),
        ["favorites", "Таңдаулылар", "ph-heart"],
        ["searches", "Сақталған іздеулер", "ph-bookmark-simple"],
        ["settings", "Баптаулар", "ph-sliders-horizontal"]
    ];
    const fromHash = location.hash.slice(1);
    cabinetTab = tabs.some(t => t[0] === fromHash) ? fromHash : "overview";

    box.innerHTML = `
        <div class="page-title"><h1>Жеке кабинет</h1></div>
        <div class="cabinet">
            <nav class="cabinet-nav">
                ${tabs.map(([key, label, icon]) => `
                    <button type="button" data-tab="${key}" onclick="showCabinetTab('${key}')">
                        <i class="ph ${icon}"></i> ${label}
                    </button>`).join("")}
            </nav>
            <section class="panel" id="cabinetPanel"></section>
        </div>`;
    renderCabinetPanel();
}

function showCabinetTab(tab) {
    cabinetTab = tab;
    history.replaceState(null, "", `#${tab}`);
    renderCabinetPanel();
}

function myApartments() {
    return apartments.filter(a => a.ownerId === currentUser.id);
}

function renderCabinetPanel() {
    document.querySelectorAll(".cabinet-nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === cabinetTab));
    const panel = document.getElementById("cabinetPanel");
    const u = currentUser;

    if (cabinetTab === "overview") {
        const mine = myApartments();
        const stats = canPublish(u)
            ? [[mine.length, "хабарландыру"], [mine.reduce((s, a) => s + (a.views || 0), 0), "қаралым"], [favorites.length, "таңдаулы"], [savedSearches.length, "сақталған іздеу"]]
            : [[favorites.length, "таңдаулы"], [viewedHistory.length, "қаралған"], [savedSearches.length, "сақталған іздеу"], [apartments.length, "ұсыныс каталогта"]];
        panel.innerHTML = `
            <div class="profile-top">
                <div class="avatar">${escapeHtml(u.name.charAt(0).toUpperCase())}</div>
                <div>
                    <h3>${escapeHtml(u.role === "agency" ? u.agencyName : u.name)}</h3>
                    <span class="muted">${ROLE_LABELS[u.role]}</span>
                </div>
            </div>
            <div class="stats">
                ${stats.map(([n, label]) => `<div class="stat"><strong>${n}</strong><span>${label}</span></div>`).join("")}
            </div>
            <dl class="info-list">
                <dt>Аты-жөні</dt><dd>${escapeHtml(u.name)}</dd>
                ${u.role === "agency" ? `<dt>Агенттік</dt><dd>${escapeHtml(u.agencyName)}</dd>` : ""}
                <dt>Телефон</dt><dd>${escapeHtml(u.phone)}</dd>
                <dt>Аккаунт түрі</dt><dd>${ROLE_LABELS[u.role]}</dd>
                <dt>Тіркелген күні</dt><dd>${formatDate(u.registeredAt)}</dd>
            </dl>
            <div class="actions">
                ${canPublish(u) ? `<a class="btn btn-green" href="add-apartment.html">Хабарландыру қосу</a>` : ""}
                <a class="btn btn-outline" href="catalog.html">Каталог</a>
                <a class="btn btn-outline" href="viewed.html">Қаралғандар</a>
            </div>`;
    }

    if (cabinetTab === "listings") {
        const mine = myApartments();
        panel.innerHTML = `
            <h2>Менің хабарландыруларым</h2>
            ${mine.length ? mine.map(a => `
                <div class="my-row">
                    <img src="${escapeHtml(a.images[0])}" alt="">
                    <div class="my-info">
                        <strong>${escapeHtml(a.title)}</strong>
                        <span>${formatTenge(a.price)}${a.dealType === "rent" ? " / ай" : ""}, ${escapeHtml(a.city)}, ${a.views} қаралым, ${formatDate(a.createdAt)}</span>
                    </div>
                    <a class="btn btn-outline btn-sm" href="apartment.html?id=${a.id}">Ашу</a>
                    <button type="button" class="btn btn-outline btn-sm btn-danger-text" onclick="deleteListing(${a.id})">Өшіру</button>
                </div>`).join("")
            : `<div class="notice"><h2>Әзірге хабарландыру жоқ</h2><p>Бірінші хабарландыруды қосыңыз, ол каталогта бірден көрінеді.</p><a class="btn btn-green" href="add-apartment.html">Хабарландыру қосу</a></div>`}`;
    }

    if (cabinetTab === "favorites") {
        panel.innerHTML = `<h2>Таңдаулылар</h2><div class="listing-grid" id="cabinetFavs"></div>`;
        const list = favorites.map(id => apartments.find(a => a.id === id)).filter(Boolean);
        renderCards(list, "cabinetFavs", "Таңдаулылар әзірге бос", "Ұнаған пәтердің жүрекшесін басыңыз.");
    }

    if (cabinetTab === "searches") {
        panel.innerHTML = `
            <h2>Сақталған іздеулер</h2>
            ${savedSearches.length ? savedSearches.map(s => `
                <div class="my-row">
                    <div class="my-info">
                        <strong>${escapeHtml(s.label)}</strong>
                        <span>Каталогтағы фильтрлер жиынтығы</span>
                    </div>
                    <a class="btn btn-outline btn-sm" href="catalog.html${s.query ? "?" + s.query : ""}">Ашу</a>
                    <button type="button" class="btn btn-outline btn-sm btn-danger-text" onclick="deleteSearch(${s.id})">Өшіру</button>
                </div>`).join("")
            : `<div class="notice"><h2>Сақталған іздеу жоқ</h2><p>Каталогта фильтрлерді таңдап, «Іздеуді сақтау» түймесін басыңыз.</p><a class="btn btn-outline" href="catalog.html">Каталогқа өту</a></div>`}`;
    }

    if (cabinetTab === "settings") {
        panel.innerHTML = `
            <h2>Баптаулар</h2>
            <form class="settings-form" onsubmit="saveProfile(event)">
                <div class="field">
                    <label for="setName">Аты-жөні</label>
                    <input type="text" class="input" id="setName" maxlength="60" value="${escapeHtml(u.name)}" required>
                </div>
                ${u.role === "agency" ? `
                <div class="field">
                    <label for="setAgency">Агенттіктің атауы</label>
                    <input type="text" class="input" id="setAgency" maxlength="80" value="${escapeHtml(u.agencyName)}" required>
                </div>` : ""}
                <div class="field">
                    <label>Телефон нөмірі</label>
                    <input type="text" class="input" value="${escapeHtml(u.phone)}" disabled>
                </div>
                <button type="submit" class="btn btn-green">Сақтау</button>
            </form>

            <div class="settings-block">
                <h3>Шығу</h3>
                <p>Осы құрылғыдағы аккаунттан шығасыз.</p>
                <button type="button" class="btn btn-outline" onclick="logoutUser()"><i class="ph ph-sign-out"></i> Шығу</button>
            </div>
            <div class="settings-block">
                <h3>Барлық құрылғылардан шығу</h3>
                <p>Басқа телефон немесе компьютерде кірген болсаңыз, ол жерде де аккаунт жабылады.</p>
                <button type="button" class="btn btn-outline btn-danger-text" onclick="logoutEverywhere()">Барлық құрылғылардан шығу</button>
            </div>`;
    }
}

async function saveProfile(event) {
    event.preventDefault();
    const agency = document.getElementById("setAgency");
    try {
        const result = await api("/api/me", { method: "PUT", body: {
            name: document.getElementById("setName").value.trim(),
            agencyName: agency ? agency.value.trim() : ""
        } });
        currentUser = result.user;
        buildHeader();
        showToast("Өзгерістер сақталды.");
    } catch (e) {
        showToast(errorText(e));
    }
}

async function deleteListing(id) {
    if (!confirm("Хабарландыруды өшіруге сенімдісіз бе?")) return;
    try {
        await api(`/api/apartments/${id}`, { method: "DELETE" });
        apartments = apartments.filter(a => a.id !== id);
        favorites = favorites.filter(f => f !== id);
        saveFavorites();
        renderCabinetPanel();
        showToast("Хабарландыру өшірілді.");
    } catch (e) {
        showToast(errorText(e));
    }
}

function deleteSearch(id) {
    savedSearches = savedSearches.filter(s => s.id !== id);
    saveSearches();
    renderCabinetPanel();
}


/* ---------- ІСКЕ ҚОСУ ---------- */

document.addEventListener("DOMContentLoaded", async () => {
    let serverOk = true;
    try {
        const [me, list] = await Promise.all([api("/api/me"), api("/api/apartments")]);
        currentUser = me.user;
        apartments = list.apartments;
    } catch (e) {
        serverOk = false;
    }

    buildHeader();
    buildModalsAndFooter();
    if (!serverOk) showServerError();

    const pages = {
        home: initHome,
        catalog: initCatalog,
        apartment: initApartment,
        favorites: renderFavoritesPage,
        viewed: renderViewedPage,
        "add-apt": initAddApartment,
        profile: renderProfileView
    };
    const init = pages[document.body.dataset.page];
    if (init) init();
});

// Esc немесе фонға басу — терезені жабады
document.addEventListener("keydown", e => {
    if (e.key === "Escape") document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
});
document.addEventListener("click", e => {
    if (e.target.classList && e.target.classList.contains("modal-backdrop")) e.target.classList.remove("open");
});
