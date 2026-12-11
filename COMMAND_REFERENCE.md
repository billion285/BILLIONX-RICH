# ๐ฏ Command Reference Card

## ๐€ Start Development
```powershell
# Option 1: Backend only
npm run dev

# Option 2: Frontend only  
npm run dev:client

# Option 3: Both (2 terminals)
Terminal 1: npm run dev
Terminal 2: npm run dev:client
```

## ๐—๏ธ Database Commands
```powershell
npm run db:setup        # Create schema
npm run db:push         # Apply migrations
npm run db:seed         # Load initial data
npm run db:reset        # Full reset (setup + push + seed)
npm run db:sync:lotteries  # Sync lottery data
```

## ๐—๏ธ Build Commands
```powershell
npm run build           # Build for production
npm run check           # TypeScript check
npm run dev             # Start dev server
```

## ๐”— PostgreSQL
```powershell
# Connect to database
psql -U postgres -d Boss

# Create database
psql -U postgres -c "CREATE DATABASE boss;"

# List databases
psql -U postgres -l | findstr "Boss"

# List tables
psql -U postgres -d Boss -c "\dt"
```

## ๐“ Scripts
```powershell
# Automated setup
.\setup-local.ps1

# Quick start
.\start-dev.ps1
.\start-dev.ps1 -BackendOnly
.\start-dev.ps1 -FrontendOnly
```

## ๐“ Documentation
```powershell
# View guides
cat QUICK_START.md
cat SETUP_LOCAL_WINDOWS.md
cat PREREQ_CHECKLIST.md
cat LOCAL_SETUP_SUMMARY.md
```

## ๐” Port Configuration
```
Backend:   http://localhost:5000
Frontend:  http://localhost:5173
WebSocket: ws://localhost:5000
Database:  localhost:5432
```

## ๐“ Database Info
```
Name:     Boss
User:     postgres
Host:     localhost
Port:     5432
URL:      postgresql://postgres@localhost:5432/boss
```

## ๐ Troubleshooting
```powershell
# Clear cache
npm cache clean --force

# Reinstall dependencies
Remove-Item -Recurse -Force node_modules
npm install

# Check PostgreSQL
Get-Service | Where-Object {$_.Name -like '*postgres*'}

# Start PostgreSQL
Start-Service -Name postgresql-x64-15

# Type check
npm run check
```

## ๐” Environment Variables
File: `.env.local`
```env
DATABASE_URL=postgresql://postgres@localhost:5432/boss
SESSION_SECRET=thai-lottery-secret-key-change-in-production
PORT=5000
```

## ๐“ Project Structure
```
project/
โ”โ”€โ”€ client/           # Frontend
โ”โ”€โ”€ server/           # Backend  
โ”โ”€โ”€ shared/           # Types & Schema
โ”โ”€โ”€ migrations/       # DB Migrations
โ”โ”€โ”€ .env.local        # Config
โ”โ”€โ”€ package.json
โ”โ”€โ”€ vite.config.ts
โ”โ”€โ”€ drizzle.config.ts
โ””โ”€โ”€ tsconfig.json
```

---

**Quick Reference v1.0** | Created: Jan 2026


