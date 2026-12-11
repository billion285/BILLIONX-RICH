# ๐จ Setup Visualization & Architecture

## Local Development Architecture

```
โ”โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”
โ”                     DEVELOPMENT ENVIRONMENT                     โ”
โ”                                                                 โ”
โ”  โ”โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”              โ”โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”        โ”
โ”  โ”   Frontend       โ”              โ”   Backend        โ”        โ”
โ”  โ” React + Vite     โ”              โ” Express + Node   โ”        โ”
โ”  โ” Port: 5173       โ”  <โ”€โ”€APIโ”€โ”€>   โ” Port: 5000       โ”        โ”
โ”  โ”                  โ”              โ”                  โ”        โ”
โ”  โ” - Hot Reload     โ”              โ” - Auto Restart   โ”        โ”
โ”  โ” - Dev Tools      โ”              โ” - Debug Mode     โ”        โ”
โ”  โ””โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”ฌโ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”              โ””โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”ฌโ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”        โ”
โ”           โ”                                 โ”                   โ”
โ”           โ” Proxy /api                      โ” TypeScript        โ”
โ”           โ”         /ws                     โ” Compilation       โ”
โ”           โ”                                 โ”                   โ”
โ”           โ””โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”ฌโ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”                   โ”
โ”                             โ”                                   โ”
โ”           โ”โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ–ผโ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”                   โ”
โ”           โ”                                 โ”                   โ”
โ”           โ”      PostgreSQL Database        โ”                   โ”
โ”           โ”  Database: boss                 โ”                   โ”
โ”           โ”  User: postgres                 โ”                   โ”
โ”           โ”  Port: 5432                     โ”                   โ”
โ”           โ”                                 โ”                   โ”
โ”           โ” - Sessions Table                โ”                   โ”
โ”           โ” - User Data                     โ”                   โ”
โ”           โ” - Lottery Data                  โ”                   โ”
โ”           โ” - Bet Records                   โ”                   โ”
โ”           โ” - Results                       โ”                   โ”
โ”           โ”                                 โ”                   โ”
โ”           โ””โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”                   โ”
โ”                                                                 โ”
โ””โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”
```

## Setup Flow Diagram

```
START
  โ”
  โ”โ”€ Check Node.js โ”€โ”€> Install if needed
  โ”
  โ”โ”€ Check npm โ”€โ”€> Install if needed
  โ”
  โ”โ”€ Check PostgreSQL โ”€โ”€> Install & Create DB
  โ”                          CREATE DATABASE boss
  โ”
  โ”โ”€ npm install โ”€โ”€> Install all dependencies
  โ”                   (node_modules/)
  โ”
  โ”โ”€ npm run db:setup โ”€โ”€> Create schema
  โ”                        (migrations/)
  โ”
  โ”โ”€ npm run db:push โ”€โ”€> Apply to database
  โ”                       (Boss)
  โ”
  โ”โ”€ npm run db:seed โ”€โ”€> (Optional) Load data
  โ”
  โ”โ”€ npm run dev โ”€โ”€> Start Backend
  โ”  โ”              (localhost:5000)
  โ”  โ”
  โ”  โ”โ”€ Terminal 2: npm run dev:client
  โ”                   โ” Start Frontend
  โ”                   โ””โ”€> (localhost:5173)
  โ”
  โ””โ”€ Open http://localhost:5173 โ”€โ”€> SUCCESS! ๐

```

## Terminal Setup

```
โ”โ”€ Terminal 1 โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”    โ”โ”€ Terminal 2 โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”
โ”                               โ”    โ”                              โ”
โ” $ npm run dev                 โ”    โ” $ npm run dev:client         โ”
โ”                               โ”    โ”                              โ”
โ” Backend Server Ready          โ”    โ” Frontend Server Ready        โ”
โ” โ“ Express running             โ”    โ” โ“ Vite running               โ”
โ” โ“ API endpoints: :5000        โ”    โ” โ“ React app: :5173           โ”
โ” โ“ WebSocket: ws://localhost   โ”    โ” โ“ Hot reload enabled         โ”
โ” โ“ Database connected          โ”    โ” โ“ Proxy to backend           โ”
โ” โ“ Auto-restart on change      โ”    โ” โ“ Auto-reload on change      โ”
โ”                               โ”    โ”                              โ”
โ” Ready for development!        โ”    โ” Ready for development!       โ”
โ”                               โ”    โ”                              โ”
โ””โ”€ Keep Running โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”    โ””โ”€ Keep Running โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”
```

## File Structure

```
boss-main/
โ”
โ”โ”€โ”€ ๐“ Setup & Config Files
โ”   โ”โ”€โ”€ .env.local ............... Local environment config
โ”   โ”โ”€โ”€ .env ..................... Default environment config
โ”   โ”โ”€โ”€ package.json ............. Dependencies & scripts
โ”   โ”โ”€โ”€ tsconfig.json ............ TypeScript config
โ”   โ”โ”€โ”€ drizzle.config.ts ........ Database ORM config
โ”   โ”โ”€โ”€ vite.config.ts ........... Frontend build config
โ”   โ”โ”€โ”€ tailwind.config.ts ....... Styling config
โ”   โ””โ”€โ”€ postcss.config.js ........ CSS processor config
โ”
โ”โ”€โ”€ ๐“ client/ ................... Frontend (React + Vite)
โ”   โ”โ”€โ”€ index.html ............... Entry HTML
โ”   โ”โ”€โ”€ public/ .................. Static assets
โ”   โ””โ”€โ”€ src/
โ”       โ”โ”€โ”€ main.tsx ............. App entry
โ”       โ”โ”€โ”€ App.tsx .............. Main component
โ”       โ””โ”€โ”€ ...
โ”
โ”โ”€โ”€ ๐“ server/ ................... Backend (Express + TypeScript)
โ”   โ”โ”€โ”€ index.ts ................. Server entry point
โ”   โ”โ”€โ”€ db.ts .................... Database connection
โ”   โ”โ”€โ”€ routes.ts ................ API routes
โ”   โ”โ”€โ”€ socket.ts ................ Socket.IO setup
โ”   โ”โ”€โ”€ websocket.ts ............. WebSocket setup
โ”   โ”โ”€โ”€ services/ ................ Business logic
โ”   โ”โ”€โ”€ seed/ .................... Seed data
โ”   โ””โ”€โ”€ ...
โ”
โ”โ”€โ”€ ๐“ shared/ ................... Shared Code
โ”   โ”โ”€โ”€ schema.ts ................ Database schema (Drizzle)
โ”   โ””โ”€โ”€ ...
โ”
โ”โ”€โ”€ ๐“ migrations/ ............... Database Migrations
โ”   โ””โ”€โ”€ (Auto-generated by Drizzle)
โ”
โ”โ”€โ”€ ๐“ script/ ................... Build & Setup Scripts
โ”   โ”โ”€โ”€ build.ts ................. Production build
โ”   โ”โ”€โ”€ setup-database.ts ........ Database setup
โ”   โ””โ”€โ”€ ...
โ”
โ”โ”€โ”€ ๐“ Documentation Files
โ”   โ”โ”€โ”€ README.md ................ Project readme
โ”   โ”โ”€โ”€ QUICK_START.md ........... Quick reference
โ”   โ”โ”€โ”€ SETUP_LOCAL_WINDOWS.md ... Detailed setup (Thai)
โ”   โ”โ”€โ”€ PREREQ_CHECKLIST.md ...... Pre-installation
โ”   โ”โ”€โ”€ LOCAL_SETUP_SUMMARY.md ... Setup summary
โ”   โ”โ”€โ”€ COMMAND_REFERENCE.md ..... Command reference
โ”   โ””โ”€โ”€ This File
โ”
โ”โ”€โ”€ ๐”ง Scripts
โ”   โ”โ”€โ”€ setup-local.ps1 .......... Automated setup
โ”   โ””โ”€โ”€ start-dev.ps1 ............ Start servers
โ”
โ””โ”€โ”€ ๐“ debug/ .................... Debug utilities
    โ””โ”€โ”€ ...
```

## Database Schema Overview

```
PostgreSQL Database: boss
โ”
โ”โ”€โ”€ users ......................... User accounts
โ”   โ”โ”€โ”€ id
โ”   โ”โ”€โ”€ username
โ”   โ”โ”€โ”€ email
โ”   โ”โ”€โ”€ password (hashed)
โ”   โ”โ”€โ”€ role (admin, seller, buyer)
โ”   โ””โ”€โ”€ ...
โ”
โ”โ”€โ”€ sessions ...................... Express session storage
โ”   โ”โ”€โ”€ sid
โ”   โ”โ”€โ”€ sess
โ”   โ””โ”€โ”€ expire
โ”
โ”โ”€โ”€ bets .......................... Lottery bets
โ”   โ”โ”€โ”€ id
โ”   โ”โ”€โ”€ user_id
โ”   โ”โ”€โ”€ amount
โ”   โ”โ”€โ”€ numbers
โ”   โ””โ”€โ”€ ...
โ”
โ”โ”€โ”€ lottery_results ............... Lottery results
โ”   โ”โ”€โ”€ id
โ”   โ”โ”€โ”€ lottery_date
โ”   โ”โ”€โ”€ winning_numbers
โ”   โ””โ”€โ”€ ...
โ”
โ””โ”€โ”€ ... (other tables as per schema.ts)
```

## Development Workflow

```
Code Changes
    โ”
    โ”โ”€ Frontend (client/src/)
    โ”   โ””โ”€> Auto-reload via Vite
    โ”       (Instant in browser)
    โ”
    โ”โ”€ Backend (server/)
    โ”   โ””โ”€> Auto-restart via nodemon
    โ”       (Server restarts automatically)
    โ”
    โ”โ”€ Shared types (shared/)
    โ”   โ””โ”€> Both rebuild automatically
    โ”
    โ””โ”€> Database changes (shared/schema.ts)
        โ””โ”€> Run: npm run db:push
            (Apply migrations to database)
```

## Port Mapping

```
Service          Port    URL                    Purpose
โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
Frontend         5173    http://localhost:5173  React app
Backend API      5000    http://localhost:5000  Express API
WebSocket        5000    ws://localhost:5000    Real-time
Database         5432    localhost:5432         PostgreSQL
```

## Environment Configuration

```
.env.local (Local Development)
โ”
โ”โ”€ DATABASE_URL
โ”  โ””โ”€ postgresql://postgres@localhost:5432/boss
โ”
โ”โ”€ PORT
โ”  โ””โ”€ 5000
โ”
โ””โ”€ SESSION_SECRET
   โ””โ”€ thai-lottery-secret-key-change-in-production
```

---

**Diagram Version 1.0** | January 2026


