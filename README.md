# RoadResolve AI

**Team NeuroNova | OpenVerse '26**

Explore the complete implementation on the [deployment branch](https://github.com/kamanaswetha/RoadResolve-AI/tree/deployment).

When several people report the same pothole, a maintenance team needs to know which complaints might refer to one repair. Residents also need a way to check what happened after they submitted a photo. We built RoadResolve to connect those two parts of the process.

## Try the workflow

1. **Report damage.** Upload a JPG, PNG, or WebP photograph up to 5 MB. Select **Analyse Road Damage** to see highlighted regions and confidence scores. Confirm or correct the category and choose severity separately.
2. **Mark the location.** Search for a place, use GPS, or drag the pin. You can submit an address alone, but only reports with coordinates appear on the map.
3. **Check nearby reports.** RoadResolve compares the selected damage category with reports within 50 metres by default. Review the photo, distance, and status. You can cancel or continue if the damage is a separate issue. A resolved report nearby may indicate recurring damage.
4. **Review and prioritise.** An administrator signs in, reviews the queue, and updates the repair status. Citizens can check the report details and map without an account.

### Repair stages

`Pending → Under Review → In Progress → Resolved`

A resolved status records an administrator's update. Independent verification of the physical repair is outside the current prototype.

## How the AI works

Sparrow runs on the CPU through ONNX Runtime. It recognises potholes (`D40`) and longitudinal, transverse, and alligator cracks (`D00`, `D10`, and `D20`). Uneven roads and other damage types can be selected manually.

The first pass uses a confidence threshold of `0.25`. If it finds no qualifying regions, a second pass fits the photo into a smaller area of the model input at `0.65×` scale. This pass accepts only pothole detections scoring at least `0.55`. Any successful first pass is preserved.

In our eight-image development check, the second pass recovered a water-filled pothole that the first pass missed. A GPS-stamped pothole was still missed and a debris-filled pothole was classified as a crack. This small set helped us tune the fallback and cannot establish accuracy on unseen roads.

The report stores the category the citizen submits. Detection boxes and scores appear during submission only. Confidence describes the prediction, while severity reflects the reporter's assessment.

## Architecture

```mermaid
flowchart TD
    Citizen[Citizen portal] --> API[FastAPI]
    Admin[Admin dashboard] --> Auth[Admin sign-in]
    Auth --> API
    API --> Model[Sparrow ONNX]
    API --> DB[(PostgreSQL)]
    API --> Images[Local files or Supabase Storage]
    Citizen --> Map[Leaflet map]
    Map --> OSM[OpenStreetMap and Nominatim]
```

The frontend uses React, TypeScript, and Vite. FastAPI handles image validation, inference, duplicate checks, and repair updates. SQLAlchemy stores reports and revoked admin tokens in PostgreSQL. The browser holds the admin token in memory, so refreshing requires another sign-in.

## Run locally

Use Git, Python 3.13, PostgreSQL, and Node.js with npm. The commands below use Windows PowerShell. Create an empty PostgreSQL database named `roadresolve` first.

### Backend

```powershell
git clone --branch deployment https://github.com/kamanaswetha/RoadResolve-AI.git
Set-Location RoadResolve-AI\backend
py -3.13 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe scripts\fetch_sparrow_model.py
Copy-Item .env.example .env -NoClobber
```

Edit the local `backend/.env` file. Keep credentials out of Git and frontend variables.

| Setting | Value or purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection URI for the empty database |
| `CORS_ORIGINS` | `http://localhost:5173` for local development |
| `STORAGE_BACKEND` | `local` for development or `supabase` for cloud storage |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_BUCKET` | Required in Supabase mode. Use a private bucket such as `road-damage-images` |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` | Administrator username and bcrypt password hash |
| `ADMIN_JWT_SECRET` | A separate random signing secret of at least 32 bytes |
| `ADMIN_TOKEN_EXPIRE_MINUTES` | Defaults to `60` |

For admin access, generate the hash and signing secret in a private terminal. Copy the two output values into the corresponding backend settings and keep them private.

```powershell
.\venv\Scripts\python.exe -c "import bcrypt,getpass; print(bcrypt.hashpw(getpass.getpass('Admin password: ').encode(),bcrypt.gensalt()).decode())"
.\venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

Start the API from the `backend` directory. Startup creates missing application tables.

```powershell
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
```

### Frontend

Open another PowerShell terminal at the cloned repository root.

```powershell
Set-Location roadresolve-frontend
npm.cmd ci
$env:VITE_API_BASE_URL="http://127.0.0.1:8001/api/v1"
npm.cmd run dev
```

Open RoadResolve locally at `http://localhost:5173`. Check API health (`http://127.0.0.1:8001/health`) and model readiness (`http://127.0.0.1:8001/api/v1/detection/status`) separately.

## Verification

The team ran 33 backend tests successfully with an isolated database, mocked Supabase Storage requests, and a checksum-verified model. Frontend lint and production build passed. We also tested a local report through submission, duplicate warning, repair status changes, and the resolved map marker.

To repeat the checks, use an isolated test database and test-only admin credentials. Run the first command from the repository root and the remaining commands in the frontend folder.

```powershell
.\backend\venv\Scripts\python.exe -m unittest discover -s backend\tests -v
Set-Location roadresolve-frontend
npm.cmd run lint
npm.cmd run build
```

## Deployment configuration

| Service | Settings |
| --- | --- |
| **Render** | Branch `deployment`, root `backend`, build `bash build.sh`, start `uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1` |
| **Supabase** | PostgreSQL session pooler with TLS and a private image bucket. Set the database and storage credentials on the backend only |
| **Vercel** | Branch `deployment`, root `roadresolve-frontend`, build `npm run build`, output `dist`. Set `VITE_API_BASE_URL` to the public backend URL ending in `/api/v1` |

Set the backend's `CORS_ORIGINS` to the deployed frontend origin. Verify a report and its photograph still load after a backend restart. The local test suite does not verify live cloud connectivity.

## Acknowledgements

- [Solenvo/sparrow-rdd2022](https://huggingface.co/Solenvo/sparrow-rdd2022) provides the detection model. The build script downloads and verifies the model file.
- [Leaflet](https://leafletjs.com/), [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, and [Nominatim](https://nominatim.org/) support mapping and location search.
