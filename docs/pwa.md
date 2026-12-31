# Installing the school portal

Run a production build for each school origin. The service worker is disabled in the Vite development server. For a local preview on a port already allowed by the API, stop the development server first.

```sh
npm run build
npm run preview:pwa
```

The development server and preview use the same port because the local API checks the browser origin. Run one at a time. If port 5173 is busy, use `ss -ltnp 'sport = :5173'` to identify the listener. Stop your frontend with Ctrl+C in its terminal and retry the preview. Keep PostgreSQL and the API running.

Visit http://localhost:5173 on that computer. For a phone use the school's HTTPS site with a reachable HTTPS API. A phone's localhost points to the phone. Serve the app at the origin root, on a separate origin for each school. Keep /sw.js, /manifest.webmanifest and /icons/ ahead of any HTML fallback. Serve the worker as JavaScript and the manifest as application/manifest+json. Revalidate the worker, manifest and index on each deployment. Preserve the existing cookie, allowed-origin and API settings.

The login and Account security screens offer installation when supported and manual instructions otherwise. The root entry follows the normal sign-in and role checks. On shared devices, sign out before handing the device to another user. Installation does not create an account.

## Optional school-specific launcher

The default launcher uses the graduation cap and the short name School. Public branding controls the in-app school name, colors, and Apple touch icon when available. To customize the static launcher for a school, run this **after** the build and before uploading dist. This optional step uses ImageMagick 7 and a trusted public PNG, up to 512 × 512 and 512 KiB.

```sh
node scripts/brand-pwa.mjs dist "Example School" "Example" /path/to/public-logo.png
```

Only the build output changes. Repeat after a rebuild. Check the installed name and artwork on the target device after a branding change.

## Recovery check

1. Load the production site online once. Install and launch from the home screen. Check that the signed-in user's normal dashboard opens.
2. Disconnect and open the app again. A generic connection page should appear. Reconnect or tap Try again. An already open page displays a connection warning and can still show previously loaded content.
3. Check sign-out and a second role on the same device. The worker never stores API responses, HTML pages, reports or invitations. It supplies no offline record access or background submission queue. After an interrupted payment or save, verify the record before repeating it.
4. A new worker takes over after existing app windows close. No automatic reload interrupts an open form.
