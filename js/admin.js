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
  let classOccupancy = {};
  let occupancyLoaded = false;
  let trainers = [];
  let session = null;
  let currentTrainer = null;
  let isTrainerMode = false;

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
    currentTrainer = null;
    isTrainerMode = false;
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

  const selectPanel = (name) => {
    $$(".panel-tab").forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.panel === name));
    });
    const bookingsPanel = $("#panel-bookings");
    const schedulePanel = $("#panel-schedule");
    const trainersPanel = $("#panel-trainers");
    if (bookingsPanel) bookingsPanel.hidden = name !== "bookings" || isTrainerMode;
    if (schedulePanel) schedulePanel.hidden = name !== "schedule";
    if (trainersPanel) trainersPanel.hidden = name !== "trainers" || isTrainerMode;
  };

  const showAdmin = (currentSession, trainerRow = null) => {
    session = currentSession;
    currentTrainer = trainerRow;
    isTrainerMode = Boolean(trainerRow);

    const emailEl = $("#admin-email");
    if (emailEl) emailEl.textContent = currentSession.user.email || "";

    const badge = $("#role-badge");
    if (badge) badge.textContent = isTrainerMode ? "Тренер" : "Админка";

    const title = $("#admin-title");
    if (title) title.textContent = isTrainerMode ? "Мои занятия" : "Заявки и расписание";

    const stats = $("#stats");
    if (stats) stats.hidden = isTrainerMode;

    const bookingsTab = $('.panel-tab[data-panel="bookings"]');
    if (bookingsTab) bookingsTab.hidden = isTrainerMode;

    const trainersTab = $("#tab-trainers");
    if (trainersTab) trainersTab.hidden = isTrainerMode;

    showOnly(admin);

    loadTrainers().then(() => {
      renderTrainerOptions(isTrainerMode && currentTrainer ? currentTrainer.id : null);
      loadClasses();
    });
    if (!isTrainerMode) loadBookings();
    selectPanel(isTrainerMode ? "schedule" : "bookings");
  };

  const isMissingTable = (error) =>
    error && (error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message || ""));

  const checkAccess = async (currentSession) => {
    const { data, error } = await window.sb
      .from("admins")
      .select("user_id")
      .eq("user_id", currentSession.user.id)
      .maybeSingle();

    if (error) {
      console.error("admins:", error);
      showDenied(currentSession, isMissingTable(error)
        ? "Таблица администраторов не создана. Выполните supabase/setup-admin.sql в Supabase."
        : "Не удалось проверить права доступа. Обновите страницу.");
      return;
    }

    if (data) {
      showAdmin(currentSession, null);
      return;
    }

    const trainerRes = await window.sb
      .from("trainers")
      .select("id, user_id, name")
      .eq("user_id", currentSession.user.id)
      .maybeSingle();

    if (!trainerRes.error && trainerRes.data) {
      showAdmin(currentSession, trainerRes.data);
      return;
    }

    if (trainerRes.error && !isMissingTable(trainerRes.error)) {
      console.error("trainer check:", trainerRes.error);
    }

    showDenied(currentSession, "Этот аккаунт не добавлен ни администратором, ни тренером студии.");
  };

  const checkAdmin = checkAccess;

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
    tab.addEventListener("click", () => selectPanel(tab.dataset.panel));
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

      const actionsCell = document.createElement("td");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-ghost btn-sm booking-delete-btn";
      remove.dataset.deleteBooking = booking.id;
      remove.textContent = "Удалить";
      remove.setAttribute("aria-label", `Удалить заявку: ${booking.name || "без имени"}`);
      actionsCell.append(remove);

      tr.append(dateCell, nameCell, phoneCell, directionCell, commentCell, statusCell, actionsCell);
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
    loadClassOccupancy().then(renderClasses);
  });

  $("#bookings-body")?.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-delete-booking]");
    if (!button || button.disabled) return;

    const id = button.dataset.deleteBooking;
    const current = bookings.find((booking) => booking.id === id);
    const label = current ? `${current.name || "заявка"} · ${current.phone || "без телефона"}` : "заявку";
    if (!window.confirm(`Удалить заявку «${label}»? Восстановить её будет нельзя.`)) return;

    button.disabled = true;
    button.textContent = "Удаляем…";

    const { data, error } = await window.sb
      .from("bookings")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      if (error) console.error("booking delete:", error);
      button.disabled = false;
      button.textContent = "Удалить";
      setMessage($("#bookings-message"), (error && error.code === "42501")
        ? "Удаление недоступно: выполните supabase/guest-bookings.sql в Supabase."
        : "Не удалось удалить заявку. Обновите страницу.");
      return;
    }

    bookings = bookings.filter((booking) => booking.id !== id);
    renderStats();
    renderBookings();
    setMessage($("#bookings-message"), "Заявка удалена.", "success");
    loadClassOccupancy().then(renderClasses);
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

  /* ---------- Trainers ---------- */

  const trainerForm = $("#trainer-form");
  const trainerMessage = $("#trainer-message");

  const initialsOf = (name) =>
    String(name || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0])
      .join("")
      .toUpperCase() || "—";

  const trainerDisplayName = (item) => {
    const linked = trainers.find((trainer) => trainer.id === item.trainer_id);
    return (linked && linked.name) || item.trainer || "";
  };

  const renderTrainerOptions = (selectedId = "", legacyName = "") => {
    const select = $("#class-trainer");
    if (!select) return;

    const currentValue = selectedId || select.value || "";

    select.innerHTML = "";

    if (isTrainerMode && currentTrainer) {
      const option = document.createElement("option");
      option.value = currentTrainer.id;
      option.textContent = currentTrainer.name;
      select.append(option);
      select.value = currentTrainer.id;
      select.disabled = true;
      return;
    }

    select.disabled = false;

    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = "— без тренера —";
    select.append(emptyOption);

    trainers.forEach((trainer) => {
      const option = document.createElement("option");
      option.value = trainer.id;
      option.textContent = trainer.name + (trainer.active ? "" : " (скрыт на сайте)");
      option.dataset.name = trainer.name;
      select.append(option);
    });

    if (!trainers.length) {
      const names = [...new Set(classes.map((item) => item.trainer).filter(Boolean))];
      names.forEach((name) => {
        const option = document.createElement("option");
        option.value = "";
        option.dataset.name = name;
        option.textContent = name;
        select.append(option);
      });
    }

    if (currentValue && [...select.options].some((option) => option.value === currentValue)) {
      select.value = currentValue;
    } else if (legacyName) {
      const legacy = [...select.options].find((option) => option.dataset.name === legacyName);
      if (legacy) select.value = legacy.value;
    }
  };

  const resetTrainerForm = () => {
    if (!trainerForm) return;
    trainerForm.reset();
    $("#trainer-id").value = "";
    $("#trainer-sort").value = "10";
    $("#trainer-active").checked = true;
    $("#trainer-form-title").textContent = "Добавить тренера";
    $("#trainer-submit").textContent = "Добавить";
    $("#trainer-cancel").hidden = true;
    setMessage(trainerMessage, "");
  };

  const fillTrainerForm = (id) => {
    const trainer = trainers.find((row) => row.id === id);
    if (!trainer) return;

    $("#trainer-id").value = trainer.id;
    $("#trainer-name").value = trainer.name || "";
    $("#trainer-role").value = trainer.role || "";
    $("#trainer-bio").value = trainer.bio || "";
    $("#trainer-tags").value = Array.isArray(trainer.tags) ? trainer.tags.join(", ") : (trainer.tags || "");
    $("#trainer-photo").value = trainer.photo_url || "";
    $("#trainer-sort").value = String(trainer.sort_order ?? 10);
    $("#trainer-user").value = trainer.user_id || "";
    $("#trainer-active").checked = Boolean(trainer.active);

    $("#trainer-form-title").textContent = "Редактировать тренера";
    $("#trainer-submit").textContent = "Сохранить";
    $("#trainer-cancel").hidden = false;
    setMessage(trainerMessage, "");
    trainerForm.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderTrainers = () => {
    const list = $("#trainers-list");
    if (!list) return;
    list.innerHTML = "";

    if (!trainers.length) {
      const empty = document.createElement("p");
      empty.className = "table-empty";
      empty.textContent = "Тренеров пока нет. Добавьте первого.";
      list.append(empty);
      return;
    }

    trainers.forEach((trainer) => {
      const row = document.createElement("div");
      row.className = "trainer-row";

      const avatar = document.createElement("div");
      avatar.className = "trainer-avatar";
      if (trainer.photo_url) {
        const img = document.createElement("img");
        img.src = trainer.photo_url;
        img.alt = "";
        avatar.append(img);
      } else {
        avatar.textContent = initialsOf(trainer.name);
      }

      const info = document.createElement("div");
      info.className = "trainer-info";

      const strong = document.createElement("strong");
      strong.textContent = trainer.name || "";
      if (!trainer.active) {
        const badge = document.createElement("span");
        badge.className = "class-inactive";
        badge.textContent = "скрыт на сайте";
        strong.append(" ", badge);
      }
      if (trainer.user_id) {
        const access = document.createElement("span");
        access.className = "trainer-access";
        access.textContent = "есть вход";
        strong.append(" ", access);
      }

      const role = document.createElement("div");
      role.className = "trainer-role-text";
      role.textContent = trainer.role || "";

      const count = classes.filter((item) => item.trainer_id === trainer.id || item.trainer === trainer.name).length;
      const meta = document.createElement("p");
      meta.className = "trainer-meta";
      meta.textContent = `Занятий в расписании: ${count}`;

      info.append(strong, role, meta);

      const actions = document.createElement("div");
      actions.className = "class-actions";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "btn btn-ghost btn-sm";
      edit.textContent = "Изменить";
      edit.dataset.trainerEdit = trainer.id;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-ghost btn-sm";
      remove.textContent = "Удалить";
      remove.dataset.trainerDelete = trainer.id;

      actions.append(edit, remove);
      row.append(avatar, info, actions);
      list.append(row);
    });
  };

  const loadTrainers = async () => {
    const list = $("#trainers-list");
    if (!window.sb) return;

    if (list && !isTrainerMode) list.innerHTML = '<p class="table-empty">Загружаем тренеров…</p>';

    const { data, error } = await window.sb
      .from("trainers")
      .select("id, user_id, name, role, bio, tags, photo_url, sort_order, active")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      console.error("trainers:", error);
      trainers = [];
      if (list && !isTrainerMode) {
        list.innerHTML = `<p class="table-empty">${isMissingTable(error)
          ? "Таблица trainers не создана. Выполните supabase/trainers.sql (или обновлённый supabase/setup-admin.sql)."
          : "Не удалось загрузить тренеров."}</p>`;
      }
      renderTrainerOptions(isTrainerMode && currentTrainer ? currentTrainer.id : "");
      return;
    }

    trainers = data || [];
    renderTrainers();
    renderTrainerOptions($("#class-trainer")?.value || "");
  };

  trainerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    setMessage(trainerMessage, "");

    const id = $("#trainer-id").value;
    const name = $("#trainer-name").value.trim();
    const accountValue = $("#trainer-user").value.trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountValue);
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountValue);
    const photoUrl = $("#trainer-photo").value.trim();
    const tags = $("#trainer-tags").value.split(",").map((tag) => tag.trim()).filter(Boolean);
    const sortOrder = Number.parseInt($("#trainer-sort").value, 10);

    if (!name) {
      setMessage(trainerMessage, "Укажите имя тренера.");
      return;
    }
    if (accountValue && !isUuid && !isEmail) {
      setMessage(trainerMessage, "Укажите email аккаунта тренера или его UUID. Оставьте поле пустым, если входа у тренера пока нет.");
      return;
    }
    if (photoUrl && !/^https?:\/\//i.test(photoUrl)) {
      setMessage(trainerMessage, "Ссылка на фото должна начинаться с http:// или https://.");
      return;
    }

    const duplicate = trainers.find((trainer) => trainer.id !== id && trainer.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) {
      setMessage(trainerMessage, "Тренер с таким именем уже есть.");
      return;
    }

    const previous = id ? trainers.find((trainer) => trainer.id === id) : null;

    const payload = {
      name,
      role: $("#trainer-role").value.trim(),
      bio: $("#trainer-bio").value.trim(),
      tags,
      photo_url: photoUrl || null,
      sort_order: Number.isNaN(sortOrder) ? 0 : sortOrder,
      // Email отдельно привяжем через RPC после сохранения; до этого
      // сохраняем прежний user_id, чтобы не отвязать тренера случайно.
      user_id: isUuid ? accountValue : (isEmail ? (previous?.user_id || null) : null),
      active: $("#trainer-active").checked
    };

    setBusy(trainerForm, true, "Сохраняем…");
    const saveResult = id
      ? await window.sb.from("trainers").update(payload).eq("id", id).select("id").maybeSingle()
      : await window.sb.from("trainers").insert(payload).select("id").single();
    const error = saveResult.error;
    const savedId = (saveResult.data && saveResult.data.id) || id;
    setBusy(trainerForm, false);

    if (error) {
      console.error("trainer save:", error);
      setMessage(trainerMessage, /duplicate|unique/i.test(error.message || "")
        ? "Тренер с таким именем уже есть."
        : "Не удалось сохранить тренера.");
      return;
    }

    let linkWarning = "";
    if (isEmail && savedId) {
      const link = await window.sb.rpc("set_trainer_user_by_email", {
        p_trainer_id: savedId,
        p_email: accountValue
      });

      if (link.error) {
        console.warn("trainer link by email:", link.error);
        const text = link.error.message || "";
        const functionMissing = link.error.code === "PGRST202" || /could not find the function|function .* does not exist/i.test(text);
        const userMissing = link.error.code === "P0002" || /не найден|no rows|email/i.test(text);
        linkWarning = functionMissing
          ? "Тренер сохранён, но привязка по email пока недоступна: выполните supabase/roles-and-cancel.sql. До этого можно вставить UUID вручную."
          : userMissing
            ? "Тренер сохранён, но аккаунт с таким email не найден. Тренер должен сначала зарегистрироваться в личном кабинете."
            : "Тренер сохранён, но не удалось привязать аккаунт по email.";
      }
    }

    if (previous && previous.name !== name) {
      const sync = await window.sb
        .from("class_sessions")
        .update({ trainer: name })
        .eq("trainer_id", savedId || id);
      if (sync.error) console.warn("Не удалось обновить имя тренера в занятиях:", sync.error);
    }

    resetTrainerForm();
    await loadTrainers();
    await loadClasses();
    setMessage(trainerMessage, linkWarning || "Сохранено. На сайте карточка обновится после перезагрузки страницы.", linkWarning ? "error" : "success");
  });

  $("#trainer-cancel")?.addEventListener("click", resetTrainerForm);

  $("#trainers-list")?.addEventListener("click", async (event) => {
    const editBtn = event.target.closest("[data-trainer-edit]");
    if (editBtn) {
      fillTrainerForm(editBtn.dataset.trainerEdit);
      return;
    }

    const deleteBtn = event.target.closest("[data-trainer-delete]");
    if (!deleteBtn) return;

    const trainer = trainers.find((row) => row.id === deleteBtn.dataset.trainerDelete);
    if (!trainer) return;

    const ok = window.confirm(`Удалить тренера «${trainer.name}»? Его занятия останутся в расписании, но без привязки к тренеру.`);
    if (!ok) return;

    deleteBtn.disabled = true;
    const { error } = await window.sb.from("trainers").delete().eq("id", trainer.id);
    deleteBtn.disabled = false;

    if (error) {
      console.error("trainer delete:", error);
      setMessage(trainerMessage, "Не удалось удалить тренера.");
      return;
    }

    await loadTrainers();
    await loadClasses();
    setMessage(trainerMessage, "Тренер удалён.", "success");
  });

  /* ---------- Schedule ---------- */

  const classForm = $("#class-form");
  const classMessage = $("#class-message");

  // Ближайшее будущее проведение занятия из недельного шаблона.
  const nextOccurrenceDate = (item) => {
    const base = new Date(`${todayISO()}T12:00:00`);
    const isoWeekday = (d) => (d.getDay() === 0 ? 7 : d.getDay());
    const diff = (Number(item.weekday) - isoWeekday(base) + 7) % 7;
    const occ = new Date(base);
    occ.setDate(occ.getDate() + diff);
    if (diff === 0) {
      const [h, m] = String(item.time || "").split(":").map(Number);
      const startsAt = new Date(occ);
      startsAt.setHours(h || 0, m || 0, 0, 0);
      if (startsAt <= new Date()) occ.setDate(occ.getDate() + 7);
    }
    const pad = (n) => String(n).padStart(2, "0");
    return `${occ.getFullYear()}-${pad(occ.getMonth() + 1)}-${pad(occ.getDate())}`;
  };

  const loadClassOccupancy = async () => {
    classOccupancy = {};
    occupancyLoaded = false;
    if (!window.sb) return;
    try {
      const { data, error } = await window.sb.rpc("class_availability");
      if (error || !data) return;
      data.forEach((row) => {
        classOccupancy[`${row.class_session_id}|${row.date}`] = Number(row.taken) || 0;
      });
      occupancyLoaded = true;
    } catch (error) {
      console.warn("class_availability:", error);
    }
  };

  const resetClassForm = () => {
    classForm.reset();
    $("#class-id").value = "";
    $("#class-capacity").value = "8";
    $("#class-active").checked = true;
    renderTrainerOptions(isTrainerMode && currentTrainer ? currentTrainer.id : "");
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
    renderTrainerOptions(item.trainer_id || "", item.trainer || "");
    if (item.trainer_id) $("#class-trainer").value = item.trainer_id;
    $("#class-level").value = item.level || "Все уровни";
    $("#class-direction").value = item.direction || "";
    $("#class-duration").value = item.duration || "";
    $("#class-capacity").value = String(Number(item.capacity) || 8);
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

    const visibleClasses = isTrainerMode && currentTrainer
      ? classes.filter((item) => item.trainer_id === currentTrainer.id || (!item.trainer_id && item.trainer === currentTrainer.name))
      : classes;

    if (!visibleClasses.length) {
      const empty = document.createElement("p");
      empty.className = "table-empty";
      empty.textContent = isTrainerMode ? "Ваших занятий пока нет. Добавьте первое." : "Занятий пока нет. Добавьте первое.";
      list.append(empty);
      return;
    }

    for (let day = 1; day <= 7; day++) {
      const items = visibleClasses.filter((item) => Number(item.weekday) === day);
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
        meta.textContent = [trainerDisplayName(item), item.level, item.duration].filter(Boolean).join(" · ");
        info.append(strong, meta);

        const capacity = Number(item.capacity) || 8;
        const takenRaw = classOccupancy[`${item.id}|${nextOccurrenceDate(item)}`];
        const taken = typeof takenRaw === "number" ? takenRaw : (occupancyLoaded ? 0 : undefined);
        const seats = document.createElement("span");
        seats.className = "class-seats";
        if (typeof taken === "number") {
          seats.textContent = `занято ${taken} из ${capacity}`;
          if (taken >= capacity) {
            const full = document.createElement("span");
            full.className = "class-seats-full";
            full.textContent = " · мест нет";
            seats.append(full);
          }
        } else {
          seats.textContent = `мест: ${capacity}`;
        }
        info.append(seats);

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

    const attempts = [
      "id, weekday, time, title, trainer, trainer_id, level, direction, duration, capacity, active",
      "id, weekday, time, title, trainer, trainer_id, level, direction, duration, active",
      "id, weekday, time, title, trainer, level, direction, duration, active"
    ];
    let result = null;
    for (const columns of attempts) {
      result = await window.sb
        .from("class_sessions")
        .select(columns)
        .order("weekday", { ascending: true })
        .order("time", { ascending: true });
      if (!result.error) break;
      if (!/trainer_id|capacity/.test(result.error.message || "")) break;
    }

    const { data, error } = result;

    if (error) {
      console.error("classes:", error);
      const missing = isMissingTable(error);
      list.innerHTML = `<p class="table-empty">${missing
        ? "Таблица class_sessions не создана. Выполните supabase/setup-admin.sql."
        : "Не удалось загрузить расписание."}</p>`;
      return;
    }

    classes = data || [];
    await loadClassOccupancy();
    renderClasses();
    renderTrainerOptions($("#class-trainer")?.value || "");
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

    const capacity = Number.parseInt($("#class-capacity")?.value, 10);
    if (Number.isNaN(capacity) || capacity < 1 || capacity > 50) {
      setMessage(classMessage, "Количество мест — число от 1 до 50.");
      return;
    }

    const trainerSelect = $("#class-trainer");
    const selectedOption = trainerSelect.selectedOptions && trainerSelect.selectedOptions[0];
    const trainerId = isTrainerMode && currentTrainer
      ? currentTrainer.id
      : (trainerSelect.value || null);
    const trainerName = isTrainerMode && currentTrainer
      ? currentTrainer.name
      : ((selectedOption && (selectedOption.dataset.name || selectedOption.textContent.trim())) || "");

    const payload = {
      weekday,
      time,
      title,
      trainer: trainerId
        ? (trainers.find((trainer) => trainer.id === trainerId)?.name || trainerName)
        : trainerName,
      trainer_id: trainerId,
      level: $("#class-level").value,
      direction,
      duration: $("#class-duration").value.trim(),
      capacity,
      active: $("#class-active").checked
    };

    setBusy(classForm, true, "Сохраняем…");
    let saveResult = id
      ? await window.sb.from("class_sessions").update(payload).eq("id", id)
      : await window.sb.from("class_sessions").insert(payload);

    if (saveResult.error && /trainer_id/.test(saveResult.error.message || "")) {
      const legacyPayload = { ...payload };
      delete legacyPayload.trainer_id;
      saveResult = id
        ? await window.sb.from("class_sessions").update(legacyPayload).eq("id", id)
        : await window.sb.from("class_sessions").insert(legacyPayload);
    }

    let capacityWarning = false;
    if (saveResult.error && /capacity/.test(saveResult.error.message || "")) {
      const legacyPayload = { ...payload };
      delete legacyPayload.capacity;
      if (legacyPayload.trainer_id && /trainer_id/.test(saveResult.error.message || "")) {
        delete legacyPayload.trainer_id;
      }
      saveResult = id
        ? await window.sb.from("class_sessions").update(legacyPayload).eq("id", id)
        : await window.sb.from("class_sessions").insert(legacyPayload);
      capacityWarning = !saveResult.error;
    }

    const error = saveResult.error;
    setBusy(classForm, false);

    if (error) {
      console.error("class save:", error);
      setMessage(classMessage, "Не удалось сохранить занятие.");
      return;
    }

    resetClassForm();
    await loadClasses();
    setMessage(
      classMessage,
      capacityWarning
        ? "Сохранено без количества мест: выполните supabase/capacity-and-past.sql в Supabase."
        : "Сохранено.",
      capacityWarning ? "error" : "success"
    );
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
