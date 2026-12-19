/**
 * zherryace Art Portfolio — Client-Side Engine
 * Supports GitHub Pages static deployment (via data.js) +
 * browser-local editing and image storage (via IndexedDB).
 */
(() => {
  "use strict";

  const DB_NAME = "zherryace_portfolio_db";
  const DB_VERSION = 1;
  const STORE_NAME = "state";
  const STATE_KEY = "portfolio_override";
  const LS_FALLBACK_KEY = "zherryace_portfolio_override_v1";

  const clone = (obj) => JSON.parse(JSON.stringify(obj));

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const safeHref = (url) => {
    const raw = String(url ?? "").trim();
    if (!raw) return "#";
    if (/^(https?:|mailto:|#)/i.test(raw)) return raw;
    return "#";
  };

  const safeImgSrc = (src) => {
    const raw = String(src ?? "").trim();
    if (!raw) return "images/avatar.svg";
    if (/^(https?:|data:image\/)/i.test(raw)) return raw;
    if (/^[a-zA-Z0-9._\-\/]+$/.test(raw) && !raw.includes("..")) return raw;
    return "images/avatar.svg";
  };

  // ---------- IndexedDB Wrapper ----------
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      try {
        const raw = localStorage.getItem(LS_FALLBACK_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }
  }

  async function idbSet(key, value) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const req = tx.objectStore(STORE_NAME).put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      return true;
    } catch {
      try {
        localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    }
  }

  async function idbDelete(key) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const req = tx.objectStore(STORE_NAME).delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      // ignore
    }
    try {
      localStorage.removeItem(LS_FALLBACK_KEY);
    } catch {
      // ignore
    }
  }

  // ---------- App State ----------
  let data = clone(window.DEFAULT_PORTFOLIO_DATA);
  let hasLocalOverride = false;
  let activeCategory = "all";
  let searchQuery = "";
  let filteredWorks = [];
  let currentLightboxIdx = -1;
  let pendingUploadedDataUrl = "";

  // ---------- DOM Shortcuts ----------
  const $ = (id) => document.getElementById(id);

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function categoryLabel(id) {
    const found = (data.categories || []).find((c) => c.id === id);
    return found ? found.label : id;
  }

  // ---------- Rendering ----------
  function renderProfile() {
    const p = data.profile;
    document.title = `${p.brandName} — Art Portfolio`;

    $("navBrandName").textContent = p.brandName;
    $("footerBrand").textContent = p.brandName;
    $("footerYear").textContent = new Date().getFullYear();
    $("heroAvailability").textContent = p.availability || "Open for Commissions";
    $("heroLocation").textContent = (p.location || "Thailand").toUpperCase();
    $("heroDisplayName").textContent = p.displayName;
    $("heroRole").textContent = p.role;
    $("heroTagline").textContent = p.tagline;
    $("heroBrandCode").textContent = `@${p.brandName}`;
    $("heroAvatar").src = safeImgSrc(p.avatar);
    $("copyHandleBtn").textContent = `Copy Handle @${p.brandName}`;

    $("aboutBio").textContent = p.bio;
    $("aboutBioSecondary").textContent = p.bioSecondary || "";
    $("statYearsActive").textContent = p.yearsActive || "5+";
    $("statWorksCount").textContent = (data.works || []).length;
    const realCats = (data.categories || []).filter((c) => c.id !== "all");
    $("statCategoriesCount").textContent = realCats.length;

    // Signature styles
    const stylesWrap = $("signatureStylesList");
    stylesWrap.innerHTML = (p.signatureStyles || [])
      .map(
        (s) => `
        <div class="style-item">
          <div class="style-item-head">
            <strong>${escapeHtml(s.name)}</strong>
            <span>${escapeHtml(s.subtitle)}</span>
          </div>
          <p>${escapeHtml(s.description)}</p>
        </div>
      `
      )
      .join("");

    // Disciplines list in About
    $("aboutDisciplines").innerHTML = realCats
      .map(
        (c) => `
        <li>
          <span>${escapeHtml(c.label)}</span>
          <code>${escapeHtml(c.folder)}</code>
        </li>
      `
      )
      .join("");

    // Storage indicator
    $("storageIndicator").textContent = hasLocalOverride
      ? "Source: Local Browser Edits (IndexedDB)"
      : "Source: data.js";

    renderSocials();
  }

  function renderSocials() {
    const s = data.profile.socials || {};
    const items = [];
    if (s.tumblr) items.push({ label: "Tumblr", val: s.tumblr, href: s.tumblr });
    if (s.github) items.push({ label: "GitHub", val: s.github, href: s.github });
    if (s.email) items.push({ label: "Email", val: s.email, href: `mailto:${s.email}` });
    if (s.instagram) items.push({ label: "Instagram", val: s.instagram, href: s.instagram });
    if (s.twitter) items.push({ label: "X / Twitter", val: s.twitter, href: s.twitter });

    if (!items.length) {
      $("socialLinksList").innerHTML =
        `<p class="mono-meta">Add your links via Edit Studio &rarr; Profile.</p>`;
      return;
    }

    $("socialLinksList").innerHTML = items
      .map(
        (item) => `
        <a class="social-tile" href="${escapeHtml(safeHref(item.href))}" ${
          item.href.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""
        }>
          <strong>${escapeHtml(item.label)} &nearr;</strong>
          <span>${escapeHtml(item.val.replace(/^https?:\/\//, ""))}</span>
        </a>
      `
      )
      .join("");
  }

  function renderSkills() {
    $("skillsGrid").innerHTML = (data.skills || [])
      .map(
        (group) => `
        <article class="bento-card skill-card">
          <div class="skill-card-head">
            <h3>${escapeHtml(group.group)}</h3>
            <span class="skill-num">${escapeHtml(group.icon)}</span>
          </div>
          <div class="skill-tags">
            ${(group.items || [])
              .map((skill) => `<span class="skill-tag">${escapeHtml(skill)}</span>`)
              .join("")}
          </div>
        </article>
      `
      )
      .join("");
  }

  function renderSpotlight() {
    const works = data.works || [];
    const spot = works.find((w) => w.featured) || works[0];
    const card = $("heroSpotlight");
    if (!spot) {
      card.classList.add("hidden");
      return;
    }
    card.classList.remove("hidden");
    $("spotlightImg").src = safeImgSrc(spot.image);
    $("spotlightImg").alt = spot.title;
    $("spotlightCat").textContent = categoryLabel(spot.category).toUpperCase();
    $("spotlightTitle").textContent = spot.title;
    card.dataset.workId = spot.id;
  }

  function renderFilterTabs() {
    const counts = { all: (data.works || []).length };
    (data.works || []).forEach((w) => {
      counts[w.category] = (counts[w.category] || 0) + 1;
    });

    $("filterTabs").innerHTML = (data.categories || [])
      .map(
        (cat) => `
        <button
          type="button"
          class="filter-tab ${activeCategory === cat.id ? "active" : ""}"
          data-cat="${escapeHtml(cat.id)}"
          role="tab"
          aria-selected="${activeCategory === cat.id}"
        >
          <span>${escapeHtml(cat.label)}</span>
          <span class="tab-count">${counts[cat.id] || 0}</span>
        </button>
      `
      )
      .join("");

    $("filterTabs")
      .querySelectorAll(".filter-tab")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          activeCategory = btn.dataset.cat;
          renderFilterTabs();
          renderWorks();
        });
      });
  }

  function getFilteredWorks() {
    const q = searchQuery.trim().toLowerCase();
    return (data.works || []).filter((w) => {
      const catOk = activeCategory === "all" || w.category === activeCategory;
      if (!catOk) return false;
      if (!q) return true;
      const hay = [
        w.title,
        w.medium,
        w.year,
        w.description,
        categoryLabel(w.category),
        ...(w.tags || [])
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }

  function renderWorks() {
    filteredWorks = getFilteredWorks();
    const grid = $("worksGrid");
    const empty = $("worksEmpty");

    if (!filteredWorks.length) {
      grid.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    grid.innerHTML = filteredWorks
      .map(
        (w, idx) => `
        <article class="work-card" data-idx="${idx}" tabindex="0" role="button" aria-label="View ${escapeHtml(w.title)}">
          <div class="work-card-media">
            <img src="${escapeHtml(safeImgSrc(w.image))}" alt="${escapeHtml(w.title)}" loading="lazy" />
            ${w.featured ? '<span class="featured-dot">FEATURED</span>' : ""}
          </div>
          <div class="work-card-body">
            <div class="work-card-meta">
              <span class="work-card-cat">${escapeHtml(categoryLabel(w.category))}</span>
              <span class="mono-meta">${escapeHtml(w.year || "")}</span>
            </div>
            <h3 class="work-card-title">${escapeHtml(w.title)}</h3>
            <p class="work-card-medium">${escapeHtml(w.medium || "")}</p>
          </div>
        </article>
      `
      )
      .join("");

    grid.querySelectorAll(".work-card").forEach((card) => {
      const open = () => openLightbox(Number(card.dataset.idx));
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
  }

  function renderAll() {
    renderProfile();
    renderSkills();
    renderSpotlight();
    renderFilterTabs();
    renderWorks();
    renderStudioWorksList();
  }

  // ---------- Lightbox ----------
  function openLightbox(index) {
    if (!filteredWorks.length) return;
    currentLightboxIdx = (index + filteredWorks.length) % filteredWorks.length;
    const w = filteredWorks[currentLightboxIdx];

    $("lightboxImg").src = safeImgSrc(w.image);
    $("lightboxImg").alt = w.title;
    $("lightboxCategory").textContent = categoryLabel(w.category);
    $("lightboxYear").textContent = w.year || "";
    $("lightboxTitle").textContent = w.title;
    $("lightboxMedium").textContent = w.medium || "";
    $("lightboxDesc").textContent = w.description || "";
    $("lightboxCounter").textContent = `${currentLightboxIdx + 1} / ${filteredWorks.length}`;
    $("lightboxTags").innerHTML = (w.tags || [])
      .map((t) => `<span class="skill-tag">${escapeHtml(t)}</span>`)
      .join("");

    $("lightboxEditBtn").onclick = () => {
      closeLightbox();
      openStudio("worksTab");
      loadWorkIntoForm(w.id);
    };

    $("lightbox").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    $("lightbox").classList.add("hidden");
    document.body.style.overflow = "";
  }

  function stepLightbox(delta) {
    if ($("lightbox").classList.contains("hidden")) return;
    openLightbox(currentLightboxIdx + delta);
  }

  // ---------- Studio Editor ----------
  function openStudio(tabId = "worksTab") {
    fillProfileForm();
    renderStudioWorksList();
    switchDrawerTab(tabId);
    $("studioDrawer").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeStudio() {
    $("studioDrawer").classList.add("hidden");
    document.body.style.overflow = "";
  }

  function switchDrawerTab(tabId) {
    document.querySelectorAll(".drawer-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    document.querySelectorAll(".tab-pane").forEach((pane) => {
      pane.classList.toggle("active", pane.id === tabId);
    });
  }

  async function persistState(message) {
    hasLocalOverride = true;
    const ok = await idbSet(STATE_KEY, data);
    renderAll();
    if (ok) {
      showToast(message || "Saved locally in IndexedDB");
    } else {
      showToast("Storage full — export backup & place images in images/");
    }
  }

  function fillProfileForm() {
    const p = data.profile;
    const s = p.socials || {};
    $("profBrandName").value = p.brandName || "";
    $("profDisplayName").value = p.displayName || "";
    $("profRole").value = p.role || "";
    $("profAvailability").value = p.availability || "";
    $("profLocation").value = p.location || "";
    $("profYears").value = p.yearsActive || "";
    $("profAvatar").value = p.avatar && !p.avatar.startsWith("data:") ? p.avatar : "";
    $("profTagline").value = p.tagline || "";
    $("profBio").value = p.bio || "";
    $("profBioSecondary").value = p.bioSecondary || "";
    $("socTumblr").value = s.tumblr || "";
    $("socGithub").value = s.github || "";
    $("socEmail").value = s.email || "";
    $("socInstagram").value = s.instagram || "";
    $("socTwitter").value = s.twitter || "";
  }

  function renderStudioWorksList() {
    const works = data.works || [];
    $("studioWorkCount").textContent = works.length;
    $("studioWorksList").innerHTML = works
      .map(
        (w) => `
        <div class="studio-work-row">
          <img src="${escapeHtml(safeImgSrc(w.image))}" alt="${escapeHtml(w.title)}" />
          <div>
            <strong>${escapeHtml(w.title)}</strong>
            <small>${escapeHtml(categoryLabel(w.category))} · ${escapeHtml(w.year || "")}</small>
          </div>
          <div class="row-btns">
            <button type="button" data-edit="${escapeHtml(w.id)}">Edit</button>
            <button type="button" class="del" data-del="${escapeHtml(w.id)}">Del</button>
          </div>
        </div>
      `
      )
      .join("");

    $("studioWorksList")
      .querySelectorAll("[data-edit]")
      .forEach((btn) => btn.addEventListener("click", () => loadWorkIntoForm(btn.dataset.edit)));

    $("studioWorksList")
      .querySelectorAll("[data-del]")
      .forEach((btn) =>
        btn.addEventListener("click", async () => {
          const target = data.works.find((w) => w.id === btn.dataset.del);
          if (!target || !confirm(`Delete "${target.title}"?`)) return;
          data.works = data.works.filter((w) => w.id !== target.id);
          await persistState("Artwork removed");
        })
      );
  }

  function resetWorkForm() {
    $("workForm").reset();
    $("workIdInput").value = "";
    $("workYearInput").value = String(new Date().getFullYear());
    $("workFormHeading").textContent = "Add New Artwork";
    $("saveWorkBtn").textContent = "Save Artwork";
    $("cancelEditWorkBtn").classList.add("hidden");
    pendingUploadedDataUrl = "";
    $("workImagePreviewWrap").classList.add("hidden");
  }

  function loadWorkIntoForm(id) {
    const w = (data.works || []).find((item) => item.id === id);
    if (!w) return;
    $("workIdInput").value = w.id;
    $("workTitleInput").value = w.title || "";
    $("workCategoryInput").value = w.category || "digital-artist";
    $("workYearInput").value = w.year || "";
    $("workMediumInput").value = w.medium || "";
    $("workDescInput").value = w.description || "";
    $("workTagsInput").value = (w.tags || []).join(", ");
    $("workFeaturedInput").checked = Boolean(w.featured);

    if (w.image && w.image.startsWith("data:")) {
      pendingUploadedDataUrl = w.image;
      $("workImagePathInput").value = "";
      $("workImagePreview").src = w.image;
      $("workImagePreviewWrap").classList.remove("hidden");
    } else {
      pendingUploadedDataUrl = "";
      $("workImagePathInput").value = w.image || "";
      $("workImagePreviewWrap").classList.add("hidden");
    }

    $("workFormHeading").textContent = `Edit: ${w.title}`;
    $("saveWorkBtn").textContent = "Update Artwork";
    $("cancelEditWorkBtn").classList.remove("hidden");
    $("worksTab").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  // ---------- Exports & Backup ----------
  function buildExportObject(includeDataUrls) {
    const out = clone(data);
    if (!includeDataUrls) {
      let strippedCount = 0;
      if (out.profile.avatar && out.profile.avatar.startsWith("data:")) {
        out.profile.avatar = "images/avatar.svg";
        strippedCount++;
      }
      out.works = out.works.map((w) => {
        if (w.image && w.image.startsWith("data:")) {
          strippedCount++;
          return {
            ...w,
            image: `images/${w.category}/your-file-name.jpg`
          };
        }
        return w;
      });
      if (strippedCount > 0) {
        showToast(`Replaced ${strippedCount} local upload(s) with folder path hints`);
      }
    }
    return out;
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    $("openStudioBtn").addEventListener("click", () => openStudio("worksTab"));
    $("toggleAddFromGallery").addEventListener("click", () => {
      resetWorkForm();
      openStudio("worksTab");
    });

    document.querySelectorAll("[data-close-studio]").forEach((el) => el.addEventListener("click", closeStudio));
    document.querySelectorAll("[data-close-lightbox]").forEach((el) => el.addEventListener("click", closeLightbox));

    $("lightboxPrev").addEventListener("click", () => stepLightbox(-1));
    $("lightboxNext").addEventListener("click", () => stepLightbox(1));

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeLightbox();
        closeStudio();
      } else if (e.key === "ArrowLeft") {
        stepLightbox(-1);
      } else if (e.key === "ArrowRight") {
        stepLightbox(1);
      }
    });

    $("heroSpotlight").addEventListener("click", () => {
      const id = $("heroSpotlight").dataset.workId;
      activeCategory = "all";
      searchQuery = "";
      $("workSearch").value = "";
      renderFilterTabs();
      renderWorks();
      const idx = filteredWorks.findIndex((w) => w.id === id);
      if (idx >= 0) openLightbox(idx);
    });

    $("heroSpotlight").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        $("heroSpotlight").click();
      }
    });

    $("workSearch").addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderWorks();
    });

    $("clearFiltersBtn").addEventListener("click", () => {
      activeCategory = "all";
      searchQuery = "";
      $("workSearch").value = "";
      renderFilterTabs();
      renderWorks();
    });

    $("copyHandleBtn").addEventListener("click", async () => {
      const handle = `@${data.profile.brandName}`;
      try {
        await navigator.clipboard.writeText(handle);
        showToast(`Copied ${handle}`);
      } catch {
        showToast(`Handle: ${handle}`);
      }
    });

    // Studio tabs
    document.querySelectorAll(".drawer-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchDrawerTab(btn.dataset.tab));
    });

    // Image file upload for artwork
    $("workImageFileInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingUploadedDataUrl = await readFileAsDataUrl(file);
        $("workImagePreview").src = pendingUploadedDataUrl;
        $("workImagePreviewWrap").classList.remove("hidden");
        if (!$("workImagePathInput").value.trim()) {
          showToast("Image loaded for local IndexedDB preview");
        }
      } catch {
        showToast("Could not read image file");
      }
    });

    $("clearUploadedImgBtn").addEventListener("click", () => {
      pendingUploadedDataUrl = "";
      $("workImageFileInput").value = "";
      $("workImagePreviewWrap").classList.add("hidden");
    });

    $("cancelEditWorkBtn").addEventListener("click", resetWorkForm);

    // Save artwork form
    $("workForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const existingId = $("workIdInput").value.trim();
      const category = $("workCategoryInput").value;
      const typedPath = $("workImagePathInput").value.trim();
      const imageVal =
        pendingUploadedDataUrl ||
        typedPath ||
        `images/${category}/sample-01.svg`;

      const entry = {
        id: existingId || `work-${Date.now()}`,
        title: $("workTitleInput").value.trim(),
        category,
        year: $("workYearInput").value.trim() || String(new Date().getFullYear()),
        medium: $("workMediumInput").value.trim(),
        image: imageVal,
        description: $("workDescInput").value.trim(),
        tags: $("workTagsInput")
          .value.split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        featured: $("workFeaturedInput").checked
      };

      if (existingId) {
        const idx = data.works.findIndex((w) => w.id === existingId);
        if (idx >= 0) data.works[idx] = entry;
      } else {
        data.works.unshift(entry);
      }

      resetWorkForm();
      await persistState(existingId ? "Artwork updated locally" : "Artwork added locally");
    });

    // Profile avatar file upload
    $("profAvatarFile").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        data.profile.avatar = await readFileAsDataUrl(file);
        await persistState("Avatar updated locally");
      } catch {
        showToast("Could not read avatar file");
      }
    });

    // Profile form save
    $("profileForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const avatarPath = $("profAvatar").value.trim();
      data.profile = {
        ...data.profile,
        brandName: $("profBrandName").value.trim() || "zherryace",
        displayName: $("profDisplayName").value.trim() || "zherryace",
        role: $("profRole").value.trim(),
        availability: $("profAvailability").value.trim(),
        location: $("profLocation").value.trim(),
        yearsActive: $("profYears").value.trim(),
        avatar: avatarPath || data.profile.avatar || "images/avatar.svg",
        tagline: $("profTagline").value.trim(),
        bio: $("profBio").value.trim(),
        bioSecondary: $("profBioSecondary").value.trim(),
        socials: {
          tumblr: $("socTumblr").value.trim(),
          github: $("socGithub").value.trim(),
          email: $("socEmail").value.trim(),
          instagram: $("socInstagram").value.trim(),
          twitter: $("socTwitter").value.trim()
        }
      };
      await persistState("Profile saved locally");
    });

    // Exports & Backup
    $("exportDataJsBtn").addEventListener("click", () => {
      const include = $("embedImagesExport").checked;
      const obj = buildExportObject(include);
      const jsText =
        "/**\n" +
        " * zherryace Art Portfolio — Default Data Configuration\n" +
        " * Exported from Edit Studio on " +
        new Date().toISOString().slice(0, 10) +
        "\n */\n" +
        "window.DEFAULT_PORTFOLIO_DATA = " +
        JSON.stringify(obj, null, 2) +
        ";\n";
      downloadFile("data.js", jsText, "application/javascript;charset=utf-8");
      showToast("Downloaded data.js — commit it to your GitHub repo");
    });

    $("exportJsonBtn").addEventListener("click", () => {
      const include = $("embedImagesExport").checked;
      const obj = buildExportObject(include);
      downloadFile(
        `zherryace-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(obj, null, 2),
        "application/json;charset=utf-8"
      );
      showToast("Backup JSON downloaded");
    });

    $("importJsonInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed.profile || !Array.isArray(parsed.works)) {
          throw new Error("Invalid backup format");
        }
        data = parsed;
        await persistState("Backup imported!");
        fillProfileForm();
      } catch {
        showToast("Invalid backup JSON file");
      } finally {
        e.target.value = "";
      }
    });

    $("resetDefaultBtn").addEventListener("click", async () => {
      if (!confirm("Clear all local browser edits and reload data.js defaults?")) return;
      await idbDelete(STATE_KEY);
      data = clone(window.DEFAULT_PORTFOLIO_DATA);
      hasLocalOverride = false;
      resetWorkForm();
      fillProfileForm();
      renderAll();
      showToast("Reset to data.js default");
    });
  }

  // ---------- Init ----------
  async function init() {
    const saved = await idbGet(STATE_KEY);
    if (saved && saved.profile && Array.isArray(saved.works)) {
      data = saved;
      hasLocalOverride = true;
    }
    bindEvents();
    renderAll();
  }

  init();
})();
