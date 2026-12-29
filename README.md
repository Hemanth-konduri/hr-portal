# HR Portal

[Open the live demo](https://hr-portal-wvzh.onrender.com/)

An HR workspace for two kinds of users. Employees can check in, request leave and find payslips. Managers can review attendance, approve requests and record performance reviews without switching between spreadsheets.

![Admin overview with attendance, leave and payroll summaries](docs/screenshots/hr-01-overview.webp)

## Explore the two roles

Open the [sign-in screen](https://hr-portal-wvzh.onrender.com/) and choose **Demo Admin** or **Demo Employee**. Use the demo accounts to explore the screens in read-only mode.

| Admin | Employee |
| --- | --- |
| Compare daily attendance and late arrivals | Review personal attendance and check-in history |
| Review requests and manage documents | Request leave and view payslips |
| Track reviews and share announcements | Read announcements and submit updates |

| Attendance trends | Performance reviews |
| --- | --- |
| ![Seven-day attendance comparison](docs/screenshots/hr-02-attendance.webp) | ![Example reviews and star ratings](docs/screenshots/hr-03-performance.webp) |

The three dashboard images are illustrative mockups populated with fictional data. The live demo may show fewer records.

<details>
<summary>View the sign-in screen</summary>

![Sign-in form with two demo roles](docs/screenshots/hr-04-login.webp)

</details>

## How it works

- [Web app](frontend-next) — Next.js, TypeScript, Tailwind CSS and Recharts render separate admin and employee dashboards.
- [API](backend) — Express handles authentication, attendance, documents and review workflows. MySQL stores application records.
- [Feature notes](PROJECT_SPEC.md) describe the intended workflows.

## Development

Use Node.js 22 and npm. A working backend requires a provisioned MySQL database. The database scripts, uploaded files and runtime credentials are private.

1. Copy [backend/.env.example](backend/.env.example) to `backend/.env` and supply your own settings.
2. In `backend`, run `npm ci` followed by `npm run dev`.
3. In `frontend-next`, set `NEXT_PUBLIC_API_URL` in `.env.local` to your API base URL, then run `npm ci` and `npm run dev`.
4. Open [localhost:3000](http://localhost:3000). Use `npm run build` in the frontend directory for a production build.

Keep real employee documents and credentials out of Git.
