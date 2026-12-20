# Pebble server online chalao (free) — laptop band, phir bhi app chalega

Abhi server tumhare laptop par chalta hai, isliye phone aur laptop same Wi-Fi
par chahiye. Neeche wale steps se server internet par chala jayega. Phir app
kahin se bhi chalega — mobile data par bhi, laptop band ho tab bhi.

Teen hisse hain: **GitHub** (code rakho) → **MongoDB Atlas** (database, free)
→ **Render** (server, free). Total 20–30 minute lagega, pehli baar.

---

## Step 1: Code GitHub par dalo

1. github.com par login karo (tumhara username: **sanikamag2005**)
   → upar **+** dabao → **New repository**.
2. Repository name me likho: `pebble-chat-app`
   **Dhyan do:** "Add a README file" wala tick **mat** lagana — repo bilkul
   khali rakho. Phir **Create repository** dabao.
3. Laptop par `pebble` folder me terminal kholo aur ye chalao
   (ek-ek line, Enter dabate hue):

       git init
       git add .
       git commit -m "Pebble chat app"
       git branch -M main
       git remote add origin https://github.com/sanikamag2005/pebble-chat-app.git
       git push -u origin main

   Dhyan do: `.env` aur `serviceAccountKey.json` GitHub par **nahi** jane
   chahiye — `.gitignore` ye pehle se rokta hai.

## Step 2: Database banao (MongoDB Atlas, free)

1. mongodb.com/atlas par free account banao → **Create** → **M0 (Free)** chuno
   → region me Mumbai (`ap-south-1`) → **Create Deployment**.
2. Database user banane ko bolega: username `pebble` rakho, **Autogenerate**
   password dabao aur password **copy karke kahin likh lo**.
3. **Network Access** (left side) → **Add IP Address** → **Allow Access From
   Anywhere** (`0.0.0.0/0`) → Confirm.
   (Render ka IP fix nahi hota, isliye ye zaroori hai.)
4. **Database** → **Connect** → **Drivers** → connection string copy karo.
   Kuch aisa dikhega:

       mongodb+srv://pebble:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority

5. Usme 2 change karo:
   - `<password>` ki jagah Step 2.2 wala asli password.
   - `?` se pehle `/chatapp` jodo.
   Final string aisi hogi (ye tumhara **MONGO_URI** hai):

       mongodb+srv://pebble:TUMHARA_PASSWORD@cluster0.xxxxx.mongodb.net/chatapp?retryWrites=true&w=majority

## Step 3: Server online karo (Render, free)

1. render.com par GitHub se login karo.
2. **New** → **Blueprint** → apna `pebble-chat-app` repo chuno.
   (Repo me `render.yaml` file hai, Render use khud padh lega.)
3. Render 2 cheezein mangega:
   - **MONGO_URI** → Step 2 wali poori string paste karo.
   - **JWT_SECRET** → koi lambi random line likho, kam se kam 20 character,
     jaise `pebble-maza-2026-kolhapur-secret-98765`. Kisi ko mat batana.
   - FIREBASE_SERVICE_ACCOUNT khali chhod do (push notification baad me).
4. **Apply / Deploy** dabao aur 3–5 minute ruko.
5. Upar ek URL milega, jaise `https://pebble-server.onrender.com`.
   Use browser me kholo — **"Chat server running"** dikha to server live hai! 🎉

> Blueprint na mile to manual tareeka: **New → Web Service** → repo chuno →
> Root Directory: `server`, Build Command: `npm install`,
> Start Command: `npm start`, Plan: **Free** → Environment me
> MONGO_URI aur JWT_SECRET add karo → **Create Web Service**.

## Step 4: App ko online server se jodo

1. `client/src/config.js` kholo.
2. `SERVER_URL` me Render wala URL paste karo:

       export const SERVER_URL = 'https://pebble-server.onrender.com';

3. Bas. Ab `npx expo start` karke phone par chalao, ya APK banao.
   Ab phone ko laptop ke Wi-Fi ki zaroorat nahi — mobile data par bhi chalega.

## Step 5: Test karo

1. Do phone lo (ya ek phone + dost ka phone), dono par app kholo.
2. Dono alag-alag account se register karo, ek dusre ko search karke chat karo.
3. Ek phone ko mobile data par rakho, laptop band karke bhi check karo —
   message jana chahiye.

---

## Sach baatein (free plan ki limits)

- **Pehla open slow hoga:** free server 15 minute bina use ke so jata hai.
  Uske baad pehli baar kholne par **30–60 second** lag sakte hain. Ghabrana
  mat, app khula rakho — server jag jayega. Uske baad fast chalega.
- **Photos gayab ho sakti hain:** bheji hui photos server ki temporary disk
  par rehti hain. Server restart/redeploy hua to purani photos nahi dikhengi
  (messages aur accounts database me safe rahenge). Photos permanent karni
  hon to baad me Cloudinary jodna hoga.
- **Push notification** Expo Go me nahi aayegi; uske liye APK + Firebase
  chahiye (README ka Step 5). Chat bina iske bhi pura chalega.

## Kuch gadbad ho to

| Problem | Fix |
|---|---|
| Render deploy fail / "Mongo error" | MONGO_URI me password sahi hai? `/chatapp` joda? Atlas me 0.0.0.0/0 allow kiya? |
| "JWT_SECRET must be set..." error | Render → Environment me JWT_SECRET 20+ character ka rakho |
| App me "Cannot reach the server" | config.js me URL sahi paste hai? Browser me URL khul raha hai? 1 minute ruko (server jag raha hoga) |
| Register par error | Email pehle se registered ho sakta hai — login karke dekho |
