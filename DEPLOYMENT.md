# Deployment guide (Render + Vercel + Supabase)

You need free accounts on **GitHub**, **Render** and **Vercel**. Your Supabase database is already set up.

## 1. Push the project to GitHub
1. Create an empty **private** repository on github.com.
2. `create-next-app` made a separate Git repository inside `front-end`. Git can't push a repository inside another one,
   so remove that inner `.git` folder first (this only removes the frontend's local commit history, not your code):
```powershell
Remove-Item -Recurse -Force "C:\Users\manit\Desktop\Skill intelligent-syatem\front-end\.git"
```
3. In PowerShell:
```powershell
cd "C:\Users\manit\Desktop\Skill intelligent-syatem"
git init
git add .
git commit -m "Skill Intelligence System"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```
`.env`, `venv` and `node_modules` are excluded by the `.gitignore` files. Check that `back-end/.env` is **not** listed by `git status` before you push.

## 2. Backend on Render
1. Render → **New → Web Service** → connect the GitHub repo.
2. Settings:
   - Root directory: `back-end`
   - Runtime: Python 3
   - Build command: `pip install -r requirements.txt && pip install sentence-transformers`
     (on the free 512 MB plan, use `pip install -r requirements.txt` and set `DISABLE_SENTENCE_TRANSFORMERS=1`, because PyTorch may not fit in memory)
   - Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
3. Environment variables (copy the values from your local `back-end/.env`):
   - `DATABASE_URL`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`
   - `ALLOWED_ORIGINS` = your Vercel URL, e.g. `https://your-app.vercel.app`
   - `PYTHON_VERSION` = `3.12.8`
4. Deploy, then open `https://YOUR-SERVICE.onrender.com/api/health`.

> Use Supabase's **connection pooler** URL (port 6543) if Render cannot connect to the direct URL.

## 3. Frontend on Vercel
1. Vercel → **Add New → Project** → import the same repo.
2. Root directory: `front-end` (framework is detected as Next.js).
3. Environment variable: `NEXT_PUBLIC_API_URL` = `https://YOUR-SERVICE.onrender.com`
4. Deploy, then add the Vercel URL to `ALLOWED_ORIGINS` on Render and redeploy the backend.

## 4. After deployment
- Register on the live site, then make yourself admin from your PC (your local `.env` points at the same Supabase database):
  `python make_admin.py your@email.com`
- Free Render services sleep when idle; the first request after a pause can take ~30-60 seconds.
