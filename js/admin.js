/* =========================================================
   Pilates Lab — админка студии
   ========================================================= */

(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const DAYS = { 1: "Понедельник", 2: "Вторник", 3: "Среда", 4: "Четверг", 5: "Пятница", 6: "Суббота", 7: "Воскресенье" };
  const STATUS_LABELS = { new: "Новая", confirmed: "Подтверждена", cancelled: "Отменена", done: "Завершена" };

  const gate = $("#gate");
  const gateForm = $("#gate-form");
  const denied = $("#denied");
  const admin = $("#admin");
  const setupNotice = $("#setup-notice");
  const logoutBtn = $("#logout");

  let bookings = [];
  let classes = [];
  let session = null;

  const setMessage = (el, text, type = "error") => {
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
      el.className = el.className.replace(/\s*is-(error|success|info)/g, "");
      return;
    }
    el.textContent = text;
    el.className = el.className.replace(/\s*is-(error|success|info)/g, "") + " is-" + type;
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
      submit.textContent = submit.dataset.label || submit.textContent;
    }
  };

  const showOnly = (section) => {
    [gate, denied, admin].forEach((el) => {
      if (el) el.hidden = el !== section;
    });
    if (logoutBtn) logoutBtn.hidden = section !== admin;
  };

  const showGate = () => {
    session = null;
    showOnly(gate);
    gateForm?.elements.email.focus({ preventScroll: true });
  };

  const showDenied = (currentSession, text) => {
    session = currentSession;
    const emailEl = $("#denied-email");
    if (emailEl) emailEl.textContent = currentSession?.user?.email || "";
    const textEl = $("#denied-text");
    if (textEl && text) textEl.textContent = text;
    showOnly(denied);
  };

  const showAdmin = (currentSession) => {
    session = currentSession;
    const emailEl = $("#admin-email");
    if (emailEl) emailEl.textContent = currentSession.user.email || "";
    showOnly(admin);
    loadBookings();
    loadClasses();
  };

  const checkAdmin = async (currentSession) => {
    const { data, error } = await window.sb
      .from("admins")
      .select("user_id")
      .eq("user_id", currentSession.user.id)
      .maybeSingle();

    if (error) {
      console.error("admins:", error);
      const missing = error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message || "");
      showDenied(currentSession, missing
        ? "Таблица администраторов не создана. Выполните supabase/admin.sql в Supabase."
        : "Не удалось проверить права доступа. Обновите страницу.");
      return;
    }

    if (!data) {
      showDenied(currentSession, "Этот аккаунт не добавлен в администраторы студии.");
      return;
    }

    showAdmin(currentSession);
  };

  const init = async () => {
    const year = $("#year");
    if (year) year.textContent = String(new Date().getFullYear());

    if (!window.isSupabaseConfigured) {
      if (setupNotice) setupNotice.hidden = false;
      return;
    }

    gate?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = gateForm.querySelector("[data-message]");
      setMessage(message, "");

      const email = gateForm.elements.email.value.trim();
      const password = gateForm.elements.password.value;
      if (!email || !password) {
        setMessage(message, "Введите email и пароль.");
        return;
      }

      setBusy(gateForm, true, "Входим…");
      const { data, error } = await window.sb.auth.signInWithPassword({ email, password });
      setBusy(gateForm, false);

      if (error) {
        console.error("gate:", error);
        setMessage(message, "Неверный email или пароль.");
        return;
      }

      gateForm.reset();
      checkAdmin(data.session);
    });

    $("#denied-logout")?.addEventListener("click", async () => {
      await window.sb.auth.signOut();
      showGate();
    });

    logoutBtn?.addEventListener("click", async () => {
      await window.sb.auth.signOut();
      showGate();
    });

    const { data } = await window.sb.auth.getSession();
    if (data.session) await checkAdmin(data.session);
    else showGate();

    window.sb.auth.onAuthStateChange((event, currentSession) => {
      if (event === "INITIAL_SESSION") return;
      if (!currentSession || event === "SIGNED_OUT") showGate();
    });
  };

  /* ---------- Tabs ---------- */

  $$(".panel-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".panel-tab").forEach((item) => {
        item.setAttribute("aria-selected", String(item === tab));
      });
      $("#panel-bookings").hidden = tab.dataset.panel !== "bookings";
      $("#panel-schedule").hidden = tab.dataset.panel !== "schedule";
    });
  });

  /* ---------- Bookings ---------- */

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const formatShortDate = (iso) => {
    if (!iso) return "Без даты";
    const [y, m, d] = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(new Date(y, m - 1, d));
  };

  const renderStats = () => {
    const today = todayISO();
    $("#stat-new").textContent = String(bookings.filter((b) => b.status === "new").length);
    $("#stat-today").textContent = String(bookings.filter((b) => b.date === today).length);
    $("#stat-total").textContent = String(bookings.length);
  };

  const filteredBookings = () => {
    const status = $("#filter-status").value;
    const date = $("#filter-date").value;
    const query = $("#filter-search").value.trim().toLowerCase();

    return bookings.filter((booking) => {
      if (status && booking.status !== status) return false;
      if (date && booking.date !== date) return false;
      if (query) {
        const haystack = [booking.name, booking.phone, booking.direction].join(" ").toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  };

  const statusSelect = (booking) => {
    const select = document.createElement("select");
    select.className = "status-select";
    select.dataset.id = booking.id;
    select.setAttribute("aria-label", "Статус заявки");

    Object.entries(STATUS_LABELS).forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      if (booking.status === value) option.selected = true;
      select.append(option);
    });

    return select;
  };

  const renderBookings = () => {
    const tbody = $("#bookings-body");
    const wrap = $(".table-wrap");
    const empty = $("#bookings-empty");
    const rows = filteredBookings();

    tbody.innerHTML = "";
    wrap.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    if (!rows.length) empty.textContent = "Заявок нет.";

    rows.forEach((booking) => {
      const tr = document.createElement("tr");

      const dateCell = document.createElement("td");
      dateCell.className = "cell-date";
      const strong = document.createElement("strong");
      strong.textContent = formatShortDate(booking.date);
      const span = document.createElement("span");
      span.textContent = booking.time ? String(booking.time).slice(0, 5) : "время не выбрано";
      dateCell.append(strong, span);

      const nameCell = document.createElement("td");
      nameCell.textContent = booking.name || "—";

      const phoneCell = document.createElement("td");
      if (booking.phone) {
        const link = document.createElement("a");
        link.href = "tel:" + booking.phone.replace(/[^\d+]/g, "");
        link.textContent = booking.phone;
        phoneCell.append(link);
      } else {
        phoneCell.textContent = "—";
      }

      const directionCell = document.createElement("td");
      directionCell.textContent = booking.direction || "—";

      const commentCell = document.createElement("td");
      commentCell.className = "cell-comment";
      commentCell.textContent = booking.comment || "—";

      const statusCell = document.createElement("td");
      statusCell.append(statusSelect(booking));

      tr.append(dateCell, nameCell, phoneCell, directionCell, commentCell, statusCell);
      tbody.append(tr);
    });
  };

  const loadBookings = async () => {
    const tbody = $("#bookings-body");
    const empty = $("#bookings-empty");
    tbody.innerHTML = "";
    empty.hidden = false;
    empty.textContent = "Загружаем заявки…";

    const { data, error } = await window.sb
      .from("bookings")
      .select("id, name, phone, direction, date, time, comment, status, created_at")
      .order("date", { ascending: true, nullsFirst: false })
      .order("time", { ascending: true, nullsFirst: false });

    if (error) {
      console.error("bookings:", error);
      empty.textContent = "Не удалось загрузить заявки.";
      return;
    }

    bookings = data || [];
    renderStats();
    renderBookings();
  };

  $("#bookings-body")?.addEventListener("change", async (event) => {
    const select = event.target.closest(".status-select");
    if (!select) return;

    const id = select.dataset.id;
    const status = select.value;
    const current = bookings.find((booking) => booking.id === id);
    const previous = current ? current.status : null;

    select.disabled = true;
    const { error } = await window.sb.from("bookings").update({ status }).eq("id", id);
    select.disabled = false;

    if (error) {
      console.error("status:", error);
      select.value = previous || "new";
      setMessage($("#bookings-message"), "Не удалось изменить статус. Обновите страницу.");
      return;
    }

    if (current) current.status = status;
    setMessage($("#bookings-message"), "Статус обновлён.", "success");
    renderStats();
  });

  ["#filter-status", "#filter-date", "#filter-search"].forEach((selector) => {
    $(selector)?.addEventListener("input", renderBookings);
  });

  $("#filters-reset")?.addEventListener("click", () => {
    $("#filter-status").value = "";
    $("#filter-date").value = "";
    $("#filter-search").value = "";
    renderBookings();
  });

  /* ---------- Schedule ---------- */

  const classForm = $("#class-form");
  const classMessage = $("#class-message");

  const resetClassForm = () => {
    classForm.reset();
    $("#class-id").value = "";
    $("#class-active").checked = true;
    $("#class-form-title").textContent = "Добавить занятие";
    $("#class-submit").textContent = "Добавить";
    $("#class-cancel").hidden = true;
    setMessage(classMessage, "");
  };

  const fillClassForm = (id) => {
    const item = classes.find((row) => row.id === id);
    if (!item) return;

    $("#class-id").value = item.id;
    $("#class-weekday").value = String(item.weekday);
    $("#class-time").value = String(item.time).slice(0, 5);
    $("#class-title").value = item.title || "";
    $("#class-trainer").value = item.trainer || "";
    $("#class-level").value = item.level || "Все уровни";
    $("#class-direction").value = item.direction || "";
    $("#class-duration").value = item.duration || "";
    $("#class-active").checked = Boolean(item.active);

    $("#class-form-title").textContent = "Редактировать занятие";
    $("#class-submit").textContent = "Сохранить";
    $("#class-cancel").hidden = false;
    setMessage(classMessage, "");
    classForm.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderClasses = () => {
    const list = $("#classes-list");
    list.innerHTML = "";

    if (!classes.length) {
      const empty = document.createElement("p");
      empty.className = "table-empty";
      empty.textContent = "Занятий пока нет. Добавьте первое.";
      list.append(empty);
      return;
    }

    for (let day = 1; day <= 7; day++) {
      const items = classes.filter((item) => Number(item.weekday) === day);
      if (!items.length) continue;

      const group = document.createElement("div");
      group.className = "day-group";

      const title = document.createElement("h3");
      title.className = "day-title";
      title.textContent = DAYS[day];
      group.append(title);

      items.forEach((item) => {
        const row = document.createElement("div");
        row.className = "class-row";

        const time = document.createElement("div");
        time.className = "class-time";
        time.textContent = String(item.time).slice(0, 5);

        const info = document.createElement("div");
        info.className = "class-info";
        const strong = document.createElement("strong");
        strong.textContent = item.title;
        if (!item.active) {
          const badge = document.createElement("span");
          badge.className = "class-inactive";
          badge.textContent = "скрыто";
          strong.append(" ", badge);
        }
        const meta = document.createElement("span");
        meta.textContent = [item.trainer, item.level, item.duration].filter(Boolean).join(" · ");
        info.append(strong, meta);

        const direction = document.createElement("div");
        direction.className = "class-direction";
        direction.textContent = item.direction || "";

        const actions = document.createElement("div");
        actions.className = "class-actions";

        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn btn-ghost btn-sm";
        edit.textContent = "Изменить";
        edit.dataset.edit = item.id;

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn btn-ghost btn-sm";
        remove.textContent = "Удалить";
        remove.dataset.delete = item.id;

        actions.append(edit, remove);
        row.append(time, info, direction, actions);
        group.append(row);
      });

      list.append(group);
    }
  };

  const loadClasses = async () => {
    const list = $("#classes-list");
    list.innerHTML = '<p class="table-empty">Загружаем расписание…</p>';

    const { data, error } = await window.sb
      .from("class_sessions")
      .select("id, weekday, time, title, trainer, level, direction, duration, active")
      .order("weekday", { ascending: true })
      .order("time", { ascending: true });

    if (error) {
      console.error("classes:", error);
      const missing = error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message || "");
      list.innerHTML = `<p class="table-empty">${missing
        ? "Таблица class_sessions не создана. Выполните supabase/admin.sql."
        : "Не удалось загрузить расписание."}</p>`;
      return;
    }

    classes = data || [];
    renderClasses();
  };

  classForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    setMessage(classMessage, "");

    const id = $("#class-id").value;
    const weekday = Number($("#class-weekday").value);
    const time = $("#class-time").value;
    const title = $("#class-title").value.trim();
    const direction = $("#class-direction").value;

    if (!weekday || !time || !title || !direction) {
      setMessage(classMessage, "Заполните день, время, название и направление.");
      return;
    }

    const payload = {
      weekday,
      time,
      title,
      trainer: $("#class-trainer").value.trim(),
      level: $("#class-level").value,
      direction,
      duration: $("#class-duration").value.trim(),
      active: $("#class-active").checked
    };

    setBusy(classForm, true, "Сохраняем…");
    const { error } = id
      ? await window.sb.from("class_sessions").update(payload).eq("id", id)
      : await window.sb.from("class_sessions").insert(payload);
    setBusy(classForm, false);

    if (error) {
      console.error("class save:", error);
      setMessage(classMessage, "Не удалось сохранить занятие.");
      return;
    }

    resetClassForm();
    await loadClasses();
    setMessage(classMessage, "Сохранено.", "success");
  });

  $("#class-cancel")?.addEventListener("click", resetClassForm);

  $("#classes-list")?.addEventListener("click", async (event) => {
    const editBtn = event.target.closest("[data-edit]");
    if (editBtn) {
      fillClassForm(editBtn.dataset.edit);
      return;
    }

    const deleteBtn = event.target.closest("[data-delete]");
    if (!deleteBtn) return;

    const item = classes.find((row) => row.id === deleteBtn.dataset.delete);
    if (!item) return;

    const ok = window.confirm(`Удалить занятие «${item.title}» (${DAYS[item.weekday]}, ${String(item.time).slice(0, 5)})?`);
    if (!ok) return;

    deleteBtn.disabled = true;
    const { error } = await window.sb.from("class_sessions").delete().eq("id", item.id);
    deleteBtn.disabled = false;

    if (error) {
      console.error("class delete:", error);
      setMessage(classMessage, "Не удалось удалить занятие.");
      return;
    }

    await loadClasses();
    setMessage(classMessage, "Занятие удалено.", "success");
  });

  init();
})();
