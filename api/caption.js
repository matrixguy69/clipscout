export const config = {
  api: {
    bodyParser: { sizeLimit: '4mb' },
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST.' });
  }

  const { image } = req.body || {};
  if (!image || !image.startsWith('data:image')) {
    return res.status(400).json({ error: 'Missing image data URL.' });
  }

  const hfToken = process.env.HF_API_TOKEN;
  if (!hfToken) {
    return res.status(500).json({
      error: 'Server is missing HF_API_TOKEN. Add it in Vercel → Project → Settings → Environment Variables.'
    });
  }

  try {
    const base64 = image.split(',')[1];
    const binary = Buffer.from(base64, 'base64');

    const hfRes = await fetch(
      'https://api-inference.huggingface.co/models/Salesforce/blip-image-captioning-base',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hfToken}`,
          'Content-Type': 'application/octet-stream',
        },
        body: binary,
      }
    );

    const data = await hfRes.json();

    if (!hfRes.ok) {
      // Model may be "cold" and still loading on HF's free tier — surface that clearly.
      const message = data?.error || 'Hugging Face model request failed.';
      return res.status(hfRes.status).json({ error: message, estimated_time: data?.estimated_time });
    }

    const caption = Array.isArray(data) ? data[0]?.generated_text : data?.generated_text;
    if (!caption) {
      return res.status(502).json({ error: 'No caption returned from model.' });
    }

    return res.status(200).json({ caption });
  } catch (err) {
    return res.status(500).json({ error: 'Unexpected error contacting Hugging Face.' });
  }
}
