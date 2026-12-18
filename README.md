# Talishman Private Server Vault: game sharing website

Anyone can **browse and download** games, and anyone can **upload** a game (no account needed). Each game has a thumbnail, details, a download link and a **status badge: Live, Maintenance or Coming Soon**.

As the site owner, you get a hidden **admin page** (`/admin`, password protected) to change a game's status, edit, hide or delete games, and see reports from players.

Runs on **Vercel** (website) + **Supabase** (database and thumbnail storage). Both have free plans. No packages to install.

---

## Go live in about 15 minutes

### Step 1: Supabase (database + image storage)

1. Go to https://supabase.com, sign up, and click **New project**. Choose a name, set a database password (save it somewhere), and pick the region closest to your players (e.g. *Mumbai* for India). Wait until the project is ready.
2. In the left menu, open **SQL Editor** → **New query**. Open the file `supabase/schema.sql` from this folder, copy everything, paste it, and click **Run**. You should see "Success". This creates the tables and the `thumbnails` image bucket.
3. Get your two keys from **Project Settings → API Keys** (or the **Connect** button):
   - **Project URL**, like `https://abcdxyz.supabase.co`
   - **Secret key**, starting with `sb_secret_…` (click to reveal and copy). Older projects show a **service_role** key instead; that works too.

   ⚠️ The secret key is like a master password. Only put it in Vercel's settings. Never in the code, never share it.

### Step 2: Put the code on GitHub

1. Create a free account at https://github.com, then click **New repository** (you can make it Private) → **Create**.
2. On the new repo page, click **uploading an existing file**, drag in **everything inside this folder** (including the `api`, `lib`, `public` and `supabase` folders), and click **Commit changes**.

### Step 3: Vercel

1. Go to https://vercel.com, sign up with GitHub, click **Add New → Project**, and **Import** your repository.
2. **Framework Preset:** choose **Other**. Leave the build settings empty.
3. Open **Environment Variables** and add these:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | your Project URL from Step 1 |
   | `SUPABASE_SECRET_KEY` | your secret key from Step 1 |
   | `ADMIN_PASSWORD` | a long password for your admin page (10+ characters) |
   | `SITE_NAME` | your site's name, e.g. `Talishman Private Server Vault` *(optional)* |
   | `SITE_TAGLINE` | short line under the name *(optional)* |

4. Click **Deploy**. When it finishes, open your site link (`something.vercel.app`).

### Step 4: Check it works

1. Click **Upload Game**, fill in the form, add an image and publish. The game should show on the home page.
2. Open `your-site.vercel.app/admin`, enter your `ADMIN_PASSWORD`, and you'll see the game in the admin list.

### Step 5 (optional): Your own domain

Vercel → your project → **Settings → Domains** → add your domain (e.g. `talishmanvault.in`) and follow the DNS steps it shows.

> Changed an environment variable later? Go to **Deployments → ⋯ → Redeploy** so the change takes effect.

---

## How the site works

| Page | What it does |
|---|---|
| `/` | All games on the front page, with search, a **Live / Maintenance / Coming Soon** filter, and genre filter. Each card has a **Download** button. |
| `/games/123` | Game page: big thumbnail, status, details, description, Download button, and "Report this game". |
| `/upload` | Upload form: title, genre, platform, **status**, version, size, download link, description, name (optional), **thumbnail**. |
| `/admin` | Owner only: change status, edit, hide/unhide, delete, and see reports. |

- **Download button:** counts the download, then opens the uploader's link in a new tab.
- **Thumbnails:** JPG, PNG or WEBP. Big photos are shrunk in the browser before uploading, so they upload fast and stay under Vercel's size limit.
- **Status:** the uploader chooses it when uploading. After that, only you can change it, from `/admin`.

## Spam & safety protections (already built in)

- Max **5 uploads per hour** per visitor (change with the `UPLOADS_PER_HOUR` variable)
- A hidden trap field that catches most spam bots
- Uploaders must tick "I have the right to share this game, and the link is safe"
- Images are checked by their real content, not the file name
- Players can **report** a game (broken link, virus, copyright, etc.). Reported games show in red on `/admin`
- All text is safely escaped, a strict security policy is on, and cross-site form posts are blocked
- The database is locked so only the website's server can read or write it

**Tip:** check `/admin` regularly. Since anyone can upload, hide or delete anything bad quickly.

## Good to know

- **Free plans:** Supabase's free plan may pause a project that gets no visits for about a week. You can un-pause it from the Supabase dashboard. Vercel's free (Hobby) plan is meant for non-commercial use; if you plan to run ads or make money from the site, check Vercel's Pro plan.
- **Backups:** your games live in Supabase (Database + Storage → `thumbnails`). Supabase's paid plans include automatic backups.
- **Admin password:** changing `ADMIN_PASSWORD` in Vercel (and redeploying) logs out every admin session.

## Run it on your own computer (optional)

Needs Node.js 20+.

```bash
cp .env.example .env      # then fill in your Supabase URL, secret key and admin password
npm run dev               # open http://localhost:3000
```

## Files

```
api/index.js          Vercel entry point
lib/app.js            all pages and actions (routing, uploads, downloads, reports, admin)
lib/db.js             talks to Supabase
lib/views.js          page templates
lib/style.css         the theme
lib/app.client.js     browser script (image shrinking, preview)
supabase/schema.sql   run once in Supabase
vercel.json           Vercel settings
```
