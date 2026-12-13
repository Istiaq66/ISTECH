(() => {
  const root = document.documentElement;
  const themeBtn = document.getElementById("theme-toggle");
  const menuBtn = document.getElementById("menu-toggle");
  const nav = document.getElementById("primary-nav");
  const form = document.getElementById("inquiry-form");
  const emailBtn = document.getElementById("send-email-btn");
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const WHATSAPP = "8801879237935";
  const EMAIL = "ahmedboby66@gmail.com";
  const THEME_KEY = "istech-theme";

  // ---------- Theme ----------
  // The saved theme is applied by an inline script in <head> before paint.
  // Until the user toggles, the OS preference decides (via CSS media query).
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const isDark = () =>
    root.getAttribute("data-theme") === "dark" ||
    (!root.hasAttribute("data-theme") && darkQuery.matches);

  const syncThemeUi = () => {
    const dark = isDark();
    if (themeBtn) {
      themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      themeBtn.setAttribute("aria-pressed", String(dark));
    }
    if (themeMeta) themeMeta.setAttribute("content", dark ? "#070d1a" : "#0a1f44");
  };
  syncThemeUi();
  darkQuery.addEventListener?.("change", syncThemeUi);

  themeBtn?.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (e) {
      /* storage blocked: theme still applies for this visit */
    }
    syncThemeUi();
  });

  // ---------- Mobile nav ----------
  if (menuBtn && nav) {
    const setOpen = (open) => {
      nav.classList.toggle("open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    };

    menuBtn.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("open")) {
        setOpen(false);
        menuBtn.focus();
      }
    });
    document.addEventListener("click", (e) => {
      if (nav.classList.contains("open") && !nav.contains(e.target) && !menuBtn.contains(e.target)) {
        setOpen(false);
      }
    });
    window.matchMedia("(min-width: 1041px)").addEventListener?.("change", (e) => {
      if (e.matches) setOpen(false);
    });
  }

  // ---------- Quick Project Brief (static: opens WhatsApp or email) ----------
  const buildMessage = () => {
    const name = document.getElementById("inq-name")?.value.trim() || "";
    const service = document.getElementById("inq-service")?.value || "";
    const details = document.getElementById("inq-details")?.value.trim() || "";
    return {
      service,
      text: `Hi IS-TECH,\n\nName: ${name}\nService: ${service}\nProject Details: ${details}`,
    };
  };

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const { text } = buildMessage();
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  });

  if (emailBtn && form) {
    emailBtn.addEventListener("click", () => {
      if (!form.reportValidity()) return;
      const { service, text } = buildMessage();
      const subject = `Project Inquiry (${service}) — IS-TECH`;
      window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    });
  }
})();
