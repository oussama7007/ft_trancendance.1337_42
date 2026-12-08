FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

EXPOSE 5173

CMD ["sh", "-c", "npm run build && npx vite preview --host --port 5173"]


# Dockerfile
#    │
#    ├── FROM       → Node 20
#    ├── WORKDIR    → /app
#    ├── COPY       → package.json
#    ├── RUN        → npm install
#    ├── COPY       → code dyal React
#    ├── EXPOSE     → port 5173
#    └── CMD        → chghal Vite