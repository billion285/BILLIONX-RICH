# เธ•เธฑเนเธเธเนเธฒเนเธเธฃเน€เธเธ Local Windows

## เธเนเธญเธกเธนเธฅเธเธฒเธเธเนเธญเธกเธนเธฅ
- **เธเธทเนเธญเธเธฒเธเธเนเธญเธกเธนเธฅ**: `Boss`
- **User**: `postgres`
- **Host**: `localhost`
- **Port**: `5432`
- **Connection String**: `postgresql://postgres@localhost:5432/boss`

## เธเธฑเนเธเธ•เธญเธเธเธฒเธฃเธ•เธฑเนเธเธเนเธฒ

### 1. เธ•เธดเธ”เธ•เธฑเนเธ PostgreSQL
เธ”เธฒเธงเธเนเนเธซเธฅเธ”เนเธฅเธฐเธ•เธดเธ”เธ•เธฑเนเธ PostgreSQL เธชเธณเธซเธฃเธฑเธ Windows:
- เนเธเธ—เธตเน https://www.postgresql.org/download/windows/
- เธ•เธดเธ”เธ•เธฑเนเธเน€เธงเธญเธฃเนเธเธฑเธ 14 เธเธถเนเธเนเธ
- เธ•เธฑเนเธเธเนเธฒ password เธชเธณเธซเธฃเธฑเธ `postgres` user
- เน€เธฅเธทเธญเธ port `5432` (default)

### 2. เธชเธฃเนเธฒเธเธเธฒเธเธเนเธญเธกเธนเธฅ
เน€เธเธดเธ” PowerShell เนเธฅเธฐเน€เธเธทเนเธญเธกเธ•เนเธญ PostgreSQL:

```powershell
psql -U postgres
```

เธเธฒเธเธเธฑเนเธเธฃเธฑเธ SQL commands:
```sql
CREATE DATABASE boss;
\q
```

### 3. เธ•เธดเธ”เธ•เธฑเนเธ Dependencies
```powershell
npm install
```

### 4. เธ•เธฑเนเธเธเนเธฒ Environment Variables
เนเธเธฅเน `.env.local` เธกเธตเธเธฒเธฃเธ•เธฑเนเธเธเนเธฒเธชเธณเธซเธฃเธฑเธ local เธ—เธฑเนเธเธซเธกเธ”:
```env
DATABASE_URL=postgresql://postgres@localhost:5432/boss
SESSION_SECRET=thai-lottery-secret-key-change-in-production
PORT=5000
```

### 5. เธชเธฃเนเธฒเธ Database Schema
```powershell
npm run db:setup
```

### 6. Push Schema เนเธ Database
```powershell
npm run db:push
```

### 7. Seed Initial Data (Optional)
```powershell
npm run db:seed
```

## เน€เธฃเธดเนเธกเธ•เนเธเนเธเนเธเธฒเธ

### เน€เธ—เธญเธฃเนเธกเธดเธเธฑเธฅ 1: Backend Server
```powershell
npm run dev
```
- Server เธเธฐเธฃเธฑเธ: `http://localhost:5000`
- API เธเธฐเธเธฃเนเธญเธกเนเธเนเธเธฒเธ

### เน€เธ—เธญเธฃเนเธกเธดเธเธฑเธฅ 2: Frontend (Vite)
```powershell
npm run dev:client
```
- Frontend เธเธฐเธฃเธฑเธ: `http://localhost:5173`
- Proxy API เนเธเธ—เธตเน Backend

## เธชเธณเธเธฑเธ
- **Backend + Frontend เธซเธฃเธทเธญ**
  - Terminal 1: `npm run dev` (Backend)
  - Terminal 2: `npm run dev:client` (Frontend)
  
- **เน€เธเธตเธขเธ Backend เน€เธ”เธตเธขเธง**
  ```powershell
  npm run dev
  ```

## Troubleshooting

### PostgreSQL Connection Error
```
Error: connect ECONNREFUSED 127.0.0.1:5432
```
**เธงเธดเธเธตเนเธเน**: เธ•เธฃเธงเธเธชเธญเธเธงเนเธฒ PostgreSQL service เธ—เธณเธเธฒเธ
```powershell
# เธ•เธฃเธงเธเธชเธญเธ services
Get-Service | Where-Object {$_.Name -like '*postgres*'}

# เธ–เนเธฒเธซเธขเธธเธ” เนเธซเนเน€เธฃเธดเนเธกเธ”เนเธงเธข
Start-Service -Name postgresql-x64-14
```

### Database เนเธกเนเธกเธต
```
error: database "boss" does not exist
```
**เธงเธดเธเธตเนเธเน**: เธชเธฃเนเธฒเธเธเธฒเธเธเนเธญเธกเธนเธฅ
```powershell
psql -U postgres -c "CREATE DATABASE boss;"
```

### Port 5000 เนเธเนเธเธฒเธ
เนเธเนเนเธเนเธ `.env.local`:
```env
PORT=5001
```

## Docker Option (Optional)
เธ–เนเธฒเธ•เนเธญเธเธเธฒเธฃเนเธเน Docker เธชเธณเธซเธฃเธฑเธ PostgreSQL:

```powershell
docker run --name postgres-Boss `
  -e POSTGRES_PASSWORD=postgres `
  -e POSTGRES_DB=Boss `
  -p 5432:5432 `
  -d postgres:15
```

## Scripts เธ—เธตเนเธกเธตเธเธฃเธฐเนเธขเธเธเน
```bash
npm run dev                    # Start backend
npm run dev:client             # Start frontend
npm run build                  # Build production
npm run check                  # Type check
npm run db:setup               # Setup database
npm run db:push                # Push schema
npm run db:seed                # Seed data
npm run db:reset               # Reset all (setup + push + seed)
npm run db:sync:lotteries      # Sync lotteries
```

## เธซเธฅเธฑเธเธเธฒเธเธ•เธฑเนเธเธเนเธฒ
1. เน€เธเธดเธ” http://localhost:5173
2. เธชเธฃเนเธฒเธ admin account เธซเธฃเธทเธญ login
3. เน€เธฃเธดเนเธกเนเธเนเธฃเธฐเธเธเธซเธงเธข

---
**เธชเธ–เธฒเธเธฐ**: เนเธเธฃเน€เธเธเธเธฃเนเธญเธกเธฃเธฑเธ Local โ“


