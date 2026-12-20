# Pebble: real-time chat app
React Native (Expo), Node.js + Express, Socket.IO, MongoDB, JWT, Firebase Cloud Messaging.

Features: signup/login, one-to-one and group chat, history with pagination, online/last seen, typing,
sent/delivered/seen ticks, unread counts, user search, image sharing, dark mode, edit/delete message,
emoji picker, message search, add members, push notifications (Android).

Folders: `server/` (backend), `client/` (mobile app).

## 1. Install once
- Node.js LTS (nodejs.org), VS Code, Git
- MongoDB Community Server (keep "Install as a Service" ticked) and MongoDB Compass
- Expo Go on both phones

## 2. Database
MongoDB on your PC starts automatically. To check, open Compass and connect to `mongodb://127.0.0.1:27017`.
The `chatapp` database and its collections are created automatically when you register.

## 3. Server (terminal 1)
Unzip, open the `pebble` folder in VS Code, then Terminal > New Terminal:

    cd server
    copy .env.example .env        (Mac/Linux: cp .env.example .env)
    npm install
    npm run dev

Open `server/.env`: set JWT_SECRET to any long random text (20+ characters,
the server refuses to start with a short/placeholder secret). Keep PORT=5000.
Success looks like `Server on port 5000`. Leave this terminal running.

## 4. App (terminal 2)
No IP typing needed: in Expo Go the app finds your laptop's IP by itself
(phone and laptop must be on the same Wi-Fi). Only if that fails, set
`SERVER_URL` in `client/src/config.js` to `http://YOUR_IP:5000`
(find YOUR_IP with `ipconfig`, Mac: `ifconfig`).
1. Run:

       cd client
       npm install
       npx expo start -c

2. Scan the QR code with Expo Go on both phones (same Wi-Fi). Register two users and chat.

Check: open `http://YOUR_IP:5000` in the phone browser. It should say "Chat server running".

**Want it to work without your laptop?** See `DEPLOY_GUIDE.md` (free
MongoDB Atlas + Render, simple steps). Then paste the Render URL into
`SERVER_URL` in `client/src/config.js`.

## Using the new features
- Edit/delete: long-press your own message
- Emoji: smiley button beside the message box
- Search: magnifier at the top of a chat
- Members: tap the group name (only the admin, who created it, can add)

## 5. Push notifications (Firebase)
Expo Go cannot receive push, so this needs your own build.
1. console.firebase.google.com > Create project.
2. Add an Android app with package name `com.pebble.chat`. Download `google-services.json` into `client/`.
3. Project settings > Service accounts > Generate new private key. Save it as `server/serviceAccountKey.json`.
   This is secret: never upload it to GitHub.
4. Restart the server. It should print `Push notifications enabled`.
5. Build (needs a free expo.dev account):

       cd client
       npx eas-cli@latest login
       npx eas-cli@latest build --profile development --platform android

6. Install the APK from the build link on both phones, run `npx expo start --dev-client`, open the app.
7. Allow notifications, close the app on phone B, send a message from phone A.

## 6. GitHub
    git init
    git add .
    git commit -m "Pebble chat app"
    git branch -M main
    git remote add origin https://github.com/sanikamag2005/pebble-chat-app.git
    git push -u origin main

## 7. Deploy and final APK
Full simple guide: **`DEPLOY_GUIDE.md`**. Short version:
1. Push this folder to GitHub (it contains `render.yaml`).
2. MongoDB Atlas: free M0 cluster, database user, allow access from 0.0.0.0/0,
   copy the connection string, put the real password in and add `/chatapp` before the `?`.
3. Render: New > Blueprint > your repo. It reads `render.yaml` and asks for
   MONGO_URI and JWT_SECRET (FIREBASE_SERVICE_ACCOUNT only for push).
   Manual alternative: New > Web Service, Root Directory `server`,
   Build `npm install`, Start `npm start`, health check path `/health`.
4. Put the Render `https://...` URL in `SERVER_URL` in `client/src/config.js`.
   The final APK needs this https URL.
5. `npx eas-cli@latest build --profile preview --platform android`

Notes: the free Render server sleeps after ~15 min idle, so the first open
can take 30-60s. Its disk is temporary, so uploaded images vanish on restart
or redeploy (messages/accounts in Atlas stay). Use Cloudinary if photos must stay.

## Problems
| Problem | Fix |
|---|---|
| Cannot reach the server | Same Wi-Fi? Server terminal running? Allow Node.js through Windows Firewall. Online server: wait 1 min, it may be waking up |
| Mongo error | Start "MongoDB Server" in Windows Services |
| Expo Go says incompatible SDK | Update Expo Go, or use the development build (section 5) |
| Port already in use | Change PORT in `.env` and in `config.js` |
