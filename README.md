# Priyanshu Padhiyar — Graphic Designer Portfolio

A minimal **black & white glassmorphic** portfolio with **Admin-only Cloud Photo Uploads** powered by **Netlify Functions + Netlify Blobs**.

## Features
- **Public Portfolio Gallery**: Anyone visiting the Netlify URL immediately sees all uploaded photography & design works with category filtering (`All`, `Photography`, `Photo Edits`, `Posters`, `Social Media`, `Branding`) and full-screen Lightbox preview.
- **Admin-Only Upload Studio**: Protected by a password that Priyanshu sets himself directly inside the site on first visit (or via Netlify's `ADMIN_PASSCODE` environment variable).
- **Client-Side Image Optimization**: Automatically resizes and compresses large phone / Snapseed exports before saving to Netlify Blobs.
- **Netlify Forms Contact Section**: Ready to collect inquiries on Netlify out of the box.

## Deploy to Netlify (from GitHub)

1. Push the `priyanshu-portfolio` folder (as its own repository, or set **Base directory** to `priyanshu-portfolio` if inside a larger repo) to **GitHub**.
2. In **Netlify**, click **Add new site → Import an existing project** and connect the GitHub repository.
3. Keep the build settings from `netlify.toml` (Netlify will automatically run `npm install` for `@netlify/blobs` and deploy `netlify/functions/works.js`).
4. Deploy!

> **Note:** Drag-and-drop deploys do not install npm packages for Netlify Functions (`@netlify/blobs`). Always deploy via **GitHub** (or `netlify deploy` after running `npm install`) so the cloud upload backend works.

## Setting the Admin Password

- **Easy Way (Recommended):** Open the live Netlify site, scroll to the footer, click **ADMIN STUDIO** (or add `#admin` to the URL). On the first visit, Priyanshu will be asked to **create his own Admin Password** (minimum 6 characters). It is salted and hashed (`scrypt`) and saved in Netlify Blobs.
- **Changing Password:** Inside **ADMIN STUDIO**, expand **CHANGE ADMIN PASSWORD** anytime.
- **Emergency Reset / Override:** In Netlify Dashboard → **Site configuration → Environment variables**, add `ADMIN_PASSCODE` with a new password and trigger a redeploy.

## Social & Contact Links

Priyanshu can add or update his **Email, WhatsApp/Phone, Instagram, GitHub, LinkedIn, Behance, and Hero Bio** directly inside **ADMIN STUDIO → PROFILE, EMAIL & SOCIAL LINKS** on the live Netlify site (no code editing needed). Default fallback links are in `data.js`.
