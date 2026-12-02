import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

const STORE_NAME = "priyanshu-portfolio";
const INDEX_KEY = "works-index";
const AUTH_KEY = "admin-auth";
const MAX_IMAGE_BYTES = 4.5 * 1024 * 1024; // Stay under Netlify's 6 MB payload cap

const CATEGORY_LABELS = {
  photography: "Photography",
  retouch: "Photo Edit",
  posters: "Poster Design",
  social: "Social Media",
  branding: "Branding"
};

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
]);

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function safeEqualHex(hexA, hexB) {
  const bufA = Buffer.from(hexA, "hex");
  const bufB = Buffer.from(hexB, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getAuthState(store) {
  const envPasscode = process.env.ADMIN_PASSCODE;
  if (envPasscode) {
    return { mode: "env", configured: true, envPasscode };
  }
  const savedAuth = await store.get(AUTH_KEY, { type: "json" });
  if (savedAuth && savedAuth.salt && savedAuth.hash) {
    return { mode: "blob", configured: true, salt: savedAuth.salt, hash: savedAuth.hash };
  }
  return { mode: "blob", configured: false };
}

async function verifyAdminRequest(req, store) {
  const authState = await getAuthState(store);
  if (!authState.configured) {
    return {
      ok: false,
      status: 403,
      needsSetup: true,
      message: "Admin password not set yet. Complete first-time setup first."
    };
  }

  const provided = req.headers.get("x-admin-passcode") || "";
  if (!provided) {
    return { ok: false, status: 401, message: "Admin password is required." };
  }

  if (authState.mode === "env") {
    const expectedDigest = crypto.createHash("sha256").update(authState.envPasscode).digest();
    const providedDigest = crypto.createHash("sha256").update(provided).digest();
    if (!crypto.timingSafeEqual(expectedDigest, providedDigest)) {
      return { ok: false, status: 401, message: "Incorrect admin password." };
    }
    return { ok: true, mode: "env" };
  }

  const candidateHash = hashPassword(provided, authState.salt);
  if (!safeEqualHex(candidateHash, authState.hash)) {
    return { ok: false, status: 401, message: "Incorrect admin password." };
  }

  return { ok: true, mode: "blob" };
}

async function readIndex(store) {
  const data = await store.get(INDEX_KEY, { type: "json" });
  if (!data || typeof data !== "object") {
    return { showSamples: true, items: [], profile: null };
  }
  return {
    showSamples: data.showSamples !== false,
    items: Array.isArray(data.items) ? data.items : [],
    profile: data.profile && typeof data.profile === "object" ? data.profile : null
  };
}

function sanitizeSafeUrl(value) {
  const raw = String(value || "").trim().slice(0, 300);
  if (!raw) return "";
  if (raw.startsWith("https://") || raw.startsWith("http://")) {
    return raw;
  }
  return `https://${raw.replace(/^\/+/, "")}`;
}

async function writeIndex(store, indexData) {
  await store.setJSON(INDEX_KEY, indexData);
}

export default async (req) => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "list";
  const store = getStore(STORE_NAME);

  try {
    // Public: Fetch all saved works metadata & profile links
    if (req.method === "GET" && action === "list") {
      const indexData = await readIndex(store);
      return jsonResponse({
        success: true,
        showSamples: indexData.showSamples,
        works: indexData.items,
        profile: indexData.profile
      });
    }

    // Public: Serve an uploaded image from Netlify Blobs
    if (req.method === "GET" && action === "image") {
      const key = url.searchParams.get("key") || "";
      if (!key.startsWith("media/")) {
        return jsonResponse({ error: "Invalid image key." }, 400);
      }

      const result = await store.getWithMetadata(key, { type: "arrayBuffer" });
      if (!result) {
        return new Response("Image not found", { status: 404 });
      }

      const contentType = result.metadata?.contentType || "image/jpeg";
      return new Response(result.data, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable"
        }
      });
    }

    // Public status check (returns ONLY whether admin password is already set, never the password)
    if (req.method === "GET" && action === "auth-status") {
      const authState = await getAuthState(store);
      return jsonResponse({
        success: true,
        configured: authState.configured,
        mode: authState.mode
      });
    }

    // First-time Admin Password Setup (only works when no password is configured yet)
    if (req.method === "POST" && action === "setup-password") {
      const authState = await getAuthState(store);
      if (authState.configured) {
        return jsonResponse(
          { error: "Admin password is already set. Please sign in to change it." },
          409
        );
      }

      const body = await req.json().catch(() => null);
      const password = String(body?.password || "");
      if (password.length < 6 || password.length > 128) {
        return jsonResponse(
          { error: "Password must be between 6 and 128 characters." },
          400
        );
      }

      const salt = crypto.randomBytes(16).toString("hex");
      const hash = hashPassword(password, salt);
      await store.setJSON(AUTH_KEY, {
        salt,
        hash,
        createdAt: new Date().toISOString()
      });

      return jsonResponse({ success: true, message: "Admin password saved." }, 201);
    }

    // Admin-only actions below
    const auth = await verifyAdminRequest(req, store);
    if (!auth.ok) {
      return jsonResponse(
        { error: auth.message, needsSetup: Boolean(auth.needsSetup) },
        auth.status
      );
    }

    // Admin: Verify password
    if (req.method === "POST" && action === "verify") {
      return jsonResponse({ success: true, mode: auth.mode, message: "Admin verified." });
    }

    // Admin: Change password (when stored in Netlify Blobs)
    if (req.method === "POST" && action === "change-password") {
      if (auth.mode === "env") {
        return jsonResponse(
          { error: "Password is managed by Netlify Environment Variable (ADMIN_PASSCODE)." },
          400
        );
      }
      const body = await req.json().catch(() => null);
      const newPassword = String(body?.newPassword || "");
      if (newPassword.length < 6 || newPassword.length > 128) {
        return jsonResponse(
          { error: "New password must be between 6 and 128 characters." },
          400
        );
      }

      const salt = crypto.randomBytes(16).toString("hex");
      const hash = hashPassword(newPassword, salt);
      await store.setJSON(AUTH_KEY, {
        salt,
        hash,
        updatedAt: new Date().toISOString()
      });

      return jsonResponse({ success: true, message: "Admin password updated." });
    }

    // Admin: Upload a new photography or design work
    if (req.method === "POST" && action === "upload") {
      const body = await req.json().catch(() => null);
      if (!body) {
        return jsonResponse({ error: "Invalid JSON payload." }, 400);
      }

      const title = String(body.title || "").trim().slice(0, 100);
      const category = String(body.category || "photography").trim().toLowerCase();
      const tools = String(body.tools || "Snapseed").trim().slice(0, 80);
      const description = String(body.description || "").trim().slice(0, 500);
      const mimeType = String(body.mimeType || "").trim().toLowerCase();
      const imageBase64 = String(body.imageBase64 || "").trim();

      if (!title) {
        return jsonResponse({ error: "Title is required." }, 400);
      }
      if (!CATEGORY_LABELS[category]) {
        return jsonResponse({ error: "Invalid category." }, 400);
      }
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        return jsonResponse({ error: "Only JPG, PNG, WebP, or GIF images are allowed." }, 400);
      }
      if (!imageBase64) {
        return jsonResponse({ error: "Image data is required." }, 400);
      }

      const buffer = Buffer.from(imageBase64, "base64");
      if (!buffer.byteLength || buffer.byteLength > MAX_IMAGE_BYTES) {
        return jsonResponse(
          { error: "Image must be smaller than 4.5 MB after optimization." },
          413
        );
      }

      const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      const ext = mimeType.split("/")[1].replace("jpeg", "jpg");
      const imageKey = `media/${id}.${ext}`;

      await store.set(imageKey, buffer, {
        metadata: {
          contentType: mimeType,
          uploadedAt: new Date().toISOString()
        }
      });

      const indexData = await readIndex(store);
      const newWork = {
        id,
        title,
        category,
        categoryLabel: CATEGORY_LABELS[category],
        description: description || "Original visual work by Priyanshu Padhiyar.",
        tools: tools || "Snapseed",
        imageKey,
        image: `/api/works?action=image&key=${encodeURIComponent(imageKey)}`,
        createdAt: new Date().toISOString(),
        isCloud: true
      };

      const nextShowSamples =
        typeof body.keepSamples === "boolean"
          ? body.keepSamples
          : indexData.items.length === 0
            ? false
            : indexData.showSamples;

      const updatedIndex = {
        showSamples: nextShowSamples,
        items: [newWork, ...indexData.items],
        profile: indexData.profile
      };

      await writeIndex(store, updatedIndex);

      return jsonResponse({
        success: true,
        work: newWork,
        showSamples: updatedIndex.showSamples
      }, 201);
    }

    // Admin: Save Contact & Social Profile Links
    if (req.method === "POST" && action === "profile") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return jsonResponse({ error: "Invalid JSON payload." }, 400);
      }

      const email = String(body.email || "").trim().slice(0, 140);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: "Please enter a valid email address." }, 400);
      }

      const whatsappRaw = String(body.whatsapp || "").replace(/[^\d+]/g, "").slice(0, 20);
      const profile = {
        email,
        instagram: sanitizeSafeUrl(body.instagram),
        github: sanitizeSafeUrl(body.github),
        linkedin: sanitizeSafeUrl(body.linkedin),
        behance: sanitizeSafeUrl(body.behance),
        whatsapp: whatsappRaw,
        bio: String(body.bio || "").trim().slice(0, 400)
      };

      const indexData = await readIndex(store);
      indexData.profile = profile;
      await writeIndex(store, indexData);

      return jsonResponse({ success: true, profile });
    }

    // Admin: Toggle demo placeholder visibility
    if (req.method === "POST" && action === "settings") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body.showSamples !== "boolean") {
        return jsonResponse({ error: "showSamples boolean is required." }, 400);
      }
      const indexData = await readIndex(store);
      indexData.showSamples = body.showSamples;
      await writeIndex(store, indexData);
      return jsonResponse({ success: true, showSamples: indexData.showSamples });
    }

    // Admin: Delete an uploaded work + its image blob
    if ((req.method === "DELETE" || req.method === "POST") && action === "delete") {
      const id = url.searchParams.get("id") || "";
      if (!id) {
        return jsonResponse({ error: "Work id is required." }, 400);
      }

      const indexData = await readIndex(store);
      const target = indexData.items.find((item) => item.id === id);
      if (!target) {
        return jsonResponse({ error: "Work not found." }, 404);
      }

      if (target.imageKey && target.imageKey.startsWith("media/")) {
        await store.delete(target.imageKey);
      }

      indexData.items = indexData.items.filter((item) => item.id !== id);
      if (indexData.items.length === 0) {
        indexData.showSamples = true;
      }

      await writeIndex(store, indexData);
      return jsonResponse({ success: true, showSamples: indexData.showSamples });
    }

    return jsonResponse({ error: "Unsupported action or method." }, 400);
  } catch (err) {
    console.error("Portfolio backend error:", err);
    return jsonResponse({ error: "Server error while processing request." }, 500);
  }
};

export const config = {
  path: "/api/works"
};
