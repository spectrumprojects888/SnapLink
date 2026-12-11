# SnapLink
Take a photo on your phone; it lands in a folder on your PC. No installs.

## 1. Supabase
1. At supabase.com, create a project.
2. Authentication > Sign In / Providers: enable **Anonymous sign-ins**.
3. SQL Editor: run all of `database/schema.sql`, then all of `database/rls-policies.sql`. The first also creates the private `photos` bucket.
4. Storage: check that `photos` is marked private.
5. Project Settings > API: copy the Project URL and anon/publishable key into `js/supabase-config.js` (edit in any text editor, or on GitHub after upload). Never use the secret/service_role key.

## 2. GitHub Pages
1. On github.com, create a public repository named `snaplink`.
2. Unzip the project. Choose **Add file > Upload files** and drag in the *contents* of the folder, keeping `css`, `js`, `assets`, `database`. Commit.
3. If `.nojekyll` is missing (hidden files are often skipped), use **Add file > Create new file**, name it `.nojekyll`, commit.
4. Settings > Pages: Deploy from a branch, `main`, `/ (root)`. Open the https URL shown.

## 3. Test
1. PC (Chrome or Edge): open the URL, **Select destination folder**, allow editing.
2. Phone on mobile data, Wi-Fi off: scan the QR code and allow the camera.
3. Capture, **Send**. The PC shows the photo and writes it; the phone shows "saved on PC".
4. Offline PC: close its tab, send a photo, reopen the URL. It should arrive.
5. Permissions: deny the camera once, check the message, re-allow in site settings.
6. Restart the PC browser; if asked, click **Re-allow folder**.

## Limits
- Folder saving needs a Chromium desktop browser. Others download the file, and you click **Confirm saved** before the cloud copy is deleted (browsers can't verify downloads).
- Some phones, notably iPhone Safari, give web pages a camera frame smaller than the native camera app's photo.
- Unsent photos live in the phone tab's memory. Keep it open until they upload.
- Sessions last 12 hours; QR codes 10 minutes. Photos never delivered stay in Storage: delete old folders in the dashboard now and then.
- For public use, turn on CAPTCHA/rate limits in Supabase Auth (this needs a matching CAPTCHA widget added to the code).
