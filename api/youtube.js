export default async function handler(req, res) {
  const { q, duration } = req.query;

  if (!q || !q.trim()) {
    return res.status(400).json({ error: 'Missing search query.' });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Server is missing YOUTUBE_API_KEY. Add it in Vercel → Project → Settings → Environment Variables.'
    });
  }

  const validDurations = ['short', 'medium', 'long', 'any'];
  const videoDuration = validDurations.includes(duration) ? duration : 'any';

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    maxResults: '24',
    q,
    key: apiKey,
  });
  if (videoDuration !== 'any') params.set('videoDuration', videoDuration);

  try {
    const ytRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
    const data = await ytRes.json();

    if (!ytRes.ok) {
      const message = data?.error?.message || 'YouTube API request failed.';
      return res.status(ytRes.status).json({ error: message });
    }

    const items = (data.items || [])
      .filter(item => item.id && item.id.videoId)
      .map(item => ({
        id: item.id.videoId,
        title: item.snippet.title,
        channelTitle: item.snippet.channelTitle,
        thumbnail: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url,
        publishedAt: item.snippet.publishedAt,
      }));

    return res.status(200).json({ items });
  } catch (err) {
    return res.status(500).json({ error: 'Unexpected error contacting YouTube.' });
  }
}
