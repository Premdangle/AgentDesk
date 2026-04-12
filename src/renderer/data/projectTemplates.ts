export interface ProjectFeature {
  id: string
  label: string
  description: string
}

export interface ProjectTemplate {
  id: string
  name: string
  icon: string
  description: string
  category: 'frontend' | 'backend' | 'fullstack' | 'mobile' | 'cli' | 'desktop'
  features: ProjectFeature[]
  buildCmd: string
  testCmd?: string
  scaffoldPrompt: (projectName: string, selectedFeatures: string[]) => string
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'react-vite-ts',
    name: 'React + TypeScript',
    icon: '⚛️',
    description: 'Modern React app with Vite, TypeScript, and optional Tailwind',
    category: 'frontend',
    features: [
      { id: 'tailwind', label: 'Tailwind CSS', description: 'Utility-first CSS framework' },
      { id: 'router', label: 'React Router', description: 'Client-side routing (react-router-dom v6)' },
      { id: 'zustand', label: 'Zustand', description: 'Lightweight state management' },
      { id: 'vitest', label: 'Vitest', description: 'Fast unit testing framework' },
    ],
    buildCmd: 'npm install && npm run build',
    testCmd: 'npm test',
    scaffoldPrompt: (name, features) => `You are creating a complete, production-ready React TypeScript project called "${name}".

Create ALL of the following files with COMPLETE, working content:

1. package.json — name "${name}", scripts: dev, build, preview${features.includes('vitest') ? ', test' : ''}
   Dependencies: react@^18, react-dom@^18${features.includes('router') ? ', react-router-dom@^6' : ''}${features.includes('zustand') ? ', zustand' : ''}
   DevDependencies: typescript, vite@^5, @vitejs/plugin-react${features.includes('tailwind') ? ', tailwindcss, postcss, autoprefixer' : ''}${features.includes('vitest') ? ', vitest, @testing-library/react, @testing-library/jest-dom, jsdom' : ''}

2. vite.config.ts — with @vitejs/plugin-react${features.includes('vitest') ? ', test: { environment: "jsdom", setupFiles: ["./src/setupTests.ts"] }' : ''}

3. tsconfig.json — strict TypeScript config targeting ES2020

4. index.html — minimal HTML with id="root" div

5. src/main.tsx — ReactDOM.createRoot entry point

6. src/App.tsx — working app${features.includes('router') ? ' with BrowserRouter, Routes, Route for Home and About pages' : ' with a simple counter component'}

${features.includes('tailwind') ? `7. tailwind.config.js — content paths for src/**/*.{ts,tsx}
8. postcss.config.js — with tailwindcss and autoprefixer
9. src/index.css — @tailwind base/components/utilities` : '7. src/index.css — minimal reset styles'}

${features.includes('router') ? `${features.includes('tailwind') ? '10' : '8'}. src/pages/Home.tsx — Home page component
${features.includes('tailwind') ? '11' : '9'}. src/pages/About.tsx — About page component` : ''}

${features.includes('vitest') ? `${features.includes('router') && features.includes('tailwind') ? '12' : features.includes('router') || features.includes('tailwind') ? '10' : '8'}. src/setupTests.ts — vitest setup with @testing-library/jest-dom
${features.includes('router') && features.includes('tailwind') ? '13' : features.includes('router') || features.includes('tailwind') ? '11' : '9'}. src/App.test.tsx — basic render test for App` : ''}

Also create: .gitignore (node_modules, dist, .env)
And: README.md (title, setup instructions: npm install && npm run dev)

After creating all files, run: npm install && npm run build

If the build fails, read the exact error, fix the specific file causing the issue, and run the build again. Repeat until the build passes.`,
  },

  {
    id: 'python-fastapi',
    name: 'Python FastAPI',
    icon: '🐍',
    description: 'REST API with FastAPI, automatic OpenAPI docs, and optional database',
    category: 'backend',
    features: [
      { id: 'sqlalchemy', label: 'SQLAlchemy', description: 'SQL ORM with SQLite by default' },
      { id: 'auth', label: 'JWT Auth', description: 'Bearer token authentication with python-jose' },
      { id: 'docker', label: 'Docker', description: 'Dockerfile + docker-compose.yml' },
      { id: 'pytest', label: 'Pytest', description: 'Async test suite with httpx' },
    ],
    buildCmd: 'pip install -r requirements.txt && python -c "from app.main import app; print(\'OK\')"',
    testCmd: 'pytest',
    scaffoldPrompt: (name, features) => `You are creating a complete Python FastAPI project called "${name}".

Create ALL of the following files with COMPLETE, working content:

1. requirements.txt — fastapi>=0.115, uvicorn[standard]>=0.30, pydantic>=2.0${features.includes('sqlalchemy') ? ', sqlalchemy>=2.0, aiosqlite' : ''}${features.includes('auth') ? ', python-jose[cryptography], passlib[bcrypt]' : ''}${features.includes('pytest') ? ', pytest, pytest-asyncio, httpx' : ''}

2. app/__init__.py — empty

3. app/main.py — FastAPI app with CORS middleware, health endpoint GET /health, and router includes

4. app/routers/__init__.py — empty

5. app/routers/items.py — CRUD endpoints for a simple Item resource (GET /items, POST /items, GET /items/{id}, PUT /items/{id}, DELETE /items/{id})

6. app/models/__init__.py — empty

7. app/models/item.py — Pydantic schemas: ItemBase, ItemCreate, ItemResponse

${features.includes('sqlalchemy') ? `8. app/database.py — async SQLAlchemy engine, SessionLocal, Base, get_db dependency
9. app/models/db.py — SQLAlchemy ORM models` : '8. app/storage.py — in-memory dict store for items'}

${features.includes('auth') ? `9. app/auth.py — JWT token creation, verification, get_current_user dependency` : ''}

${features.includes('docker') ? `10. Dockerfile — Python 3.12 slim, pip install, CMD uvicorn
11. docker-compose.yml — service with port 8000` : ''}

${features.includes('pytest') ? `12. tests/__init__.py — empty
13. tests/test_items.py — async tests for CRUD endpoints using httpx.AsyncClient` : ''}

Also create: .gitignore (venv, __pycache__, .env, *.db)
And: README.md (title, setup: pip install -r requirements.txt && uvicorn app.main:app --reload)

After creating all files, verify: pip install -r requirements.txt && python -c "from app.main import app; print('FastAPI app loaded OK')"

If it fails, read the exact error and fix it. Repeat until it passes.`,
  },

  {
    id: 'nodejs-express',
    name: 'Node.js Express',
    icon: '🟩',
    description: 'REST API with Express.js, TypeScript, and optional Prisma ORM',
    category: 'backend',
    features: [
      { id: 'prisma', label: 'Prisma ORM', description: 'Type-safe database ORM with SQLite' },
      { id: 'auth', label: 'JWT Auth', description: 'Authentication with jsonwebtoken' },
      { id: 'docker', label: 'Docker', description: 'Dockerfile and docker-compose' },
      { id: 'jest', label: 'Jest Tests', description: 'Unit and integration tests' },
    ],
    buildCmd: 'npm install && npm run build',
    testCmd: 'npm test',
    scaffoldPrompt: (name, features) => `You are creating a complete Node.js Express TypeScript project called "${name}".

Create ALL of the following files with COMPLETE, working content:

1. package.json — name "${name}", scripts: dev (ts-node-dev), build (tsc), start (node dist/index.js)${features.includes('jest') ? ', test (jest)' : ''}
   Dependencies: express, cors, dotenv${features.includes('prisma') ? ', @prisma/client' : ''}${features.includes('auth') ? ', jsonwebtoken, bcryptjs' : ''}
   DevDependencies: typescript, ts-node-dev, @types/express, @types/node, @types/cors${features.includes('jest') ? ', jest, @types/jest, ts-jest, supertest, @types/supertest' : ''}${features.includes('prisma') ? ', prisma' : ''}${features.includes('auth') ? ', @types/jsonwebtoken, @types/bcryptjs' : ''}

2. tsconfig.json — target ES2020, outDir dist, rootDir src, strict true

3. src/index.ts — Express app setup, middleware, routes, listen on PORT env or 3000

4. src/routes/index.ts — combines all routers

5. src/routes/items.ts — CRUD routes for items resource

6. src/controllers/items.ts — request handlers with proper types

7. src/middleware/errorHandler.ts — global Express error handler

8. .env.example — PORT=3000, NODE_ENV=development${features.includes('auth') ? ', JWT_SECRET=your-secret-here' : ''}

${features.includes('prisma') ? `9. prisma/schema.prisma — generator client, datasource sqlite, Item model
10. src/lib/prisma.ts — PrismaClient singleton` : '9. src/lib/store.ts — in-memory Map store for items'}

${features.includes('jest') ? `10. jest.config.ts — ts-jest preset
11. src/__tests__/items.test.ts — supertest API tests` : ''}

Also create: .gitignore (node_modules, dist, .env, *.db)
And: README.md (title, setup instructions)

After creating all files, run: npm install && npm run build

Fix any errors and re-run until build passes.`,
  },

  {
    id: 'nextjs',
    name: 'Next.js App',
    icon: '▲',
    description: 'Full-stack Next.js 14+ with App Router and TypeScript',
    category: 'fullstack',
    features: [
      { id: 'tailwind', label: 'Tailwind CSS', description: 'Utility-first CSS framework' },
      { id: 'prisma', label: 'Prisma ORM', description: 'Database ORM with SQLite' },
      { id: 'auth', label: 'NextAuth.js', description: 'Authentication for Next.js' },
      { id: 'shadcn', label: 'shadcn/ui', description: 'Beautiful accessible components' },
    ],
    buildCmd: 'npm install && npm run build',
    scaffoldPrompt: (name, features) => `You are creating a complete Next.js 14 project called "${name}" using the App Router.

Create ALL of the following files with COMPLETE, working content:

1. package.json — name "${name}", next@^14, react@^18, react-dom@^18${features.includes('tailwind') ? ', tailwindcss, postcss, autoprefixer' : ''}${features.includes('prisma') ? ', @prisma/client, prisma' : ''}${features.includes('auth') ? ', next-auth' : ''}

2. next.config.ts — minimal Next.js config

3. tsconfig.json — Next.js TypeScript config with paths

4. app/layout.tsx — root layout with html/body tags${features.includes('tailwind') ? ', imports globals.css' : ''}

5. app/page.tsx — home page component with a working demo UI

6. app/globals.css — ${features.includes('tailwind') ? '@tailwind base/components/utilities' : 'minimal reset styles'}

${features.includes('tailwind') ? `7. tailwind.config.ts — content paths
8. postcss.config.js — tailwindcss and autoprefixer` : ''}

${features.includes('prisma') ? `9. prisma/schema.prisma — generator, datasource sqlite, example Post model
10. lib/prisma.ts — PrismaClient singleton` : ''}

${features.includes('auth') ? `11. app/api/auth/[...nextauth]/route.ts — NextAuth handler with GitHub provider placeholder` : ''}

Also create: .gitignore, .env.example, README.md

After creating all files, run: npm install && npm run build

Fix any build errors and re-run.`,
  },

  {
    id: 'cli-python',
    name: 'Python CLI Tool',
    icon: '🔧',
    description: 'Command-line tool with Click, rich output, and packaging',
    category: 'cli',
    features: [
      { id: 'rich', label: 'Rich Output', description: 'Beautiful terminal output with rich library' },
      { id: 'config', label: 'Config File', description: 'TOML/JSON config file support' },
      { id: 'docker', label: 'Docker', description: 'Containerized CLI tool' },
      { id: 'pytest', label: 'Pytest', description: 'Test suite for CLI commands' },
    ],
    buildCmd: 'pip install -e . && python -m pytest --co -q 2>/dev/null || python -c "import sys; sys.exit(0)"',
    testCmd: 'pytest',
    scaffoldPrompt: (name, features) => `You are creating a complete Python CLI tool project called "${name}".

Create ALL of the following files with COMPLETE, working content:

1. pyproject.toml — project name "${name}", version 0.1.0, dependencies: click>=${features.includes('rich') ? '8.0, rich>=13.0' : '8.0'}${features.includes('config') ? ', tomli>=2.0; python_version < "3.11"' : ''}
   [project.scripts] entry: ${name} = "${name.replace(/-/g, '_')}.cli:main"

2. ${name.replace(/-/g, '_')}/__init__.py — version = "0.1.0"

3. ${name.replace(/-/g, '_')}/cli.py — Click CLI with @click.group(), --version flag, and at least 2 subcommands (hello, info)

4. ${name.replace(/-/g, '_')}/commands/__init__.py — empty

5. ${name.replace(/-/g, '_')}/commands/hello.py — a hello command that greets the user${features.includes('rich') ? ' using rich.console.Console for output' : ''}

6. ${name.replace(/-/g, '_')}/commands/info.py — an info command showing app info${features.includes('rich') ? ' with a rich.table.Table' : ''}

${features.includes('config') ? `7. ${name.replace(/-/g, '_')}/config.py — load config from ~/.config/${name}/config.toml if exists` : ''}

${features.includes('pytest') ? `8. tests/__init__.py — empty
9. tests/test_cli.py — Click test runner tests for all commands using click.testing.CliRunner` : ''}

Also create: .gitignore (__pycache__, .eggs, dist, build, *.egg-info)
And: README.md (title, install: pip install -e ., usage examples)

After creating all files, verify: pip install -e . && ${name.replace(/-/g, '_')} --help

Fix any errors and re-run.`,
  },

  {
    id: 'electron-app',
    name: 'Electron App',
    icon: '⚡',
    description: 'Desktop application with Electron, React, and Vite',
    category: 'desktop',
    features: [
      { id: 'tailwind', label: 'Tailwind CSS', description: 'Utility-first CSS framework' },
      { id: 'sqlite', label: 'SQLite DB', description: 'Local database with better-sqlite3' },
      { id: 'updater', label: 'Auto Updater', description: 'electron-updater integration' },
    ],
    buildCmd: 'npm install && npm run build',
    scaffoldPrompt: (name, features) => `You are creating a complete Electron desktop application called "${name}" using electron-vite.

Create ALL of the following files with COMPLETE, working content:

1. package.json — name "${name}", scripts: dev (electron-vite dev), build (electron-vite build), dist (electron-builder)
   Dependencies: electron@^31${features.includes('sqlite') ? ', better-sqlite3' : ''}${features.includes('updater') ? ', electron-updater' : ''}
   DevDependencies: electron-vite, vite, react, react-dom, typescript, @vitejs/plugin-react${features.includes('tailwind') ? ', tailwindcss, postcss, autoprefixer' : ''}

2. electron.vite.config.ts — electron-vite config with React plugin

3. tsconfig.json — base tsconfig

4. tsconfig.node.json — for Electron main process

5. tsconfig.web.json — for renderer

6. src/main/index.ts — Electron main process: createWindow(), app ready/quit handlers

7. src/preload/index.ts — contextBridge exposing ipcRenderer.invoke to renderer

8. src/renderer/index.html — HTML entry with id="root"

9. src/renderer/src/main.tsx — ReactDOM.createRoot

10. src/renderer/src/App.tsx — simple React app with IPC demo

${features.includes('tailwind') ? `11. tailwind.config.js — content for renderer files
12. src/renderer/src/index.css — @tailwind directives` : '11. src/renderer/src/index.css — minimal styles'}

Also create: .gitignore (node_modules, dist, out), README.md

After creating all files, run: npm install && npm run build

Fix any errors and re-run until build passes.`,
  },
]
