module.exports = async function generateMystery(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  const { players } = request.body || {};
  const setting = typeof request.body?.setting === 'string' ? request.body.setting.trim() : '';
  if (!setting || setting.length > 80 || /[\u0000-\u001f\u007f]/.test(setting) || !Number.isInteger(players) || players < 4 || players > 10) {
    return response.status(400).json({ error: 'Enter a location of up to 80 characters and choose 4–10 players.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return response.status(503).json({ error: 'Mystery generation is not configured.' });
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
    const result = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Create colorful, concise, non-graphic fictional atmosphere for a party murder mystery in the setting ${JSON.stringify(setting)}. Return exactly ${players} distinct characters and exactly 9 short scene descriptions in order. Each character has an occupation, relationship to the victim, a possible motive (a reason for tension, not a confession), and an embarrassing secret unrelated to the murder. The scene descriptions are pure sensory atmosphere, not clues. Do not invent suspects, murderer, alibis, crime details, evidence, timelines, identities, or refer to any guest's appearance or whereabouts. The game's separate evidence engine supplies all case facts. Keep title and victim under 50 characters, occupations under 60 characters, and all other fields under 160 characters.` }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema }
      }),
      signal: AbortSignal.timeout(45000)
    });
    if (!result.ok) {
      console.error(`Mystery generation failed with status ${result.status}.`);
      return response.status(502).json({ error: result.status === 429 ? 'Gemini is at its request limit. Try again later.' : 'Could not generate the mystery. Please try again.' });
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
    return response.status(502).json({ error: 'The mystery could not be generated. Please try again.' });
  }
};
