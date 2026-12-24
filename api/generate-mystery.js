module.exports = async function generateMystery(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Methode nicht erlaubt.' });
  }

  const { players } = request.body || {};
  const setting = typeof request.body?.setting === 'string' ? request.body.setting.trim() : '';
  if (!setting || setting.length > 80 || /[\u0000-\u001f\u007f]/.test(setting) || !Number.isInteger(players) || players < 4 || players > 10) {
    return response.status(400).json({ error: 'Gib einen Schauplatz mit höchstens 80 Zeichen ein und wähle 4–10 Spieler.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return response.status(503).json({ error: 'Die Erstellung des Kriminalfalls ist nicht konfiguriert.' });
  }

  const textField = { type: 'string' };
  const schema = {
    type: 'object',
    properties: {
      title: textField,
      victim: textField,
      atmosphere: textField,
      characters: {
        type: 'array',
        items: {
          type: 'object',
          properties: { occupation: textField, relationship: textField, motive: textField, secret: textField },
          required: ['occupation', 'relationship', 'motive', 'secret']
        }
      },
      scenes: { type: 'array', items: textField }
    },
    required: ['title', 'victim', 'atmosphere', 'characters', 'scenes']
  };

  try {
    const requestBody = JSON.stringify({
      contents: [{ parts: [{ text: `Erstelle eine lebendige, prägnante und nicht drastische Atmosphäre für einen fiktiven Kriminalfall auf einer Feier am Schauplatz ${JSON.stringify(setting)}. Schreibe alle Inhalte auf Deutsch. Gib genau ${players} unterschiedliche Figuren und genau 9 kurze Szenenbeschreibungen in der richtigen Reihenfolge zurück. Jede Figur hat einen Beruf, eine Beziehung zum Opfer, ein mögliches Motiv (einen Grund für Spannungen, kein Geständnis) und ein peinliches, nicht mit dem Mord zusammenhängendes Geheimnis. Die Szenenbeschreibungen dienen nur der Atmosphäre und enthalten keine Hinweise. Erfinde keine Verdächtigen, Mörder, Alibis, Tathergänge, Beweise, Zeitangaben oder Identitäten und beziehe dich nicht auf Aussehen oder Aufenthaltsort der Gäste. Alle Fakten zum Fall liefert die separate Beweislogik des Spiels. Titel und Opfer dürfen höchstens 50 Zeichen haben, Berufe höchstens 60 Zeichen und alle übrigen Felder höchstens 160 Zeichen.` }] }],
            generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema }
    });

          // Gemini often answers 503 under high demand, so retry briefly and then fall back to another model.
          const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
          const signal = AbortSignal.timeout(45000);
          let result;
          for (let attempt = 0; attempt < models.length; attempt++) {
            if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
            result = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${models[attempt]}:generateContent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
              body: requestBody,
              signal
            });
            if (result.ok || ![500, 503, 504].includes(result.status)) break;
            console.error(`Mystery generation attempt ${attempt + 1} failed with status ${result.status}.`);
          }
    if (!result.ok) {
      console.error(`Mystery generation failed with status ${result.status}.`);
      return response.status(502).json({ error: result.status === 429 ? 'Das Gemini-Anfragelimit wurde erreicht. Bitte versuche es später erneut.' : 'Der Kriminalfall konnte nicht erstellt werden. Bitte versuche es erneut.' });
    }

    const payload = await result.json();
    const text = payload.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
    const story = JSON.parse(text);
    const validText = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit && !/[\u0000-\u001f\u007f]/.test(value);
    if (!story || !validText(story.title, 50) || !validText(story.victim, 50) || !validText(story.atmosphere, 160) ||
        !Array.isArray(story.characters) || story.characters.length !== players ||
        !story.characters.every(character => character && validText(character.occupation, 60) && validText(character.relationship, 160) && validText(character.motive, 160) && validText(character.secret, 160)) ||
        !Array.isArray(story.scenes) || story.scenes.length !== 9 || !story.scenes.every(scene => validText(scene, 160))) {
      throw new Error('Invalid mystery story.');
    }
    return response.status(200).json(story);
  } catch (error) {
    console.error('Mystery generation failed:', error.name);
    return response.status(502).json({ error: 'Der Kriminalfall konnte nicht erstellt werden. Bitte versuche es erneut.' });
  }
};
