# Submittal Dashboard

A team web app for building construction submittal packages and the Autodesk Forma (ACC Build) submittal import file.

- **Company admins** keep the CSI spec section list, submittal types, the cost code to CSI map and cover page templates, and create projects.
- **Project admins** invite members, build the required submittal list (tick sections like the Submittal Log Generator V3, or upload a spreadsheet), load purchasing agent assignments, and download the Forma import file.
- **Members** drop in a vendor's files and get one PDF: filled cover page, everything converted and merged, saved to the project library.
- **Revisions:** uploading to a submittal that already has a package makes the next revision. Every page is compared with the prior revision; changed and new sheets get a red flag with "REV n" in the top-right corner, and the cover page gets a summary of what changed (written by Claude when an API key is set).

Tracking, review workflows and reporting stay in Forma.

## Try it (no IT needed)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mantolCPG/submittal-dashboard)

1. Click the button and sign in to Render with GitHub. Allow Render to see this repository.
2. Click **Apply**. Render creates a free database and the web service. The first build takes about 10 minutes.
3. Open the service URL. On the sign-in page, enter any email and choose a role (Company admin first, to set things up).

Free Render services sleep after 15 minutes idle (the first visit after that takes about a minute) and do not keep uploaded files across restarts, and the free database expires after 30 days. It is for trying the app, not for real project data.

**Install as a desktop app:** in Edge or Chrome, click **Install app** in the top bar (or the install icon in the address bar). Submittals then gets its own icon on the desktop and taskbar and opens in its own window. It is still the same website, so there is nothing to update on each computer.

To turn on Claude-written revision summaries, add `ANTHROPIC_API_KEY` in the service's Environment settings.

## How the pieces connect

| Upload | Where | Columns |
|---|---|---|
| CSI list | Company settings > CSI list | CSI Division / Category, Spec Section, Section Title, Scope Description (the V3 workbook works as is) |
| Cost code to CSI map | Company settings > Cost code map | Cost Code, CSI Code (a CSI cell may list several codes, or a prefix such as `09`) |
| Purchasing agents | Project > Purchasing agents | Cost Code, Description, Purchasing Agent, Email |
| Required submittals | Project > Required submittals | The 16 Forma columns (or a V3 workbook) |
| Cover page | Company settings > Cover pages | A fillable PDF; map each form field to an app value |

Every upload screen has a sample file. The **Manager** column in the Forma export is the purchasing agent's email, found through spec section > cost code > purchasing agent. A project admin can override it per row.

The Forma export uses the column order from the V3 "Autodesk Template" tab:
Spec Section #, Spec Section Name, Sub Spec Section, Title, Description, Submittal Type, Priority, Responsible Contractor, Submitter Due Date, Manager, Manager Due Date, Watchers, Required Date, Required Approval Date, Required on Job Site Date, Lead Time (Days).
Forma only accepts submittal types that exist in the Forma project (Submittals > Settings > Types); set the Forma name of each type under Company settings > Submittal types.

## Production on Azure with Microsoft 365 sign-in

1. **Register the app in Entra ID** (Azure portal > Microsoft Entra ID > App registrations > New registration).
   - Supported account types: this organization only.
   - Redirect URI (Web): `https://<your-app-host>/api/auth/callback/microsoft-entra-id`
   - Under Certificates & secrets, create a client secret.
   - Note the Application (client) ID and Directory (tenant) ID.
2. **Create Azure Database for PostgreSQL** (Flexible Server, smallest tier is enough).
3. **Create a Web App for Containers** (App Service, Linux) from this repository's `Dockerfile`, and mount an **Azure Files** share at `/app/storage` so packages persist.
4. Set these app settings:

| Setting | Value |
|---|---|
| `DATABASE_URL` | Postgres connection string (`?sslmode=require`) |
| `AUTH_SECRET` | a long random string (`npx auth secret`) |
| `AUTH_TRUST_HOST` | `true` |
| `AUTH_MICROSOFT_ENTRA_ID_ID` | client ID |
| `AUTH_MICROSOFT_ENTRA_ID_SECRET` | client secret |
| `AUTH_MICROSOFT_ENTRA_ID_ISSUER` | `https://login.microsoftonline.com/<tenant-id>/v2.0` |
| `AUTH_DEMO_MODE` | `0` |
| `COMPANY_ADMIN_EMAILS` | emails that are company admins on first sign-in |
| `COMPANY_NAME` | name for the cover page header |
| `ANTHROPIC_API_KEY` | optional, for revision summaries |
| `WEBSITES_PORT` | `10000` |

## Local development

Needs Node 22, PostgreSQL and LibreOffice (`soffice`) for Office files.

```bash
cp .env.example .env        # set DATABASE_URL and AUTH_SECRET
npm install
npx prisma migrate dev      # creates tables
npx prisma db seed          # loads the 295 CSI sections from V3 and six submittal types
npm run dev
```

## Code map

- `prisma/schema.prisma`: data model. `prisma/csi-seed.json`: CSI list from the V3 Master Spec Database.
- `src/lib/forma.ts`: Forma columns and the purchasing agent lookup.
- `src/lib/pdf.ts`: Office/image to PDF, text extraction, cover pages, revision flags.
- `src/lib/revisions.ts`: page comparison and the change summary.
- `src/lib/packages.ts`: builds a package from uploads.
- `src/lib/storage.ts`: file storage (local disk; swap for Azure Blob if preferred).
