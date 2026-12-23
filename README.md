# AegisLab Digital Library Computer Scheduling System (CS 2010)

Shaggar Institute of Technology (SIT) — Object-Oriented Programming Group Project.

## Team Members
- Solomon Wondimu (SIT-ST-2029-00141)
- Fedesa Tamirat (SIT-ST-2029-00146)
- Fraol Girma (SIT-ST-2029-00050)
- Yosef Mekonnen (SIT-ST-2029-00172)
- Sultan Muhammad (SIT-ST-2029-00095)

## Architecture Note
- **Java Backend & Tests (`src/`, `test/`, `data/`):** Core OOP domain models, scheduling policies, file persistence, and `TestRunner`.
- **Web Frontend (`LIBRARY-SCHEDULER-WEB/`):** React 19 + Vite UI with SIT branding; currently runs on client-side state/mock data for interactive demos and analytics.

## Run Java Tests
```powershell
New-Item -ItemType Directory -Force -Path out,data | Out-Null
javac -encoding UTF-8 -d out (Get-ChildItem -Path src,test -Filter *.java -Recurse | ForEach-Object FullName)
java -cp out test.TestRunner