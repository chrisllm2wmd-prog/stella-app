# Stella app: setup

There are two one-time jobs: **put the app online** so phones can install it, then **turn on family sharing**.

## 1. Put it online (free, GitHub Pages)
1. On github.com, create a new repository called `stella-app`. It must be **Public**, because free Pages needs that. Nothing personal is stored in the code.
2. Upload every file in this folder (drag them into "Add file → Upload files").
3. Go to Settings → Pages → Source: "Deploy from a branch", choose `main` and `/ (root)`, then Save.
4. After about a minute the app is at `https://<your-username>.github.io/stella-app/`

## 2. Install on each phone
- **Android (Chrome):** open the link, tap ⋮ and choose **Install app** (or "Add to Home screen").
- **iPhone (Safari):** open the link, tap Share and choose **Add to Home Screen**.

## 3. Family sharing (free Firebase, about 5 minutes, one person does this)
1. Go to https://console.firebase.google.com and click **Create a project**. Name it `stella`; Analytics can stay off.
2. Go to **Build → Firestore Database → Create database**. Pick a location near you and choose **production mode**.
3. On the **Rules** tab, replace everything with the rules below and click **Publish**:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{db}/documents {
       match /families/{family}/{document=**} {
         allow read, write: if true;
       }
     }
   }
   ```
   Anyone who knows your *family code* can read and write Stella's data, so make the code hard to guess, e.g. `stella-oak-7731`.
4. Go to Project settings (⚙️) → **Your apps** and click the **</>** web icon. Give it any nickname (no Hosting needed) and click **Register**.
5. Copy the `firebaseConfig = { ... }` block it shows.
6. In the Stella app, open **Setup**. Paste it in, type your family code, and tap **Connect**. The header changes to "Shared with family".
7. Tap **Share setup link** and send that link to the family (WhatsApp is fine). When they open it, their phone joins automatically. Each person then types their name in Setup.

## Weekly weigh-in reminder
On the **Weight** tab, tap **Add weekly reminder to calendar**. This adds a repeating Sunday 9am event to your phone's calendar. Each family member who wants the reminder does this on their own phone.

## Food maths
Daily kcal = 70 × weight^0.75 × lifestyle factor. Stella is an intact adult (14 months, not spayed), so the factor is ×1.8.
Grams = kcal ÷ (kcal per 100 g on the food bag) × 100.
**Change "kcal per 100 g" in the Food tab to match her actual food bag.** The default of 370 is a typical dry kibble.
