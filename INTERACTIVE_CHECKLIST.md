# ๐ฏ Interactive Setup Checklist

## Phase 1: Prerequisites โ๏ธ

### 1.1 System Check
- [ ] Windows 10/11 (64-bit)
- [ ] At least 4GB RAM available
- [ ] At least 2GB disk space free

### 1.2 Install PostgreSQL
```powershell
# Download: https://www.postgresql.org/download/windows/
# Version: 14+ (Recommended: 15 or latest)
```

**After Installation:**
- [ ] PostgreSQL installed
- [ ] Port 5432 open
- [ ] postgres user password set
- [ ] Verify: `psql --version`

### 1.3 Install Node.js
```powershell
# Download: https://nodejs.org/
# Version: 18+ (Recommended: LTS)
```

**After Installation:**
- [ ] Node.js installed
- [ ] Verify: `node -v` (should be 18+)
- [ ] Verify: `npm -v` (should be 8+)

---

## Phase 2: Database Setup ๐—๏ธ

### 2.1 Create Database
```powershell
psql -U postgres
```

In PostgreSQL shell:
```sql
CREATE DATABASE boss;
\q
```

**Verification:**
- [ ] Database created
- [ ] Can connect: `psql -U postgres -d Boss`

### 2.2 Verify Connection
```powershell
psql -U postgres -d Boss -c "SELECT 1;"
```

Expected output: `1` (one row showing "1")

- [ ] Connection successful

---

## Phase 3: Project Setup ๐“ฆ

### 3.1 Navigate to Project
```powershell
cd "C:\Users\YourUsername\Desktop\เนเธเธฅเนเธซเธงเธขเนเธซเธกเน\boss-main"
```

- [ ] Project directory found
- [ ] Files visible in PowerShell

### 3.2 Verify Configuration
```powershell
Get-Content .env.local
```

Should show:
```
DATABASE_URL=postgresql://postgres@localhost:5432/boss
SESSION_SECRET=thai-lottery-secret-key-change-in-production
PORT=5000
```

- [ ] `.env.local` exists
- [ ] DATABASE_URL correct
- [ ] PORT configured

### 3.3 Install Dependencies
```powershell
npm install
```

This will:
- [ ] Download all packages
- [ ] Create node_modules/
- [ ] Install completed successfully

**Time:** 2-5 minutes depending on internet

---

## Phase 4: Database Initialization ๐”ง

### 4.1 Create Schema
```powershell
npm run db:setup
```

- [ ] Command completed
- [ ] migrations/ folder created

### 4.2 Apply Migrations
```powershell
npm run db:push
```

- [ ] Schema applied to database
- [ ] Tables created in Boss database

### 4.3 Seed Data (Optional)
```powershell
npm run db:seed
```

- [ ] Initial data loaded
- [ ] (Optional - can skip)

---

## Phase 5: Development Start ๐€

### 5.1 Terminal 1: Start Backend
```powershell
npm run dev
```

**Look for:**
- โ“ "listening on port 5000"
- โ“ "Database connected"
- โ“ No errors in output

**Actions:**
- [ ] Terminal shows backend ready
- [ ] Keep this terminal open
- [ ] Don't close it while developing

### 5.2 Terminal 2: Start Frontend
Open NEW terminal window:
```powershell
cd "C:\Users\YourUsername\Desktop\เนเธเธฅเนเธซเธงเธขเนเธซเธกเน\boss-main"
npm run dev:client
```

**Look for:**
- โ“ "Local: http://localhost:5173/"
- โ“ No errors in output
- โ“ "VITE ready"

**Actions:**
- [ ] Terminal shows frontend ready
- [ ] Keep this terminal open
- [ ] Don't close it while developing

---

## Phase 6: Access Application ๐

### 6.1 Open Browser
```
http://localhost:5173
```

**Expected:**
- [ ] Application loads
- [ ] No connection errors
- [ ] Can see login/home page

### 6.2 Test Backend Connection
```
http://localhost:5000
```

**Expected:**
- [ ] Returns response (API ready)
- [ ] Or shows 404 (that's OK, server is working)

### 6.3 Create Account (If needed)
- [ ] Can register/login
- [ ] Redirects properly
- [ ] No database errors

---

## Phase 7: Verification โ…

### 7.1 Backend Check
In Terminal 1, verify:
- [ ] Server running on port 5000
- [ ] Database connected
- [ ] Auto-restart working (try editing server/index.ts)

### 7.2 Frontend Check
In Terminal 2, verify:
- [ ] Dev server running on 5173
- [ ] Hot reload working (edit client/src/App.tsx)
- [ ] Changes reflect instantly

### 7.3 Database Check
```powershell
# New terminal window
psql -U postgres -d Boss
```

List tables:
```sql
\dt
```

- [ ] See multiple tables (users, bets, etc.)
- [ ] Tables properly created

Exit:
```sql
\q
```

### 7.4 Type Check
```powershell
# In project directory
npm run check
```

- [ ] No TypeScript errors
- [ ] "No errors found" or similar

---

## Phase 8: Ready to Develop ๐

- [ ] Backend running (Terminal 1)
- [ ] Frontend running (Terminal 2)
- [ ] App accessible (localhost:5173)
- [ ] Database connected
- [ ] No errors in either terminal
- [ ] Can make code changes
- [ ] Changes auto-reload

---

## ๐จ Troubleshooting Checklist

### Backend Won't Start
- [ ] PostgreSQL running? โ’ `Get-Service | Where-Object {$_.Name -like '*postgres*'}`
- [ ] Port 5000 free? โ’ Change in `.env.local`
- [ ] Dependencies installed? โ’ `npm install`
- [ ] TypeScript errors? โ’ `npm run check`

### Frontend Won't Start
- [ ] Node.js installed? โ’ `node -v`
- [ ] Port 5173 free? โ’ Kill process or use different port
- [ ] Dependencies installed? โ’ `npm install`
- [ ] Clear cache: โ’ `npm cache clean --force`

### Database Won't Connect
- [ ] PostgreSQL running? โ’ `Get-Service | Where-Object {$_.Name -like '*postgres*'}`
- [ ] Database exists? โ’ `psql -U postgres -l | findstr "Boss"`
- [ ] URL correct in .env.local?
- [ ] postgres user exists? โ’ `psql -U postgres`

### Port Already in Use
```powershell
# Find process using port
Get-NetTCPConnection -LocalPort 5000

# Kill process (replace PID)
Stop-Process -Id 12345 -Force
```

---

## ๐“ Common Problems & Solutions

| Problem | Solution |
|---------|----------|
| `ECONNREFUSED 127.0.0.1:5432` | Start PostgreSQL: `Start-Service -Name postgresql-x64-15` |
| `database "boss" does not exist` | Create: `psql -U postgres -c "CREATE DATABASE boss;"` |
| `port 5000 already in use` | Edit `.env.local`: `PORT=5001` |
| `Module not found` | Run: `npm install` |
| `TypeScript errors` | Run: `npm run check` |
| `Hot reload not working` | Restart both terminals |
| `Blank page at localhost:5173` | Check browser console, check terminal errors |
| `API calls failing` | Verify backend running on port 5000 |

---

## ๐ฏ Quick Reference

```powershell
# Check everything
node -v && npm -v && psql --version

# Create database
psql -U postgres -c "CREATE DATABASE boss;"

# Install & setup
npm install && npm run db:setup && npm run db:push

# Start development (Terminal 1)
npm run dev

# Start frontend (Terminal 2)
npm run dev:client

# Access app
Start-Process "http://localhost:5173"
```

---

## โจ You're All Set!

Once all checks above are โ“ marked, you're ready to:

1. **Make Code Changes** in `client/src/` or `server/`
2. **See Changes Instantly** (hot reload for frontend, auto-restart for backend)
3. **Test Features** via http://localhost:5173
4. **Debug in Browser** using DevTools (F12)
5. **View Logs** in terminal windows
6. **Commit Changes** when ready

---

**Status:** โ… Ready for Development
**Database:** Boss (PostgreSQL)
**Backend:** localhost:5000
**Frontend:** localhost:5173

**Happy Coding! ๐€**


