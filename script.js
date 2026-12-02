document.addEventListener("DOMContentLoaded", () => {
  const staticData = window.PORTFOLIO_DATA || { works: [], socialLinks: [] };
  const API_BASE = "/api/works";
  const SESSION_KEY = "priyanshu_admin_passcode";

  let cloudWorks = [];
  let cloudProfile = null;
  let showSamples = true;
  let activeFilter = "all";
  let adminPasscode = sessionStorage.getItem(SESSION_KEY) || "";
  let authMode = "blob";
  let preparedImage = null; // { mimeType, base64, previewUrl, byteSize }

  const DEFAULT_BIO =
    "Crafting clean visual stories, bold social creatives, and atmospheric photo edits. Blending creative design instincts with structured problem-solving from computer science and data science.";

  // Set current year in footer
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // Mobile navigation toggle
  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");
  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Render Social Links & Direct Contact
  const socialContainer = document.getElementById("socialLinks");
  const contactEmailDisplay = document.getElementById("contactEmailDisplay");
  const heroBioEl = document.getElementById("heroBio");

  function renderProfileAndLinks() {
    if (heroBioEl) {
      heroBioEl.textContent = (cloudProfile && cloudProfile.bio) || DEFAULT_BIO;
    }

    if (contactEmailDisplay) {
      if (cloudProfile && cloudProfile.email) {
        contactEmailDisplay.textContent = `DIRECT EMAIL // ${cloudProfile.email}`;
        contactEmailDisplay.classList.remove("hidden");
      } else {
        contactEmailDisplay.textContent = "";
        contactEmailDisplay.classList.add("hidden");
      }
    }

    if (!socialContainer) return;
    socialContainer.innerHTML = "";

    let linksToRender = [];
    if (cloudProfile) {
      if (cloudProfile.email) linksToRender.push({ label: "Email", href: `mailto:${cloudProfile.email}` });
      if (cloudProfile.instagram) linksToRender.push({ label: "Instagram", href: cloudProfile.instagram });
      if (cloudProfile.behance) linksToRender.push({ label: "Behance", href: cloudProfile.behance });
      if (cloudProfile.github) linksToRender.push({ label: "GitHub", href: cloudProfile.github });
      if (cloudProfile.linkedin) linksToRender.push({ label: "LinkedIn", href: cloudProfile.linkedin });
      if (cloudProfile.whatsapp) {
        const cleanDigits = cloudProfile.whatsapp.replace(/[^\d]/g, "");
        if (cleanDigits) {
          linksToRender.push({ label: "WhatsApp", href: `https://wa.me/${cleanDigits}` });
        }
      }
    }

    if (linksToRender.length === 0) {
      linksToRender = staticData.socialLinks || [];
    }

    linksToRender.forEach((item) => {
      const a = document.createElement("a");
      a.className = "social-chip";
      a.href = item.href;
      if (!item.href.startsWith("mailto:")) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      a.textContent = item.label + " ↗";
      socialContainer.appendChild(a);
    });
  }

  renderProfileAndLinks();

  // Gallery Helpers
  const galleryGrid = document.getElementById("galleryGrid");
  const filterBtns = document.querySelectorAll(".filter-btn");

  function getVisibleWorks() {
    const sampleWorks = showSamples ? staticData.works : [];
    return [...cloudWorks, ...sampleWorks];
  }

  function renderGallery(filter = activeFilter) {
    activeFilter = filter;
    if (!galleryGrid) return;
    galleryGrid.innerHTML = "";

    const allWorks = getVisibleWorks();
    const items =
      filter === "all"
        ? allWorks
        : allWorks.filter((item) => item.category === filter);

    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "glass-card";
      empty.style.gridColumn = "1 / -1";
      empty.style.textAlign = "center";
      empty.innerHTML = `<p class="font-mono" style="color: var(--text-secondary);">No works in this category yet.</p>`;
      galleryGrid.appendChild(empty);
      return;
    }

    items.forEach((work) => {
      const card = document.createElement("article");
      card.className = "glass-card work-card reveal visible";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Open preview for ${work.title}`);

      const thumb = document.createElement("div");
      thumb.className = "work-thumb";

      const img = document.createElement("img");
      img.src = work.image;
      img.alt = work.title;
      img.loading = "lazy";

      const tag = document.createElement("span");
      tag.className = "work-overlay-tag font-mono";
      tag.textContent = work.categoryLabel;

      thumb.append(img, tag);

      const info = document.createElement("div");
      info.className = "work-info";

      const title = document.createElement("h3");
      title.textContent = work.title;

      const desc = document.createElement("p");
      desc.textContent = work.description;

      const tools = document.createElement("span");
      tools.className = "work-tools font-mono";
      tools.textContent = `Built with ${work.tools}`;

      info.append(title, desc, tools);
      card.append(thumb, info);

      card.addEventListener("click", () => openLightbox(work));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openLightbox(work);
        }
      });

      galleryGrid.appendChild(card);
    });
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      renderGallery(btn.dataset.filter);
    });
  });

  async function loadCloudWorks() {
    try {
      const res = await fetch(`${API_BASE}?action=list`, { cache: "no-store" });
      if (!res.ok) throw new Error("Backend unavailable");
      const payload = await res.json();
      cloudWorks = Array.isArray(payload.works) ? payload.works : [];
      cloudProfile = payload.profile || null;
      showSamples = payload.showSamples !== false;
    } catch {
      // Graceful fallback to local sample works when opened locally without Netlify
      cloudWorks = [];
      cloudProfile = null;
      showSamples = true;
    }
    renderProfileAndLinks();
    renderGallery(activeFilter);
    renderAdminWorksList();
  }

  // Lightbox Modal
  const lightbox = document.getElementById("lightbox");
  const lightboxBackdrop = document.getElementById("lightboxBackdrop");
  const lightboxClose = document.getElementById("lightboxClose");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxTitle = document.getElementById("lightboxTitle");
  const lightboxCategory = document.getElementById("lightboxCategory");
  const lightboxDesc = document.getElementById("lightboxDesc");
  const lightboxTools = document.getElementById("lightboxTools");

  function openLightbox(work) {
    if (!lightbox) return;
    lightboxImg.src = work.image;
    lightboxImg.alt = work.title;
    lightboxTitle.textContent = work.title;
    lightboxCategory.textContent = work.categoryLabel;
    lightboxDesc.textContent = work.description;
    lightboxTools.textContent = `TOOLS // ${work.tools}`;
    lightbox.classList.add("open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightboxBackdrop) lightboxBackdrop.addEventListener("click", closeLightbox);

  // Admin Studio Modal
  const adminModal = document.getElementById("adminModal");
  const adminBackdrop = document.getElementById("adminBackdrop");
  const adminClose = document.getElementById("adminClose");
  const openAdminBtn = document.getElementById("openAdminBtn");

  const adminSetupView = document.getElementById("adminSetupView");
  const setupPasswordInput = document.getElementById("setupPasswordInput");
  const setupConfirmInput = document.getElementById("setupConfirmInput");
  const adminSetupFeedback = document.getElementById("adminSetupFeedback");

  const adminAuthView = document.getElementById("adminAuthView");
  const adminPasscodeInput = document.getElementById("adminPasscodeInput");
  const adminAuthFeedback = document.getElementById("adminAuthFeedback");

  const adminStudioView = document.getElementById("adminStudioView");
  const adminLogoutBtn = document.getElementById("adminLogoutBtn");
  const toggleSamplesCheckbox = document.getElementById("toggleSamplesCheckbox");
  const adminWorksList = document.getElementById("adminWorksList");
  const changePasswordBox = document.getElementById("changePasswordBox");
  const changePasswordForm = document.getElementById("changePasswordForm");
  const newAdminPasswordInput = document.getElementById("newAdminPasswordInput");
  const changePasswordFeedback = document.getElementById("changePasswordFeedback");

  const profileSettingsForm = document.getElementById("profileSettingsForm");
  const profileEmailInput = document.getElementById("profileEmailInput");
  const profileWhatsappInput = document.getElementById("profileWhatsappInput");
  const profileInstagramInput = document.getElementById("profileInstagramInput");
  const profileGithubInput = document.getElementById("profileGithubInput");
  const profileLinkedinInput = document.getElementById("profileLinkedinInput");
  const profileBehanceInput = document.getElementById("profileBehanceInput");
  const profileBioInput = document.getElementById("profileBioInput");
  const profileSettingsFeedback = document.getElementById("profileSettingsFeedback");

  function populateProfileForm() {
    if (!profileEmailInput) return;
    profileEmailInput.value = cloudProfile?.email || "";
    profileWhatsappInput.value = cloudProfile?.whatsapp || "";
    profileInstagramInput.value = cloudProfile?.instagram || "";
    profileGithubInput.value = cloudProfile?.github || "";
    profileLinkedinInput.value = cloudProfile?.linkedin || "";
    profileBehanceInput.value = cloudProfile?.behance || "";
    profileBioInput.value = cloudProfile?.bio || "";
    if (profileSettingsFeedback) profileSettingsFeedback.textContent = "";
  }

  const uploadDropzone = document.getElementById("uploadDropzone");
  const workFileInput = document.getElementById("workFileInput");
  const uploadPreviewImg = document.getElementById("uploadPreviewImg");
  const uploadDropText = document.getElementById("uploadDropText");
  const uploadFileMeta = document.getElementById("uploadFileMeta");
  const uploadWorkForm = document.getElementById("uploadWorkForm");
  const workTitleInput = document.getElementById("workTitleInput");
  const workCategoryInput = document.getElementById("workCategoryInput");
  const workToolsInput = document.getElementById("workToolsInput");
  const workDescInput = document.getElementById("workDescInput");
  const uploadSubmitBtn = document.getElementById("uploadSubmitBtn");
  const uploadFeedback = document.getElementById("uploadFeedback");

  function showAdminView(viewName) {
    adminSetupView.classList.toggle("hidden", viewName !== "setup");
    adminAuthView.classList.toggle("hidden", viewName !== "auth");
    adminStudioView.classList.toggle("hidden", viewName !== "studio");
    if (viewName === "studio") {
      toggleSamplesCheckbox.checked = showSamples;
      changePasswordBox.classList.toggle("hidden", authMode === "env");
      populateProfileForm();
      renderAdminWorksList();
    }
  }

  async function openAdminModal() {
    if (!adminModal) return;
    adminModal.classList.add("open");
    adminModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    adminAuthFeedback.textContent = "";
    adminSetupFeedback.textContent = "";

    try {
      const statusRes = await fetch(`${API_BASE}?action=auth-status`, { cache: "no-store" });
      if (!statusRes.ok) throw new Error("Deploy on Netlify to enable Admin Studio.");
      const status = await statusRes.json();
      authMode = status.mode || "blob";

      if (!status.configured) {
        showAdminView("setup");
        return;
      }

      if (adminPasscode) {
        const verifyRes = await fetch(`${API_BASE}?action=verify`, {
          method: "POST",
          headers: { "x-admin-passcode": adminPasscode }
        });
        if (verifyRes.ok) {
          showAdminView("studio");
          return;
        }
        adminPasscode = "";
        sessionStorage.removeItem(SESSION_KEY);
      }

      showAdminView("auth");
    } catch {
      showAdminView("auth");
      adminAuthFeedback.textContent = "Admin Studio requires Netlify deployment (Functions + Blobs).";
    }
  }

  function closeAdminModal() {
    if (!adminModal) return;
    adminModal.classList.remove("open");
    adminModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  if (openAdminBtn) openAdminBtn.addEventListener("click", openAdminModal);
  if (adminClose) adminClose.addEventListener("click", closeAdminModal);
  if (adminBackdrop) adminBackdrop.addEventListener("click", closeAdminModal);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (lightbox && lightbox.classList.contains("open")) closeLightbox();
      if (adminModal && adminModal.classList.contains("open")) closeAdminModal();
    }
  });

  // Auto-open Admin Studio if URL has #admin or ?admin=1
  if (window.location.hash === "#admin" || new URLSearchParams(window.location.search).get("admin") === "1") {
    openAdminModal();
  }

  // First-time Admin Password Setup
  if (adminSetupView) {
    adminSetupView.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pw = setupPasswordInput.value;
      const confirm = setupConfirmInput.value;

      if (pw.length < 6) {
        adminSetupFeedback.textContent = "Password must be at least 6 characters.";
        return;
      }
      if (pw !== confirm) {
        adminSetupFeedback.textContent = "Passwords do not match.";
        return;
      }

      adminSetupFeedback.textContent = "Saving password...";
      try {
        const res = await fetch(`${API_BASE}?action=setup-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pw })
        });
        const data = await res.json();
        if (!res.ok) {
          adminSetupFeedback.textContent = data.error || "Could not set password.";
          return;
        }

        adminPasscode = pw;
        sessionStorage.setItem(SESSION_KEY, pw);
        authMode = "blob";
        setupPasswordInput.value = "";
        setupConfirmInput.value = "";
        showAdminView("studio");
      } catch {
        adminSetupFeedback.textContent = "Network error while setting password.";
      }
    });
  }

  // Admin Login Verification
  if (adminAuthView) {
    adminAuthView.addEventListener("submit", async (e) => {
      e.preventDefault();
      const entered = adminPasscodeInput.value;
      if (!entered) return;

      adminAuthFeedback.textContent = "Verifying...";
      try {
        const res = await fetch(`${API_BASE}?action=verify`, {
          method: "POST",
          headers: { "x-admin-passcode": entered }
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.needsSetup) {
            showAdminView("setup");
            return;
          }
          adminAuthFeedback.textContent = data.error || "Incorrect password.";
          return;
        }

        adminPasscode = entered;
        authMode = data.mode || "blob";
        sessionStorage.setItem(SESSION_KEY, entered);
        adminPasscodeInput.value = "";
        adminAuthFeedback.textContent = "";
        showAdminView("studio");
      } catch {
        adminAuthFeedback.textContent = "Admin Studio is only active when deployed on Netlify.";
      }
    });
  }

  if (adminLogoutBtn) {
    adminLogoutBtn.addEventListener("click", () => {
      adminPasscode = "";
      sessionStorage.removeItem(SESSION_KEY);
      showAdminView("auth");
    });
  }

  // Save Profile, Email & Social Links
  if (profileSettingsForm) {
    profileSettingsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      profileSettingsFeedback.textContent = "Saving contact & profile...";

      try {
        const res = await fetch(`${API_BASE}?action=profile`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-passcode": adminPasscode
          },
          body: JSON.stringify({
            email: profileEmailInput.value.trim(),
            whatsapp: profileWhatsappInput.value.trim(),
            instagram: profileInstagramInput.value.trim(),
            github: profileGithubInput.value.trim(),
            linkedin: profileLinkedinInput.value.trim(),
            behance: profileBehanceInput.value.trim(),
            bio: profileBioInput.value.trim()
          })
        });

        const data = await res.json();
        if (!res.ok) {
          profileSettingsFeedback.textContent = data.error || "Could not save profile.";
          return;
        }

        cloudProfile = data.profile;
        renderProfileAndLinks();
        profileSettingsFeedback.textContent = "Saved! Your email & links are now live for everyone.";
      } catch {
        profileSettingsFeedback.textContent = "Error saving profile.";
      }
    });
  }

  // Change Password (Blob mode)
  if (changePasswordForm) {
    changePasswordForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newPassword = newAdminPasswordInput.value;
      if (newPassword.length < 6) {
        changePasswordFeedback.textContent = "New password must be at least 6 characters.";
        return;
      }

      changePasswordFeedback.textContent = "Updating password...";
      try {
        const res = await fetch(`${API_BASE}?action=change-password`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-passcode": adminPasscode
          },
          body: JSON.stringify({ newPassword })
        });
        const data = await res.json();
        if (!res.ok) {
          changePasswordFeedback.textContent = data.error || "Failed to update password.";
          return;
        }
        adminPasscode = newPassword;
        sessionStorage.setItem(SESSION_KEY, newPassword);
        newAdminPasswordInput.value = "";
        changePasswordFeedback.textContent = "Password updated successfully.";
      } catch {
        changePasswordFeedback.textContent = "Error updating password.";
      }
    });
  }

  // Toggle demo sample visibility
  if (toggleSamplesCheckbox) {
    toggleSamplesCheckbox.addEventListener("change", async () => {
      const desired = toggleSamplesCheckbox.checked;
      try {
        const res = await fetch(`${API_BASE}?action=settings`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-passcode": adminPasscode
          },
          body: JSON.stringify({ showSamples: desired })
        });
        if (res.ok) {
          showSamples = desired;
          renderGallery(activeFilter);
        }
      } catch {
        toggleSamplesCheckbox.checked = showSamples;
      }
    });
  }

  // Client-side image optimization so phone/Snapseed exports stay sharp and under Netlify's payload limit
  function optimizeImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read selected file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file."));
        img.onload = () => {
          const maxDim = 1800;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          const targetMime = file.type === "image/png" && file.size < 1.5 * 1024 * 1024
            ? "image/png"
            : "image/jpeg";
          const dataUrl = canvas.toDataURL(targetMime, 0.88);
          const base64 = dataUrl.split(",")[1];
          const approxBytes = Math.round((base64.length * 3) / 4);

          resolve({
            mimeType: targetMime,
            base64,
            previewUrl: dataUrl,
            byteSize: approxBytes,
            dimensions: `${width}×${height}`
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleSelectedFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      uploadFileMeta.textContent = "Please choose an image file (JPG, PNG, WebP).";
      return;
    }

    uploadFileMeta.textContent = "Optimizing image...";
    try {
      preparedImage = await optimizeImageFile(file);
      uploadPreviewImg.src = preparedImage.previewUrl;
      uploadPreviewImg.classList.remove("hidden");
      uploadDropText.classList.add("hidden");
      const kb = Math.round(preparedImage.byteSize / 1024);
      uploadFileMeta.textContent = `Ready: ${preparedImage.dimensions} • ${kb} KB`;
    } catch (err) {
      preparedImage = null;
      uploadFileMeta.textContent = err.message;
    }
  }

  if (workFileInput) {
    workFileInput.addEventListener("change", () => {
      if (workFileInput.files && workFileInput.files[0]) {
        handleSelectedFile(workFileInput.files[0]);
      }
    });
  }

  if (uploadDropzone) {
    uploadDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      uploadDropzone.classList.add("dragover");
    });
    uploadDropzone.addEventListener("dragleave", () => {
      uploadDropzone.classList.remove("dragover");
    });
    uploadDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      uploadDropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleSelectedFile(e.dataTransfer.files[0]);
      }
    });
  }

  // Publish Upload Form
  if (uploadWorkForm) {
    uploadWorkForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!preparedImage) {
        uploadFeedback.textContent = "Please select a photo first.";
        return;
      }

      uploadSubmitBtn.disabled = true;
      uploadFeedback.textContent = "Uploading to Netlify cloud...";

      try {
        const res = await fetch(`${API_BASE}?action=upload`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-passcode": adminPasscode
          },
          body: JSON.stringify({
            title: workTitleInput.value.trim(),
            category: workCategoryInput.value,
            tools: workToolsInput.value.trim(),
            description: workDescInput.value.trim(),
            mimeType: preparedImage.mimeType,
            imageBase64: preparedImage.base64
          })
        });

        const data = await res.json();
        if (!res.ok) {
          uploadFeedback.textContent = data.error || "Upload failed.";
          return;
        }

        cloudWorks = [data.work, ...cloudWorks];
        showSamples = data.showSamples;
        toggleSamplesCheckbox.checked = showSamples;
        renderGallery(activeFilter);
        renderAdminWorksList();

        uploadWorkForm.reset();
        workToolsInput.value = "Snapseed";
        preparedImage = null;
        uploadPreviewImg.src = "";
        uploadPreviewImg.classList.add("hidden");
        uploadDropText.classList.remove("hidden");
        uploadFileMeta.textContent = "";
        uploadFeedback.textContent = "Published! Anyone opening the portfolio can see it now.";
      } catch {
        uploadFeedback.textContent = "Upload failed. Check your connection and try again.";
      } finally {
        uploadSubmitBtn.disabled = false;
      }
    });
  }

  function renderAdminWorksList() {
    if (!adminWorksList) return;
    adminWorksList.innerHTML = "";

    if (cloudWorks.length === 0) {
      const empty = document.createElement("p");
      empty.className = "font-mono";
      empty.style.fontSize = "0.78rem";
      empty.style.color = "var(--text-muted)";
      empty.textContent = "No cloud works uploaded yet.";
      adminWorksList.appendChild(empty);
      return;
    }

    cloudWorks.forEach((work) => {
      const row = document.createElement("div");
      row.className = "admin-work-item";

      const left = document.createElement("div");
      left.className = "admin-work-left";

      const thumb = document.createElement("img");
      thumb.src = work.image;
      thumb.alt = work.title;

      const meta = document.createElement("div");
      meta.className = "admin-work-meta";

      const title = document.createElement("strong");
      title.textContent = work.title;

      const sub = document.createElement("span");
      sub.className = "font-mono";
      sub.textContent = `${work.categoryLabel} • ${work.tools}`;

      meta.append(title, sub);
      left.append(thumb, meta);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-delete-item font-mono";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async () => {
        delBtn.disabled = true;
        delBtn.textContent = "...";
        try {
          const res = await fetch(`${API_BASE}?action=delete&id=${encodeURIComponent(work.id)}`, {
            method: "DELETE",
            headers: { "x-admin-passcode": adminPasscode }
          });
          const data = await res.json();
          if (res.ok) {
            cloudWorks = cloudWorks.filter((item) => item.id !== work.id);
            showSamples = data.showSamples;
            toggleSamplesCheckbox.checked = showSamples;
            renderGallery(activeFilter);
            renderAdminWorksList();
          } else {
            delBtn.disabled = false;
            delBtn.textContent = "Delete";
          }
        } catch {
          delBtn.disabled = false;
          delBtn.textContent = "Delete";
        }
      });

      row.append(left, delBtn);
      adminWorksList.appendChild(row);
    });
  }

  // Scroll Reveal Observer
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("visible"));
  }

  // Netlify AJAX Contact Form Handling
  const contactForm = document.getElementById("contactForm");
  const formFeedback = document.getElementById("formFeedback");

  if (contactForm && formFeedback) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      formFeedback.textContent = "Sending message...";

      const formData = new FormData(contactForm);
      try {
        const res = await fetch("/", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(formData).toString()
        });

        if (res.ok) {
          formFeedback.textContent = "Thanks! Your message has been sent.";
          contactForm.reset();
        } else {
          formFeedback.textContent = "Message ready — works automatically once deployed on Netlify.";
        }
      } catch {
        formFeedback.textContent = "Message ready — works automatically once deployed on Netlify.";
      }
    });
  }

  // Initial load
  loadCloudWorks();
});
