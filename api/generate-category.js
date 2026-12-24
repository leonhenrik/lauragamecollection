module.exports = async function generateCategory(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Methode nicht erlaubt.' });
  }

  const category = typeof request.body?.category === 'string' ? request.body.category.trim() : '';
  if (!category || category.length > 80 || /[\u0000-\u001f\u007f]/.test(category)) {
    return response.status(400).json({ error: 'Gib einen Kategorienamen mit höchstens 80 Zeichen ein.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    console.error('GEMINI_API_KEY is not configured.');
    return response.status(503).json({ error: 'Die Kategorieerstellung ist nicht konfiguriert.' });
  }

  try {
    const geminiResponse = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Erstelle bis zu 50 unterschiedliche, prägnante Begriffe für die Kategorie ${JSON.stringify(category)} im Partyspiel Der Spion. Gib alle Begriffe auf Deutsch aus. Nimm nur tatsächliche Begriffe auf, die sicher zu dieser Kategorie gehören. Wenn es weniger als 50 gibt oder du unsicher bist, gib lieber weniger zurück, statt Begriffe zu erfinden oder unpassende aufzunehmen. Gib eine leere Liste zurück, wenn du keine gültigen Begriffe kennst. Gib nur Begriffe zurück, keine Beschreibungen.` }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: { type: 'array', items: { type: 'string' }, maxItems: 50 }
        }
      }),
      signal: AbortSignal.timeout(25000)
    });
    if (!geminiResponse.ok) {
      console.error(`Gemini category generation failed with status ${geminiResponse.status}.`);
      let error = 'Diese Kategorie konnte nicht erstellt werden. Bitte versuche es erneut.';
      if (geminiResponse.status === 401 || geminiResponse.status === 403) {
        error = 'Gemini hat den API-Schlüssel oder den Zugriff abgelehnt. Prüfe GEMINI_API_KEY und den API-Zugriff in Google AI Studio.';
      } else if (geminiResponse.status === 429) {
        error = 'Das Gemini-Anfrage- oder Kontingentlimit wurde erreicht. Prüfe dein Gemini-API-Kontingent und versuche es später erneut.';
      } else if (geminiResponse.status >= 500) {
        error = 'Gemini ist vorübergehend nicht verfügbar. Bitte versuche es später erneut.';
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
      return response.status(422).json({ error: 'Für diese Kategorie konnten keine Begriffe erstellt werden. Versuche eine andere Kategorie.' });
    }
    const trimmedWords = words.map(word => word.trim());
    if (new Set(trimmedWords.map(word => word.toLowerCase())).size !== trimmedWords.length) {
      throw new Error('Gemini returned duplicate entries.');
    }
    return response.status(200).json({ words: trimmedWords });
  } catch (error) {
    console.error('Gemini category generation failed:', error.name);
    return response.status(502).json({ error: 'Diese Kategorie konnte nicht erstellt werden. Bitte versuche es erneut.' });
  }
};
