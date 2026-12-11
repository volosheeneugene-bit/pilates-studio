/* =========================================================
   Pilates Lab — interactions
   ========================================================= */

(() => {
  "use strict";

  /* =====================================================
     Заявки сохраняются только в Supabase (таблица bookings).
     Гость — строка без user_id, клиент — с привязкой к аккаунту.
     Отдельные сервисы (Formspree, вебхуки) не используются.
     ===================================================== */

  const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

  let SCHEDULE = {
    1: [
      { time: "08:00", title: "Утренний реформер", trainer: "Анна Ковалёва", level: "Начинающие", direction: "Реформер", duration: "50 мин" },
      { time: "10:00", title: "Мат: сила кора", trainer: "Мария Соколова", level: "Все уровни", direction: "Мат", duration: "50 мин" },
      { time: "18:30", title: "Барре: тонус", trainer: "Елена Лебедева", level: "Средний", direction: "Барре", duration: "45 мин" },
      { time: "20:00", title: "Стретчинг: гибкость", trainer: "Мария Соколова", level: "Все уровни", direction: "Стретчинг", duration: "60 мин" }
    ],
    2: [
      { time: "09:00", title: "Мат: мягкое утро", trainer: "Мария Соколова", level: "Начинающие", direction: "Мат", duration: "50 мин" },
      { time: "12:00", title: "Реформер: продвинутый", trainer: "Анна Ковалёва", level: "Продвинутый", direction: "Реформер", duration: "50 мин" },
      { time: "19:00", title: "Реформер: спина и осанка", trainer: "Анна Ковалёва", level: "Все уровни", direction: "Реформер", duration: "50 мин" },
      { time: "20:30", title: "Стретчинг: restore", trainer: "Мария Соколова", level: "Все уровни", direction: "Стретчинг", duration: "60 мин" }
    ],
    3: [
      { time: "08:00", title: "Барре: экспресс", trainer: "Елена Лебедева", level: "Средний", direction: "Барре", duration: "45 мин" },
      { time: "10:30", title: "Мат: кор и контроль", trainer: "Мария Соколова", level: "Все уровни", direction: "Мат", duration: "50 мин" },
      { time: "18:00", title: "Реформер: базовый", trainer: "Анна Ковалёва", level: "Начинающие", direction: "Реформер", duration: "50 мин" },
      { time: "19:30", title: "Персональная тренировка", trainer: "Анна Ковалёва", level: "Индивидуально", direction: "Персональная тренировка", duration: "50 мин" }
    ],
    4: [
      { time: "09:00", title: "Стретчинг: утро", trainer: "Мария Соколова", level: "Все уровни", direction: "Стретчинг", duration: "60 мин" },
      { time: "12:30", title: "Мат: для начинающих", trainer: "Мария Соколова", level: "Начинающие", direction: "Мат", duration: "50 мин" },
      { time: "18:30", title: "Реформер: продвинутый", trainer: "Анна Ковалёва", level: "Продвинутый", direction: "Реформер", duration: "50 мин" },
      { time: "20:00", title: "Барре: тонус", trainer: "Елена Лебедева", level: "Средний", direction: "Барре", duration: "45 мин" }
    ],
    5: [
      { time: "08:00", title: "Мат: сила кора", trainer: "Мария Соколова", level: "Все уровни", direction: "Мат", duration: "50 мин" },
      { time: "11:00", title: "Реформер: базовый", trainer: "Анна Ковалёва", level: "Начинающие", direction: "Реформер", duration: "50 мин" },
      { time: "18:00", title: "Барре: пятничный тонус", trainer: "Елена Лебедева", level: "Средний", direction: "Барре", duration: "45 мин" },
      { time: "19:30", title: "Стретчинг: гибкость", trainer: "Мария Соколова", level: "Все уровни", direction: "Стретчинг", duration: "60 мин" }
    ],
    6: [
      { time: "10:00", title: "Реформер: суббота", trainer: "Анна Ковалёва", level: "Все уровни", direction: "Реформер", duration: "50 мин" },
      { time: "11:30", title: "Мат: все уровни", trainer: "Мария Соколова", level: "Все уровни", direction: "Мат", duration: "50 мин" },
      { time: "13:00", title: "Барре: тонус", trainer: "Елена Лебедева", level: "Средний", direction: "Барре", duration: "45 мин" },
      { time: "14:30", title: "Стретчинг: глубокий", trainer: "Мария Соколова", level: "Все уровни", direction: "Стретчинг", duration: "60 мин" }
    ],
    7: [
      { time: "10:30", title: "Стретчинг: восстановление", trainer: "Мария Соколова", level: "Все уровни", direction: "Стретчинг", duration: "60 мин" },
      { time: "12:00", title: "Мат: мягкий старт", trainer: "Мария Соколова", level: "Начинающие", direction: "Мат", duration: "50 мин" },
      { time: "13:30", title: "Реформер: базовый", trainer: "Анна Ковалёва", level: "Начинающие", direction: "Реформер", duration: "50 мин" }
    ]
  };

  const isoWeekday = (date) => (date.getDay() === 0 ? 7 : date.getDay());

  const today = new Date();
  let currentDay = isoWeekday(today);
  const todayWeekday = currentDay;

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));

  const toISODate = (date) => {
    const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 10);
  };

  const nextDateForWeekday = (weekday) => {
    const d = new Date();
    const diff = (weekday - isoWeekday(d) + 7) % 7;
    d.setDate(d.getDate() + diff);
    return toISODate(d);
  };

  /* ---------- Header / mobile menu ---------- */

  const header = document.querySelector(".site-header");
  const burger = document.querySelector(".burger");
  const mobileMenu = document.getElementById("mobile-menu");

  const setHeaderState = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  };
  setHeaderState();
  window.addEventListener("scroll", setHeaderState, { passive: true });

  const closeMenu = () => {
    if (!mobileMenu || mobileMenu.hidden) return;
    mobileMenu.hidden = true;
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Открыть меню");
    document.body.classList.remove("menu-open");
  };

  if (burger && mobileMenu) {
    burger.addEventListener("click", () => {
      const open = mobileMenu.hidden;
      mobileMenu.hidden = !open;
      burger.setAttribute("aria-expanded", String(open));
      burger.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
      document.body.classList.toggle("menu-open", open);
    });

    mobileMenu.addEventListener("click", (event) => {
      if (event.target.closest("a, button")) closeMenu();
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 960) closeMenu();
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  /* ---------- Nav active state ---------- */

  const navLinks = [...document.querySelectorAll('.nav a[href^="#"], .mobile-menu a[href^="#"]')];
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  if ("IntersectionObserver" in window && sections.length) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = "#" + entry.target.id;
        navLinks.forEach((link) => {
          link.classList.toggle("is-active", link.getAttribute("href") === id);
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
    sections.forEach((section) => observer.observe(section));
  }

  /* ---------- Reveal on scroll ---------- */

  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const revealObserver = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- Schedule ---------- */

  const tabsWrap = document.getElementById("day-tabs");
  const scheduleList = document.getElementById("schedule-list");

  const renderTabs = () => {
    if (!tabsWrap) return;
    tabsWrap.innerHTML = "";
    DAYS.forEach((label, index) => {
      const dayNumber = index + 1;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day-tab";
      btn.textContent = label;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(dayNumber === currentDay));
      btn.setAttribute("aria-controls", "schedule-list");
      btn.dataset.day = String(dayNumber);
      if (dayNumber === todayWeekday) btn.classList.add("is-today");
      btn.addEventListener("click", () => selectDay(dayNumber));
      tabsWrap.appendChild(btn);
    });
  };

  // Занятость по занятиям: ключ "sessionId|дата" → занято мест.
  // Заполняется из RPC class_availability после загрузки расписания.
  let AVAILABILITY = {};
  let AVAILABILITY_LOADED = false;

  const seatsWord = (count) => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return "место";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "места";
    return "мест";
  };

  const renderSchedule = () => {
    if (!scheduleList) return;
    const items = SCHEDULE[currentDay] || [];
    if (!items.length) {
      scheduleList.innerHTML = '<p class="schedule-empty">В этот день занятий нет. Напишите нам — подберём удобное время.</p>';
      return;
    }
    const occurrenceDate = nextDateForWeekday(currentDay);
    const now = new Date();
    scheduleList.innerHTML = items.map((item) => {
      const capacity = Number(item.capacity) || 8;
      const taken = item.id
        ? (AVAILABILITY[`${item.id}|${occurrenceDate}`] ?? (AVAILABILITY_LOADED ? 0 : undefined))
        : undefined;
      const startsAt = new Date(`${occurrenceDate}T${String(item.time).slice(0, 5)}:00`);
      const isPast = startsAt < now;
      const seatsLeft = typeof taken === "number" ? capacity - taken : null;
      const isFull = seatsLeft !== null && seatsLeft <= 0;

      let seatsHtml = "";
      if (!isPast && seatsLeft !== null && seatsLeft > 0) {
        seatsHtml = `<span class="schedule-seats">Осталось ${seatsLeft} ${seatsWord(seatsLeft)}</span>`;
      } else if (isFull && !isPast) {
        seatsHtml = '<span class="schedule-seats is-full">Мест нет</span>';
      }

      const button = isPast
        ? '<button class="btn btn-ghost" type="button" disabled>Прошло</button>'
        : isFull
          ? '<button class="btn btn-ghost" type="button" disabled>Мест нет</button>'
          : `<button class="btn btn-ghost" type="button"
              data-open-booking
              data-session-id="${item.id ? escapeHtml(item.id) : ""}"
              data-direction="${escapeHtml(item.direction)}"
              data-title="${escapeHtml(item.title)}"
              data-trainer="${escapeHtml(item.trainer)}"
              data-time="${escapeHtml(item.time)}"
              data-seats-left="${seatsLeft !== null ? seatsLeft : ""}"
              data-weekday="${currentDay}">Записаться</button>`;

      return `
        <div class="schedule-row${isPast ? " is-past" : ""}">
          <div class="schedule-time">${escapeHtml(item.time)}</div>
          <div class="schedule-title">
            <strong>${escapeHtml(item.title)}</strong>
            <span>${escapeHtml(item.trainer)} · ${escapeHtml(item.duration)}</span>
            ${seatsHtml}
          </div>
          <div class="schedule-level">${escapeHtml(item.level)}</div>
          ${button}
        </div>`;
    }).join("");
  };

  const selectDay = (dayNumber) => {
    currentDay = dayNumber;
    tabsWrap.querySelectorAll(".day-tab").forEach((tab) => {
      const selected = Number(tab.dataset.day) === dayNumber;
      tab.setAttribute("aria-selected", String(selected));
      if (document.activeElement === tab && selected) tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    renderSchedule();
  };

  if (tabsWrap && scheduleList) {
    renderTabs();
    renderSchedule();

    tabsWrap.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const tabs = [...tabsWrap.querySelectorAll(".day-tab")];
      const current = tabs.findIndex((tab) => Number(tab.dataset.day) === currentDay);
      const next = (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      selectDay(Number(tabs[next].dataset.day));
    });
  }

  /* ---------- Расписание из базы ---------- */

  /* ---------- Тренеры и расписание из базы ---------- */

  const initialsOf = (name) =>
    String(name || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0])
      .join("")
      .toUpperCase() || "—";

  const tagsArray = (tags) => {
    if (Array.isArray(tags)) return tags.map((tag) => String(tag).trim()).filter(Boolean);
    if (typeof tags === "string" && tags.trim()) return tags.split(",").map((tag) => tag.trim()).filter(Boolean);
    return [];
  };

  const loadTrainers = async () => {
    if (!window.sb) return;
    const grid = document.getElementById("team-grid");
    if (!grid) return;

    try {
      const { data, error } = await window.sb
        .from("trainers")
        .select("name, role, bio, tags, photo_url")
        .eq("active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (error || !data || !data.length) return;

      grid.innerHTML = "";

      data.forEach((trainer, index) => {
        const card = document.createElement("article");
        card.className = "team-card";

        if (trainer.photo_url) {
          const photo = document.createElement("img");
          photo.className = "team-photo";
          photo.src = trainer.photo_url;
          photo.alt = trainer.name || "";
          photo.loading = "lazy";
          card.append(photo);
        } else {
          const avatar = document.createElement("div");
          avatar.className = "team-avatar tone-" + ((index % 3) + 1);
          avatar.setAttribute("aria-hidden", "true");
          avatar.textContent = initialsOf(trainer.name);
          card.append(avatar);
        }

        const heading = document.createElement("h3");
        heading.textContent = trainer.name || "";

        const role = document.createElement("p");
        role.className = "team-role";
        role.textContent = trainer.role || "";

        const bio = document.createElement("p");
        bio.className = "team-bio";
        bio.textContent = trainer.bio || "";

        card.append(heading, role, bio);

        const tags = tagsArray(trainer.tags);
        if (tags.length) {
          const tagsWrap = document.createElement("p");
          tagsWrap.className = "team-tags";
          tags.forEach((tag) => {
            const span = document.createElement("span");
            span.textContent = tag;
            tagsWrap.append(span);
          });
          card.append(tagsWrap);
        }

        grid.append(card);
      });
    } catch (error) {
      console.warn("Тренеры из базы недоступны, показываем карточки из разметки.", error);
    }
  };

  const loadScheduleFromDb = async () => {
    if (!window.sb) return;
    try {
      const nameByTrainerId = {};
      try {
        const trainersRes = await window.sb
          .from("trainers")
          .select("id, name")
          .order("name", { ascending: true });
        if (!trainersRes.error && trainersRes.data) {
          trainersRes.data.forEach((trainer) => {
            nameByTrainerId[trainer.id] = trainer.name;
          });
        }
      } catch (_) {
        /* таблица тренеров может отсутствовать до миграции — не критично */
      }

      const attempts = [
        "id, weekday, time, title, trainer, trainer_id, level, direction, duration, capacity",
        "id, weekday, time, title, trainer, trainer_id, level, direction, duration",
        "id, weekday, time, title, trainer, level, direction, duration"
      ];
      let result = null;
      for (const columns of attempts) {
        result = await window.sb
          .from("class_sessions")
          .select(columns)
          .eq("active", true)
          .order("time", { ascending: true });
        if (!result.error) break;
        if (!/trainer_id|capacity/.test(result.error.message || "")) break;
      }

      const { data, error } = result || {};
      if (error || !data || !data.length) return;

      const next = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
      data.forEach((row) => {
        const day = Number(row.weekday);
        if (!next[day]) return;
        next[day].push({
          id: row.id || null,
          time: String(row.time || "").slice(0, 5),
          title: row.title || "",
          trainer: nameByTrainerId[row.trainer_id] || row.trainer || "",
          level: row.level || "Все уровни",
          direction: row.direction || "",
          duration: row.duration || "",
          capacity: Number(row.capacity) || 8
        });
      });

      SCHEDULE = next;

      try {
        const availability = await window.sb.rpc("class_availability");
        if (!availability.error && availability.data) {
          AVAILABILITY = {};
          availability.data.forEach((row) => {
            AVAILABILITY[`${row.class_session_id}|${row.date}`] = Number(row.taken) || 0;
          });
          AVAILABILITY_LOADED = true;
        }
      } catch (_) {
        /* RPC появится после миграции capacity-and-past.sql — не критично */
      }

      renderSchedule();
    } catch (error) {
      console.warn("Расписание из базы недоступно, показываем демо-данные.", error);
    }
  };

  loadTrainers();
  loadScheduleFromDb();

  /* ---------- Booking dialog ---------- */

  const dialog = document.getElementById("booking-dialog");
  const dialogContext = document.getElementById("dialog-context");

  const resetFormState = (form) => {
    form.reset();
    form.hidden = false;
    form.querySelectorAll(".field-error").forEach((el) => { el.hidden = true; el.textContent = ""; });
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    const submit = form.querySelector('button[type="submit"]');
    if (submit) { submit.disabled = false; submit.textContent = "Отправить заявку"; }
    const wrapper = form.parentElement;
    const success = wrapper && wrapper.querySelector(".form-success");
    if (success) success.hidden = true;
  };

  const openDialog = (trigger) => {
    if (!dialog) return;
    closeMenu();
    const form = dialog.querySelector(".js-booking-form");
    resetFormState(form);

    const direction = trigger.dataset.direction || "";
    const title = trigger.dataset.title || "";
    const trainer = trigger.dataset.trainer || "";
    const time = trigger.dataset.time || "";
    const weekday = trigger.dataset.weekday ? Number(trigger.dataset.weekday) : null;

    const sessionField = form.querySelector('input[name="class_session_id"]');
    if (sessionField) sessionField.value = trigger.dataset.sessionId || "";

    const select = form.querySelector('select[name="direction"]');
    if (select && direction) {
      const option = [...select.options].find((opt) => opt.text.trim() === direction);
      if (option) select.value = option.value || option.text;
    }

    if (weekday) {
      const date = form.querySelector('input[name="date"]');
      if (date) date.value = nextDateForWeekday(weekday);
    }
    if (time) {
      const timeInput = form.querySelector('input[name="time"]');
      if (timeInput) timeInput.value = time;
    }
    if (trainer) {
      const comment = form.querySelector('textarea[name="comment"]');
      if (comment && !comment.value) comment.value = "Инструктор: " + trainer;
    }

    if (dialogContext) {
      const seatsLeft = trigger.dataset.seatsLeft ? Number(trigger.dataset.seatsLeft) : null;
      const context = [
        title || direction,
        weekday ? DAYS[weekday - 1] : "",
        time,
        trainer,
        seatsLeft !== null && !Number.isNaN(seatsLeft) ? `осталось мест: ${seatsLeft}` : ""
      ].filter(Boolean);
      dialogContext.textContent = context.join(" · ");
      dialogContext.hidden = context.length === 0;
    }

    dialog.showModal();
    document.body.classList.add("dialog-open");
  };

  const closeDialog = () => {
    if (!dialog || !dialog.open) return;
    dialog.close();
  };

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-open-booking]");
    if (trigger) openDialog(trigger);
  });

  if (dialog) {
    dialog.addEventListener("close", () => {
      document.body.classList.remove("dialog-open");
    });

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog();
    });

    dialog.querySelectorAll(".dialog-close").forEach((btn) => {
      btn.addEventListener("click", closeDialog);
    });
  }

  /* ---------- Forms ---------- */

  const saveBooking = async (payload) => {
    if (!window.sb) throw new Error("Supabase не настроен");

    const { data } = await window.sb.auth.getSession();
    const session = data && data.session;

    const { error } = await window.sb.from("bookings").insert({
      user_id: session ? session.user.id : null,
      name: payload.name,
      phone: payload.phone,
      direction: payload.direction,
      date: payload.date || null,
      time: payload.time || null,
      class_session_id: payload.classSessionId || null,
      comment: payload.comment || null
    });

    if (error) throw error;
  };

  const formatPhone = (input) => {
    let digits = input.value.replace(/\D/g, "");
    if (!digits) { input.value = ""; return; }
    if (digits[0] === "8") digits = "7" + digits.slice(1);
    if (digits[0] === "9") digits = "7" + digits;
    if (digits[0] !== "7") return;
    digits = digits.slice(0, 11);

    let out = "+7";
    if (digits.length > 1) out += " (" + digits.slice(1, 4);
    if (digits.length >= 4) out += ") " + digits.slice(4, 7);
    if (digits.length >= 7) out += "-" + digits.slice(7, 9);
    if (digits.length >= 9) out += "-" + digits.slice(9, 11);
    input.value = out;
  };

  const showError = (form, name, message) => {
    const error = form.querySelector(`[data-error-for="${name}"]`);
    const input = form.querySelector(`[name="${name}"]`);
    if (error) { error.textContent = message; error.hidden = false; }
    if (input) input.setAttribute("aria-invalid", "true");
  };

  const clearErrors = (form) => {
    form.querySelectorAll(".field-error").forEach((el) => { el.hidden = true; el.textContent = ""; });
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  };

  const validateForm = (form) => {
    clearErrors(form);
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const direction = String(data.get("direction") || "").trim();
    const consent = data.get("consent");
    const honeypot = String(data.get("_gotcha") || "").trim();
    let firstInvalid = null;

    if (name.length < 2) {
      showError(form, "name", "Напишите, как к вам обращаться");
      firstInvalid = firstInvalid || form.querySelector('[name="name"]');
    }
    if (phone.replace(/\D/g, "").length < 10) {
      showError(form, "phone", "Введите корректный номер телефона");
      firstInvalid = firstInvalid || form.querySelector('[name="phone"]');
    }
    if (!direction) {
      showError(form, "direction", "Выберите направление");
      firstInvalid = firstInvalid || form.querySelector('[name="direction"]');
    }
    const dateValue = String(data.get("date") || "");
    const timeValue = String(data.get("time") || "");
    const sessionValue = String(data.get("class_session_id") || "").trim();
    const classSessionId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionValue)
      ? sessionValue
      : null;

    if (!consent) {
      showError(form, "consent", "Нужно согласие на обработку данных");
      firstInvalid = firstInvalid || form.querySelector('[name="consent"]');
    }
    if (dateValue && timeValue) {
      const startsAt = new Date(`${dateValue}T${timeValue}:00`);
      if (!Number.isNaN(startsAt.getTime()) && startsAt < new Date()) {
        showError(form, "date", "Это время уже прошло. Выберите другую дату или время");
        firstInvalid = firstInvalid || form.querySelector('[name="date"]');
      }
    } else if (dateValue && dateValue < toISODate(new Date())) {
      showError(form, "date", "Выберите дату не раньше сегодняшней");
      firstInvalid = firstInvalid || form.querySelector('[name="date"]');
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return null;
    }

    return {
      name,
      phone,
      direction,
      date: dateValue,
      time: timeValue,
      classSessionId,
      comment: String(data.get("comment") || "").trim(),
      honeypot
    };
  };

  const setNote = (form) => {
    const note = form.querySelector("[data-form-note]");
    if (!note) return;
    note.textContent = window.sb
      ? "Нажимая кнопку, вы соглашаетесь с политикой конфиденциальности."
      : "Форма временно недоступна. Позвоните нам: +7 (999) 123-45-67.";
  };

  document.querySelectorAll(".js-booking-form").forEach((form) => {
    setNote(form);

    const phoneInput = form.querySelector('input[name="phone"]');
    if (phoneInput) phoneInput.addEventListener("input", () => formatPhone(phoneInput));

    const dateInput = form.querySelector('input[name="date"]');
    if (dateInput) dateInput.min = toISODate(today);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = validateForm(form);
      if (!payload) return;

      const submit = form.querySelector('button[type="submit"]');
      const original = submit.textContent;
      submit.disabled = true;
      submit.textContent = "Отправляем…";

      try {
        if (payload.honeypot) {
          // Скрытое поле заполнили — это бот. Показываем успех, но ничего не сохраняем.
          await new Promise((resolve) => setTimeout(resolve, 600));
        } else {
          await saveBooking(payload);

          const success = form.parentElement.querySelector(".form-success");
          form.hidden = true;
          if (success) success.hidden = false;
          form.parentElement.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      } catch (error) {
        const note = form.querySelector("[data-form-note]");
        console.error("Заявка не сохранена:", error);
        const text = (error && error.message) || "";
        let message = "Не удалось отправить. Проверьте интернет или позвоните нам: +7 (999) 123-45-67.";
        if (/Слишком много заявок/.test(text)) message = text;
        else if (/прошедшее занятие/.test(text)) message = "Это время уже прошло. Выберите другую дату или время.";
        else if (/нет мест/i.test(text)) message = "На это занятие мест не осталось. Выберите другое время или позвоните нам.";
        else if (/Укажите (имя|корректный телефон)/.test(text)) message = text;
        else if (/Комментарий слишком длинный/.test(text)) message = text;
        else if (!window.sb) message = "Форма временно недоступна. Позвоните нам: +7 (999) 123-45-67.";
        if (note) note.textContent = message;
      } finally {
        submit.disabled = false;
        submit.textContent = original;
      }
    });

    form.parentElement.querySelectorAll("[data-reset-form]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wrapper = form.closest("dialog");
        resetFormState(form);
        if (wrapper) closeDialog();
      });
    });
  });

  /* ---------- Footer year ---------- */

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
