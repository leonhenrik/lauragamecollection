module.exports = async function generateCategory(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  const category = typeof request.body?.category === 'string' ? request.body.category.trim() : '';
  if (!category || category.length > 80 || /[\u0000-\u001f\u007f]/.test(category)) {
    return response.status(400).json({ error: 'Enter a category name of up to 80 characters.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    console.error('GEMINI_API_KEY is not configured.');
    return response.status(503).json({ error: 'Category generation is not configured.' });
  }

  try {
    const geminiResponse = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Generate up to 50 distinct, concise entries for the Spy party game's category ${JSON.stringify(category)}. Only include real entries you are confident belong to this category. If there are fewer than 50, or you are unsure, return fewer rather than inventing entries or including unrelated items. Return an empty list if you cannot identify any valid entries. Return entries only, not descriptions.` }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: { type: 'array', items: { type: 'string' }, maxItems: 50 }
        }
      }),
      signal: AbortSignal.timeout(25000)
    });
    if (!geminiResponse.ok) {
      console.error(`Gemini category generation failed with status ${geminiResponse.status}.`);
      let error = 'Could not generate this category. Please try again.';
      if (geminiResponse.status === 401 || geminiResponse.status === 403) {
        error = 'Gemini rejected the API key or its access. Check GEMINI_API_KEY and its API access in Google AI Studio.';
      } else if (geminiResponse.status === 429) {
        error = 'Gemini is at its request or quota limit. Check your Gemini API quota and try again later.';
      } else if (geminiResponse.status >= 500) {
        error = 'Gemini is temporarily unavailable. Please try again later.';
      }
      return response.status(502).json({ error });
    }

    const result = await geminiResponse.json();
    const text = result.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
    const words = JSON.parse(text);
    if (!Array.isArray(words) || words.length > 50 || !words.every(word => typeof word === 'string' && word.trim() && word.trim().length <= 100)) {
      throw new Error('Gemini returned an invalid category list.');
    }
    if (words.length === 0) {
      return response.status(422).json({ error: 'No entries could be generated for this category. Try another category.' });
    }
    const trimmedWords = words.map(word => word.trim());
    if (new Set(trimmedWords.map(word => word.toLowerCase())).size !== trimmedWords.length) {
      throw new Error('Gemini returned duplicate entries.');
    }
    return response.status(200).json({ words: trimmedWords });
  } catch (error) {
    console.error('Gemini category generation failed:', error.name);
    return response.status(502).json({ error: 'Could not generate this category. Please try again.' });
  }
};
