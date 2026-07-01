# ClipScout

Upload a short video, get an AI-generated description + tags from a frame of it,
then search for similar clips on YouTube (real search results) plus one-click
search links for TikTok and Instagram (no free API exists for those, so these
open a pre-filled search on the platform itself).

Everything runs client-side except two tiny serverless functions that keep
your API keys hidden.

## What's free and what needs signup

| Feature | Service | Cost | Card required? |
|---|---|---|---|
| Frame extraction | Browser `<canvas>` | Free | No |
| Instant local tags | TensorFlow.js MobileNet | Free | No |
| AI caption of the frame | Hugging Face Inference API | Free tier | No |
| Real video search | YouTube Data API v3 | Free (quota/day) | No |
| TikTok / Instagram | Deep-link to their own search | Free | No |

No paid tier is used anywhere. You just need two free accounts.

## 1. Get a free YouTube Data API key

1. Go to https://console.cloud.google.com/
2. Create a new project (any name).
3. Go to **APIs & Services → Library**, search "YouTube Data API v3", click **Enable**.
4. Go to **APIs & Services → Credentials → Create Credentials → API key**.
5. Copy the key. This does not require entering a credit card.

Free quota: 10,000 units/day, a search costs ~100 units → ~100 searches/day.

## 2. Get a free Hugging Face token

1. Go to https://huggingface.co/join and make a free account (no card).
2. Go to https://huggingface.co/settings/tokens
3. Click **New token**, give it "Read" access, copy it.

Note: the free BLIP captioning model can be "cold" the first time you call it
(you'll see a "model is warming up" message) — just wait ~20s and try again.
It stays warm for a while after that.

## 3. Deploy

1. Push this whole folder to a new GitHub repo.
2. Go to https://vercel.com, click **New Project**, import that repo.
3. Before deploying (or right after, then redeploy), go to
   **Project → Settings → Environment Variables** and add:
   - `YOUTUBE_API_KEY` = the key from step 1
   - `HF_API_TOKEN` = the token from step 2
4. Deploy. Vercel auto-detects the `/api` folder as serverless functions —
   no build configuration needed.

## Local testing (optional)

```bash
npm i -g vercel
vercel dev
```
This runs the site + serverless functions locally with the same env vars
(create a `.env.local` file with the two keys above, or `vercel env pull`).

## Notes & honest limitations

- There is no public free (or even paid, for individuals) API that does
  general reverse-video search across Instagram/TikTok. Their search stays
  as a "open with your tags pre-filled" button.
- The AI caption and local tags describe the *frame*, not motion — for a
  moving action (like a dance move), the tags will reflect what's visible in
  that single frame, so editing the tags before searching helps a lot.
- Nothing is uploaded or stored anywhere except: the frame image sent to
  Hugging Face for captioning, and your tags sent to YouTube search.
