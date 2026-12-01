# Getting started: run AyurCare and put it on GitHub

A beginner-friendly guide. The commands are for **Windows** (PowerShell); on Mac or Linux use the Terminal, where they are the same.

---

## Part 1: Run the project with Docker

Docker runs the database, API, ML model and website for you, so you don't need to install Node, Python or PostgreSQL.

### 1. Install Docker Desktop (one time)

1. Download it from https://www.docker.com/products/docker-desktop/ and run the installer.
2. On Windows, keep **"Use WSL 2"** ticked. If it asks you to install or update WSL, accept, and restart your PC when asked.
3. Open **Docker Desktop** and wait until the bottom-left says **"Engine running"** (green).

Check it works. Open PowerShell and run:

```powershell
docker --version
docker compose version
```

Both should print a version number.

### 2. Unzip the project

Unzip `ayurcare.zip` somewhere simple, for example `C:\Projects\ayurcare`.

Open PowerShell **inside that folder**. In File Explorer, open the `ayurcare` folder, click the address bar, type `powershell` and press Enter.

### 3. Start everything

```powershell
docker compose up --build
```

The first run downloads and builds everything, which takes 5–10 minutes. It's ready when you see:

```
api-1  | AyurCare API listening on :4000
```

### 4. Open the app

Go to **http://localhost:8080**.

Demo logins (password for all: `Ayurcare@123`):

| Role | Email |
| --- | --- |
| Patient | patient@ayurcare.dev |
| Doctor | meera@ayurcare.dev |
| Admin | admin@ayurcare.dev |

### 5. Stop, restart, reset

| What | Command |
| --- | --- |
| Stop | Press `Ctrl + C` in the PowerShell window, or run `docker compose down` |
| Start again (fast after the first time) | `docker compose up` |
| Run in the background | `docker compose up -d` |
| See API logs (password-reset codes show here) | `docker compose logs -f api` |
| Wipe the database and start fresh | `docker compose down -v` then `docker compose up` |

### If something goes wrong

- **"docker: command not found" / "cannot connect to the Docker daemon"**: Docker Desktop isn't open. Start it and wait for "Engine running".
- **"port is already allocated" (8080)**: something else uses port 8080. In `docker-compose.yml`, change `"8080:80"` to `"8081:80"` and open http://localhost:8081.
- **The page loads but login fails right after starting**: wait 20 seconds. The API is still preparing the database.

---

## Part 2: Put the project on GitHub

### 1. Install Git (one time)

Download it from https://git-scm.com/downloads and install with the default options. Then tell Git who you are (use the email of your GitHub account):

```powershell
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### 2. Create an empty repository on GitHub

1. Sign in at https://github.com and click **+** (top right), then **New repository**.
2. Name it `ayurcare` and choose **Public**.
3. **Don't** tick "Add a README", ".gitignore" or "license". The project already has these.
4. Click **Create repository** and copy the URL it shows, e.g. `https://github.com/YOUR-USERNAME/ayurcare.git`.

### 3. Push the code

In PowerShell, inside the `ayurcare` folder:

```powershell
git status
```

- If it says **"On branch main"**, the project already has its history. Go to the next block.
- If it says **"not a git repository"**, first run:

  ```powershell
  git init -b main
  git add .
  git commit -m "AyurCare: full-stack Ayurvedic healthcare platform"
  ```

Then connect it to GitHub and push (use your URL):

```powershell
git remote add origin https://github.com/YOUR-USERNAME/ayurcare.git
git push -u origin main
```

The first push opens a browser window to sign in to GitHub. Approve it and the push finishes.

Refresh your GitHub page and the code and README with screenshots should be there. The **Actions** tab will show the tests running (green tick = passing).

### 4. Making changes later

```powershell
git add .
git commit -m "Describe what you changed"
git push
```

---

## Never commit secrets

The `.gitignore` already keeps `.env` files out of Git. If you add real passwords, API keys or SMTP details, put them in a `.env` file (copy from `.env.example`), never in the code.
