/* =========================================================
   Pilates Lab — личный кабинет
   ========================================================= */

(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const authView = $("#auth-view");
  const dashboard = $("#dashboard");
  const setupNotice = $("#setup-notice");
  const loginForm = $("#login-form");
  const signupForm = $("#signup-form");
  const bookingsBox = $("#bookings");
  const userEmail = $("#user-email");
  const logoutBtn = $("#logout");
  const tabs = $$(".auth-tab");

  const STATUS_LABELS = {
    new: "Новая",
    confirmed: "Подтверждена",
    cancelled: "Отменена",
    done: "Завершена"
  };

  const ERROR_MESSAGES = {
    "Invalid login credentials": "Неверный email или пароль.",
    "Email not confirmed": "Сначала подтвердите почту — мы отправили письмо при регистрации.",
    "User already registered": "Такой email уже зарегистрирован. Войдите или восстановите пароль.",
    "Password should be at least 6 characters": "Пароль должен быть не короче 6 символов.",
    "Unable to validate email address: invalid format": "Проверьте адрес почты."
  };

  const messageFor = (form) => form.querySelector("[data-message]");

  const setMessage = (form, text, type = "error") => {
    const el = messageFor(form);
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
      el.className = "auth-message";
      return;
    }
    el.textContent = text;
    el.className = "auth-message is-" + type;
    el.hidden = false;
  };

  const setBusy = (form, busy, busyText) => {
    const submit = form.querySelector('button[type="submit"]');
    if (!submit) return;
    if (busy) {
      submit.dataset.label = submit.textContent;
      submit.disabled = true;
      submit.textContent = busyText;
    } else {
      submit.disabled = false;
      submit.textContent = submit.dataset.label || "Отправить";
    }
  };

  const switchTab = (name) => {
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    if (loginForm) loginForm.hidden = name !== "login";
    if (signupForm) signupForm.hidden = name !== "signup";
    const form = name === "signup" ? signupForm : loginForm;
    if (form) form.querySelector("input")?.focus({ preventScroll: true });
  };

  const showAuth = () => {
    if (dashboard) dashboard.hidden = true;
    if (authView) authView.hidden = false;
  };

  const showDashboard = (session) => {
    if (authView) authView.hidden = true;
    if (dashboard) dashboard.hidden = false;
    if (userEmail) userEmail.textContent = session.user.email || "";
    loadBookings();
  };

  const formatDate = (iso) => {
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", weekday: "short" }).format(date);
  };

  const buildBooking = (booking) => {
    const item = document.createElement("article");
    item.className = "booking-item";

    const dateBox = document.createElement("div");
    dateBox.className = "booking-date";
    const day = document.createElement("span");
    day.className = "booking-day";
    const month = document.createElement("span");
    month.className = "booking-month";

    if (booking.date) {
      const [y, m, d] = booking.date.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      day.textContent = String(d);
      month.textContent = new Intl.DateTimeFormat("ru-RU", { month: "short" }).format(date).replace(".", "");
    } else {
      day.textContent = "—";
      month.textContent = "дата";
    }
    dateBox.append(day, month);

    const info = document.createElement("div");
    info.className = "booking-info";

    const title = document.createElement("h2");
    title.textContent = booking.direction || "Занятие";

    const when = document.createElement("p");
    const time = booking.time ? String(booking.time).slice(0, 5) : "";
    when.textContent = [formatDate(booking.date), time].filter(Boolean).join(" · ") || "Время уточняется";

    const meta = document.createElement("p");
    meta.className = "booking-meta";
    meta.textContent = [booking.name, booking.phone].filter(Boolean).join(" · ");

    info.append(title, when, meta);

    const status = document.createElement("span");
    status.className = "status status-" + (booking.status || "new");
    status.textContent = STATUS_LABELS[booking.status] || "Новая";

    item.append(dateBox, info, status);
    return item;
  };

  const renderEmpty = (text) => {
    if (!bookingsBox) return;
    bookingsBox.innerHTML = "";
    const box = document.createElement("div");
    box.className = "booking-empty";
    const strong = document.createElement("strong");
    strong.textContent = "Пока нет записей";
    const p = document.createElement("p");
    p.textContent = text;
    box.append(strong, p);
    bookingsBox.append(box);
  };

  const loadBookings = async () => {
    if (!window.sb || !bookingsBox) return;
    bookingsBox.innerHTML = '<p class="booking-empty">Загружаем записи…</p>';

    const { data, error } = await window.sb
      .from("bookings")
      .select("id, direction, date, time, status, name, phone, comment, created_at")
      .order("date", { ascending: true, nullsFirst: false })
      .order("time", { ascending: true, nullsFirst: false });

    if (error) {
      console.error("bookings:", error);
      const missing = error.code === "42P01" || /does not exist/i.test(error.message || "");
      renderEmpty(missing
        ? "Таблица bookings не создана. Выполните supabase/schema.sql в Supabase."
        : "Не удалось загрузить записи. Обновите страницу.");
      return;
    }

    if (!data || !data.length) {
      renderEmpty("Запишитесь на занятие на главной странице — оно появится здесь.");
      return;
    }

    bookingsBox.innerHTML = "";
    data.forEach((booking) => bookingsBox.append(buildBooking(booking)));
  };

  const init = async () => {
    const year = $("#year");
    if (year) year.textContent = String(new Date().getFullYear());

    if (!window.isSupabaseConfigured) {
      if (setupNotice) setupNotice.hidden = false;
      return;
    }

    const { data } = await window.sb.auth.getSession();
    if (data.session) showDashboard(data.session);
    else showAuth();

    window.sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        showAuth();
        return;
      }
      showDashboard(session);
    });
  };

  /* ---------- Tabs ---------- */

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-tab]");
    if (trigger && !trigger.classList.contains("auth-tab")) {
      switchTab(trigger.dataset.tab);
    }
  });

  tabs.forEach((tab) => {
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const next = event.key === "ArrowRight" ? "signup" : "login";
      switchTab(next);
      tabs.find((t) => t.dataset.tab === next)?.focus();
    });
  });

  /* ---------- Login ---------- */

  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    setMessage(loginForm, "");

    const email = loginForm.elements.email.value.trim();
    const password = loginForm.elements.password.value;

    if (!email || !password) {
      setMessage(loginForm, "Введите email и пароль.");
      return;
    }

    setBusy(loginForm, true, "Входим…");
    const { error } = await window.sb.auth.signInWithPassword({ email, password });
    setBusy(loginForm, false);

    if (error) {
      console.error("login:", error);
      setMessage(loginForm, ERROR_MESSAGES[error.message] || "Не удалось войти. Попробуйте ещё раз.");
      return;
    }

    loginForm.reset();
  });

  /* ---------- Sign up ---------- */

  signupForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    setMessage(signupForm, "");

    const email = signupForm.elements.email.value.trim();
    const password = signupForm.elements.password.value;
    const consent = signupForm.elements.consent.checked;

    if (!email || !password) {
      setMessage(signupForm, "Введите email и пароль.");
      return;
    }
    if (password.length < 6) {
      setMessage(signupForm, "Пароль должен быть не короче 6 символов.");
      return;
    }
    if (!consent) {
      setMessage(signupForm, "Нужно согласие на обработку персональных данных.");
      return;
    }

    setBusy(signupForm, true, "Создаём…");
    const { data, error } = await window.sb.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin + window.location.pathname }
    });
    setBusy(signupForm, false);

    if (error) {
      console.error("signup:", error);
      setMessage(signupForm, ERROR_MESSAGES[error.message] || "Не удалось создать аккаунт. Попробуйте ещё раз.");
      return;
    }

    signupForm.reset();

    if (data.session) {
      showDashboard(data.session);
      return;
    }

    setMessage(signupForm, "Аккаунт создан. Подтвердите почту по ссылке из письма — и войдите.", "success");
  });

  /* ---------- Logout ---------- */

  logoutBtn?.addEventListener("click", async () => {
    await window.sb.auth.signOut();
    showAuth();
    switchTab("login");
  });

  init();
})();
