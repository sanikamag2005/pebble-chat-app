# Kya fix hua (bug-fix round)

Harshad, tumhara app pehle se achha bana tha. Neeche wali problems mili aur
fix kar di. Koi naya feature nahi joda, design same hai.

## Server online chalane ke liye (sabse bada change)
- Server ab Render jaise online host ke liye ready hai: `PORT`, `MONGO_URI`,
  `JWT_SECRET` environment se leta hai, `/health` endpoint hai.
- `render.yaml` file jodi — Render khud settings padh lega.
- `DEPLOY_GUIDE.md` joda — simple steps me Atlas + Render setup.
- App me ab IP type nahi karna: `client/src/config.js` me sirf ek jagah
  `SERVER_URL` hai. Khali chhodo to Expo Go me laptop ka IP khud pakad lega.

## Security fixes
- **Typing leak:** jo banda chat ka member nahi tha, woh bhi kisi chat me
  "typing..." bhej sakta tha. Ab sirf member bhej sakta hai.
- **File upload:** pehle koi bhi file (HTML, script, kuch bhi) photo ke naam
  par upload ho sakti thi. Ab sirf asli image chalegi — file ke andar ke
  bytes bhi check hote hain, naam se dhokha nahi chalega.
- **Photo delete:** message delete karne par photo file server par reh jati
  thi aur purane link se khul jati thi. Ab file bhi delete hoti hai.
- **Galat data = crash:** khali/galat type ka data bhejne par server crash ho
  sakta tha (jaise message me number, ya bina data ke event). Ab server
  sambhal leta hai, crash nahi hota.
- **Ghost members:** group/direct chat me aise user add ho sakte the jo exist
  hi nahi karte. Ab pehle check hota hai.
- **JWT_SECRET:** agar secret set nahi ya chhota hai to server ab shuru me hi
  saaf error dekar rukta hai, beech me crash nahi hota.
- Message me sirf wahi photo lag sakti hai jo is server par upload hui ho —
  bahar ka koi bhi link nahi.

## App (phone) fixes
- **Token expire (7 din):** pehle login expire hone par app atka rehta tha —
  na chat khulti, na login screen aati. Ab khud logout hokar login screen
  par aa jata hai.
- **Offline message:** net band ho to message "bhej diya" jaisa lagta tha par
  jata nahi tha. Ab saaf message aata hai "Not connected".
- **Purane messages gayab:** ek hi pal (millisecond) me aaye messages
  upar scroll karne par skip ho jate the. Ab nahi honge.
- **Naya message gayab:** chat khulte hi aaya message kabhi-kabhi list se
  udd jata tha. Ab merge hota hai.
- **Unread galat clear:** messages load fail ho jaye tab bhi unread count
  zero ho jata tha. Ab sirf load hone par hota hai, aur error + retry dikhta hai.
- **Typing atka rehna:** "typing..." kabhi-kabhi hamesha dikhta rehta tha.
  Ab 3 second me khud hat jata hai. Typing event bhi ab har key par nahi,
  2 second me ek baar jata hai.
- **Search race:** tez type karne par purana search result naye par aa jata
  tha (New Chat screen). Fix ho gaya.
- **Double-tap:** chat/group do baar ban sakta tha double tap se. Roka gaya.
- Server band ho to "No chats yet" ki jagah asli error + retry dikhta hai.
- Request hamesha ke liye atakti nahi — 30 second me timeout ho jata hai.

## Chhote fixes
- Email ke aage-peeche space ho to login fail hota tha — ab trim hota hai.
- Ek hi email se do baar register ek saath ho to 500 error ki jagah saaf
  "Email already registered" aata hai.
- Dono log ek saath pehli baar chat kholein to do alag chat ban sakti thi —
  ab ek hi banegi.
- Badi photo (5 MB se zyada) par saaf error milta hai.
- Group ka naam / message ki length par limit lagi (bahut lamba data rokne ke liye).
