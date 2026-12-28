// Public gallery. Only committed data is shown.
(() => {
  "use strict";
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

  // ---------- App State ----------
  let data;
  let activeCategory = "all";
  let searchQuery = "";
  let filteredWorks = [];
  let currentLightboxIdx = -1;
  let currentPage = 0;
  const collections = new Map([
    ['manga', {unit: 'Page', action: 'Read manga'}],
    ['ux-ui', {unit: 'Screen', action: 'View Project'}],
    ['line-sticker', {unit: 'Sticker', action: 'View Set'}]
  ]);
  function workPages(work) {
    if (!collections.has(work.category)) return [];
    return Array.isArray(work.pages) && work.pages.length ? work.pages : [work.image];
  }
  function workCaption(work) {
    const group = collections.get(work.category);
    const parts = [work.medium];
    if (group) {
      const n = workPages(work).length;
      parts.push(n + ' ' + group.unit.toLowerCase() + (n === 1 ? '' : 's'), group.action);
    }
    return escapeHtml(parts.filter(Boolean).join(' · '));
  }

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
    $("heroAvailability").textContent = p.availability || "Commissions Closed";
    $("heroLocation").textContent = (p.location || "Thailand").toUpperCase();
    $("heroDisplayName").textContent = p.displayName;
    $("heroRole").textContent = p.role;
    $("heroTagline").textContent = p.tagline;
    $("heroBrandCode").textContent = `@${p.brandName}`;
    $("heroAvatar").src = safeImgSrc(p.avatar);
    $("copyHandleBtn").textContent = `Copy Handle @${p.brandName}`;

    $("aboutBio").textContent = p.bio;
    $("aboutBioSecondary").textContent = p.bioSecondary || "";
    $("statYearsActive").textContent = p.yearsActive || "22";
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
        `<p class="mono-meta"></p>`;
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
    const spot = works.find((w) => w.id === "d3fe7a94-b886-4369-8f6d-c147056593c8") || works.find((w) => w.featured) || works[0];
    const card = $("heroSpotlight");
    if (!spot) {
      card.classList.add("hidden");
      $("spotlightTitle").textContent = data.profile.displayName;
      $("spotlightCat").textContent = "";
      return;
    }
    card.classList.remove("hidden");
    $("spotlightImg").src = safeImgSrc(spot.image);
    $("spotlightImg").alt = spot.title;
    $("spotlightCat").textContent = categoryLabel(spot.category).toUpperCase();
    $("spotlightTitle").textContent = spot.title;
    card.dataset.workId = spot.id;
    card.setAttribute("aria-label", "View " + spot.title);
  }

  function renderFilterTabs() {
    const description = $("categoryDescription");
    const selected = (data.categories || []).find(c => c.id === activeCategory);
    if (description) {
      description.textContent = selected?.description || "";
      description.hidden = !description.textContent;
    }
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
    const noWorks = !data.works.length;
    empty.querySelector("p").textContent = noWorks ? "New artwork coming soon." : "No artworks match this filter yet.";
    $("clearFiltersBtn").classList.toggle("hidden", noWorks);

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
            <img src="${escapeHtml(safeImgSrc(w.image))}" alt="${escapeHtml(w.title)}" loading="${idx === 0 ? "eager" : "lazy"}" />
            ${w.featured ? '<span class="featured-dot">FEATURED</span>' : ""}
          </div>
          <div class="work-card-body">
            <div class="work-card-meta">
              <span class="work-card-cat">${escapeHtml(categoryLabel(w.category))}</span>
              <span class="mono-meta">${escapeHtml(w.year || "")}</span>
            </div>
            <h3 class="work-card-title">${escapeHtml(w.title)}</h3>
            <p class="work-card-medium">${workCaption(w)}</p>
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
  }

  // ---------- Lightbox ----------
  function openLightbox(index, page=0) {
    if (!filteredWorks.length) return;
    currentLightboxIdx = (index + filteredWorks.length) % filteredWorks.length;
    const w = filteredWorks[currentLightboxIdx];

    const pages=workPages(w);
    const unit = collections.get(w.category)?.unit || 'Artwork';
    currentPage=pages.length?Math.max(0,Math.min(page,pages.length-1)):0;
    $("lightboxImg").src = safeImgSrc(pages.length?pages[currentPage]:w.image);
    $("lightboxImg").alt = w.title+(pages.length?' — '+unit+' '+(currentPage+1):'');
    $("lightboxPrev").disabled=!!pages.length&&currentPage===0;
    $("lightboxNext").disabled=!!pages.length&&currentPage===pages.length-1;
    $("lightboxPrev").setAttribute("aria-label","Previous "+unit.toLowerCase());
    $("lightboxNext").setAttribute("aria-label","Next "+unit.toLowerCase());
    $("lightboxCategory").textContent = categoryLabel(w.category);
    $("lightboxYear").textContent = w.year || "";
    $("lightboxTitle").textContent = w.title;
    $("lightboxMedium").textContent = w.medium || "";
    $("lightboxDesc").textContent = w.description || "";
    $("lightboxCounter").textContent = pages.length?`${unit} ${currentPage+1} / ${pages.length}`:`${currentLightboxIdx + 1} / ${filteredWorks.length}`;
    $("lightboxTags").innerHTML = (w.tags || [])
      .map((t) => `<span class="skill-tag">${escapeHtml(t)}</span>`)
      .join("");

    $("lightbox").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    $("lightbox").classList.add("hidden");
    document.body.style.overflow = "";
  }

  function stepLightbox(delta) {
    if ($("lightbox").classList.contains("hidden")) return;
    const w=filteredWorks[currentLightboxIdx];
    if(!w)return;
    const pages=workPages(w);
    if(pages.length){
      const next=currentPage+delta;
      if(next>=0&&next<pages.length)openLightbox(currentLightboxIdx,next);
    }else openLightbox(currentLightboxIdx + delta);
  }

  function bindEvents() {
    document.querySelectorAll("[data-close-lightbox]").forEach((el) => el.addEventListener("click", closeLightbox));

    $("lightboxPrev").addEventListener("click", () => stepLightbox(-1));
    $("lightboxNext").addEventListener("click", () => stepLightbox(1));

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeLightbox();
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

  }

  // Fetch a fresh portfolio when the visitor opens or returns to the gallery.
  let loading = false;
  async function refreshGallery() {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch('data.js?v=' + Date.now(), {cache: 'no-store'});
      if (!response.ok) throw Error('Portfolio unavailable');
      const source = await response.text();
      const marker = 'window.DEFAULT_PORTFOLIO_DATA = ';
      if (!source.includes(marker)) throw Error('Missing portfolio');
      const next = JSON.parse(source.slice(source.indexOf(marker) + marker.length).trim().replace(/;$/, ''));
      if (!Array.isArray(next.works) || !next.profile) throw Error('Invalid portfolio');
      if (JSON.stringify(next) === JSON.stringify(data)) return;
      if (!data) bindEvents();
      else closeLightbox();
      data = next;
      renderAll();
    } catch {
      if (!data) {
        const fallback = document.createElement('script');
        fallback.src = 'data.js';
        fallback.onload = () => {
          if (data || !window.DEFAULT_PORTFOLIO_DATA) return;
          data = clone(window.DEFAULT_PORTFOLIO_DATA);
          bindEvents();
          renderAll();
        };
        fallback.onerror = () => showToast('โหลดผลงานไม่ได้ กรุณารีเฟรชหน้าเว็บ');
        document.head.appendChild(fallback);
      }
    } finally {
      loading = false;
    }
  }

  document.addEventListener('error', event => {
    const image = event.target;
    if (image.tagName !== 'IMG') return;
    const path = image.getAttribute('src') || '';
    if (/^images\/works\/[a-z0-9-]+\.(jpg|png|webp)$/i.test(path)) {
      image.src = 'https://raw.githubusercontent.com/Adjima-Kirsche/zherryace-ace/main/' + path;
    }
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshGallery();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) refreshGallery();
  });
  refreshGallery();
})();

