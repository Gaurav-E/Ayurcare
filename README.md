# AyurCare

**A full-stack Ayurvedic healthcare platform with ML-based Prakriti (dosha) assessment.**

Patients take a 17-question assessment and a trained model estimates their Vata / Pitta / Kapha constitution. From there they get a personalised diet, yoga and lifestyle plan, can book Ayurvedic doctors, receive prescriptions, buy products and join a community. Doctors manage availability, consultations and prescriptions, and see each patient's dosha report. Admins run users, the shop, content, moderation and sales reports.

![CI](../../actions/workflows/ci.yml/badge.svg)

![Home](docs/screenshots/01-home.png)

## Tech stack

| Layer | Tech |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router, Recharts |
| API | Node.js, Express 5, TypeScript, Prisma ORM, PostgreSQL 16, Zod validation |
| ML service | Python, FastAPI, scikit-learn, pandas |
| Auth | JWT access tokens + rotating httpOnly refresh tokens, bcrypt, email OTP password reset, role-based access (Admin / Doctor / Patient) |
| Testing | Vitest + Supertest (API integration tests against Postgres), pytest (ML), Playwright (manual end-to-end runs) |
| DevOps | Docker, Docker Compose, Nginx, GitHub Actions CI |

## Architecture

```
            ┌──────────────┐   /api    ┌──────────────────┐   HTTP    ┌──────────────────┐
 Browser ──▶│  React SPA   │──────────▶│  Express API     │──────────▶│  FastAPI ML      │
            │  (Nginx)     │           │  auth, RBAC,     │           │  Prakriti model  │
            └──────────────┘           │  business logic  │           └──────────────────┘
                                       └────────┬─────────┘
                                                │ Prisma
                                       ┌────────▼─────────┐
                                       │   PostgreSQL     │
                                       └──────────────────┘
```

- The **ML service** is internal only. The API calls it with a shared key, stores every prediction, and returns it to the browser.
- The **API** is split into modules: `auth`, `doctors`, `appointments`, `assessments`, `reports`, `lifestyle`, `shop`, `community`, `feedback` and `admin`.
- Stock is reserved with conditional updates inside a transaction during checkout, so two buyers can't oversell the last item (covered by a concurrency test).

## Features

**Patients**
- Register / sign in, reset a forgotten password with a 6-digit emailed OTP, edit profile, change password
- **Prakriti assessment**: Prakriti type, model confidence, probability of each of the 7 types, and estimated V/P/K percentages
- Automatic diet (breakfast/lunch/dinner/snacks), yoga, daily-routine and remedy plan for their dosha, plus editable custom plans
- Search home remedies and matching products by ailment
- Browse verified doctors, book from real time slots, reschedule, cancel
- View and download prescriptions and reports
- Shop by category, dosha or ailment, then cart, checkout, payment (simulated gateway) and order tracking
- Community forum (posts, replies, likes), research articles and videos, feedback and doctor ratings

**Doctors**
- Create availability slots in bulk, see today's and upcoming consultations
- Write consultation notes, mark visits complete, upload prescriptions (PDF/image)
- View a patient's profile, **dosha report** and history (only for their own patients)
- Publish articles, blogs, videos and talks

**Admins**
- Dashboard with platform stats and the Prakriti mix of users
- Manage users, verify doctors, deactivate accounts
- Manage products, categories and stock; move orders through Paid → Shipped → Delivered with tracking numbers
- Sales report: revenue trend, top sellers, revenue by category, low-stock alerts
- Manage diet/yoga/lifestyle/remedy content, moderate the forum, review feedback
- See the ML model's training metrics and confusion matrix

All 30 functional requirements from the original SRS are implemented (FR1–FR30).

## The dosha model

The model was trained on synthetic data built from the original 17-trait sheet (`services/ml/data/trialdata1.xlsx`). Each synthetic person has a hidden V/P/K mix, answers are sampled from it with realistic noise, and labels come from the mix. Four classifiers were compared with 5-fold cross-validation:

| Metric (held-out test set) | Result |
| --- | --- |
| Accuracy over 7 Prakriti types | **76.9%** |
| Dominant dosha correct | **90.3%** |
| V/P/K percentage error | **±6.4 points** |

Details, the model comparison and the reasoning are in [services/ml/README.md](services/ml/README.md). The app also has a public "How the dosha model works" page with live metrics.

![Assessment result](docs/screenshots/04-result.png)

## Run it with Docker (easiest)

New to Docker or Git? Follow the step-by-step guide in [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md).

You only need [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running.

```bash
git clone <this repo>
cd ayurcare
docker compose up --build
```

The first build takes a few minutes. When the logs say `AyurCare API listening on :4000`, open **http://localhost:8080**.

The database is filled with demo data on first start. All demo accounts use the password **`Ayurcare@123`**:

| Role | Email |
| --- | --- |
| Patient | `patient@ayurcare.dev` |
| Doctor | `meera@ayurcare.dev` |
| Admin | `admin@ayurcare.dev` |

Useful commands:

```bash
docker compose up -d --build    # run in the background
docker compose logs -f api      # watch API logs (password-reset codes appear here when SMTP isn't set)
docker compose down             # stop
docker compose down -v          # stop and delete the database
```

Docker Compose uses development-only default secrets. For a real deployment, copy `.env.example` to `.env` and set your own values.

## Run it without Docker

Requirements: Node.js 20+, Python 3.11+, PostgreSQL 16.

```bash
# 1. Database
createuser -P ayurcare            # password: ayurcare
createdb -O ayurcare ayurcare

# 2. ML service  (terminal 1)
cd services/ml
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python -m training.train
uvicorn app.main:app --port 8000

# 3. API  (terminal 2, from the repo root)
npm install
cp apps/api/.env.example apps/api/.env               # then fill in the two JWT secrets
npm run db:deploy -w apps/api
npm run db:seed -w apps/api
npm run dev:api                                      # http://localhost:4000

# 4. Web  (terminal 3)
npm run dev:web                                      # http://localhost:5173
```

## Tests

```bash
npm test -w apps/api                 # 24 integration tests (needs a Postgres test DB, see apps/api/vitest.config.ts)
cd services/ml && python -m pytest   # ML service tests
```

GitHub Actions runs the API tests against Postgres, builds the web app and runs the ML tests on every push.

## Project structure

```
apps/
  api/            Express + Prisma API
    prisma/       schema, migrations, demo seed
    src/modules/  one router per feature area
    tests/        integration tests
  web/            React frontend
    src/pages/    patient, doctor, admin, shop and community pages
services/
  ml/             FastAPI service, dataset generator, training script, tests
docs/screenshots/
docker-compose.yml
```

## Screenshots

| | |
| --- | --- |
| ![Diet & yoga plan](docs/screenshots/05-wellness.png) | ![Shop](docs/screenshots/07-shop.png) |
| ![Doctor: consultation](docs/screenshots/13-doctor-appointment.png) | ![Doctor: patient dosha report](docs/screenshots/14-doctor-patient.png) |
| ![Admin dashboard](docs/screenshots/15-admin-dashboard.png) | ![Sales report](docs/screenshots/16-admin-sales.png) |

## Roadmap

- **Nadi Pariksha (pulse) analysis:** a wearable PPG/piezo pulse sensor (ESP32) streaming the waveform, with signal processing (filtering, peak detection, rate, HRV, morphology) feeding a Vikriti (current imbalance) model. Based on the literature review in the project report.
- Real payment gateway (Razorpay) and email/SMS notifications
- Hindi and Gujarati translations
- Mobile app

## Disclaimer

AyurCare gives general wellness guidance based on a statistical model. It is not a medical device and not a substitute for advice from a qualified practitioner.
