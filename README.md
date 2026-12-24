# Laura's Games

A mobile-first collection of games to play together on one phone.

On Vercel, the site is protected by a shared password. Opening `index.html` directly or serving it with a static file server still works for local play, but does **not** provide authentication or run the API.

## Vercel authentication setup

Before deploying, configure a Vercel Firewall rate-limit rule for **POST** requests to the exact path `/auth/login`, counting by IP and blocking excessive requests (for example, 5 requests per 10 minutes). Use the Rate Limit action with 429 or Deny, not Log, then review and publish the rule. This is a required deployment step: the application itself does not provide a distributed login-attempt limit. Vercel's counters are regional, so this is not a global limit. See [Vercel's rate-limiting documentation](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).

Add these server-side environment variables in the Vercel project settings for every environment you deploy:

- `SITE_PASSWORD`: a strong, unique password or randomly generated passphrase of 20–1024 characters.
- `SESSION_SECRET`: 32 random bytes encoded as 64 hexadecimal characters, independent of the password. Generate one locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and keep it secret.
- `GEMINI_API_KEY`: your existing Gemini key, if using AI-generated categories.

Redeploy after setting or changing these values. Missing or invalid authentication settings block access rather than disabling protection. The login protects the app and API through Vercel Routing Middleware; the Home Screen icon remains public. Sessions have no server-side expiry and use a secure, HTTP-only cookie renewed on visits for up to 400 days. Browsers can remove cookies sooner, so an occasional login may still be necessary. A stolen session remains usable until either authentication variable is changed, which invalidates all sessions; individual sessions cannot be revoked. Anyone who knows the shared password can access the site and API, so share it carefully and rotate it if compromised.

This protection only applies to requests served by this Vercel deployment. Other deployments, static hosts, locally opened files, and copies previously downloaded by visitors are not protected by it. Routing Middleware runs on every request and may incur Vercel usage.

Set the number of players with the swipeable wheel on the main menu; it carries over to every game and can also be changed with the same wheel in each game's settings. Use the other wheels to set role counts where available.

### AI-generated Spy categories

On Vercel, add `GEMINI_API_KEY` as a server-side environment variable in the project settings and redeploy. Tap **+** beside the Spy categories to generate up to 50 entries; categories with fewer known entries can have shorter lists. The new category is selected automatically and stays available until the page is reloaded. Each round picks a random entry from the available list. The category name is sent to Google Gemini, so don't enter private information.

Generation errors identify missing configuration, API access problems, quota limits, and temporary Gemini outages. Check the Vercel function logs for other failures.
If an older version of the app reports an invalid category list after an update, reload the page or close and reopen the Home Screen app so it loads the latest version.

The other games and built-in categories work without the API. Custom generation needs the Vercel function at `/api/generate-category`; opening `index.html` directly or using a static server alone won't run it. Use Vercel's local development tooling to test the function locally.

Authenticated users can call the endpoint and incur Gemini charges. If your Vercel plan supports additional rate-limit rules, consider one for `/api/generate-category` to control usage. Hobby projects are limited to one rate-limit rule; use it for the login.

## The Last Guest

Play with 4–10 players. Enter a location and create a mystery. The location and player count are sent to Gemini; player names are not, so don't include private information in the location. Generation requires internet, the Vercel API, and `GEMINI_API_KEY`. If generation fails, the game reports the error and lets you retry.

Read the introduction and pass the phone privately for role cards and dossiers. Each player enters a distinct name before revealing their character, secret, and private witness clue. Those names appear in the guest register and vote. Innocent players must not invent case facts, but can keep secrets or refuse to answer; the murderer may lie. Introduce yourselves, then investigate three records in any order. After each discovery, choose a player to question for one minute. Finally, pass the phone around for private votes. The investigators win only if the murderer receives the most votes outright; a tie or another player receiving the most votes means the murderer escapes.

The app assigns the murderer and unique combinations of identifiers, and the three official clues identify exactly one registered guest regardless of investigation order. At least two guests match any two clues, so every record matters. Gemini provides the setting, character flavor, secrets, and scene descriptions, but those are not evidence and can contain inconsistencies; use the app's guest register and official clues as authoritative. The case and votes live only in memory and are lost on reload. Anyone with access to the device or browser developer tools could inspect the hidden roles.

## Kniffel and free dice

Choose Kniffel for 1–12 players or free dice. In Kniffel, each player rolls five dice up to three times, selecting the dice to reroll, then chooses an empty score-sheet category. The app calculates the points, including a zero when a category is scratched, and tracks all players for 13 rounds. The upper-section bonus is 35 points at 63 or more; Full House requires a three-of-a-kind and a different pair. There are no additional Kniffel bonuses or joker rules.

In free dice mode, choose 1–12 dice and 1–10 total throws using the wheels. The first throw rolls every die; between subsequent throws, tap the dice you want to rethrow. Unselected dice keep their values. Start a new round to roll all the dice again with the same settings.

## Editing the word lists

Edit `game-data.js` to add or replace the lists. Keep the surrounding brackets, quotes, and commas:

- `categories` contains Spy categories and their words. Add a category like `"Places": ["Beach", "Park"]`.
- `imposterWords` is the list of words for Imposter, such as `"Moon", "Coffee"`.
- `artistWords` is the list of drawable words for Fake Artist.
- `charadesPrompts` contains actions for Charades.
- `mostLikelyPrompts` contains question endings for Most Likely To, such as `"miss a flight"`. The app adds "Who is most likely to" and the question mark.
- `undercoverPairs` contains pairs of different words, such as `["Sun", "Moon"]`.

Each list and category must contain at least one entry. Use double quotes around a word containing an apostrophe, such as `"King's castle"`. Save the file and reload the app to use your changes.

In Spy, choose the player count, number of spies, game length, and category. Pass the phone around so each player can privately reveal their card once. Tap the card again to close it, followed by a brief handoff. After the last card, the timer starts automatically. Ask questions to find the spies without giving away the secret word.

Keep the timer screen open and the device sound on to hear the end-of-round alert. Browser and device audio settings may affect playback.

In Imposter, everyone except the imposters receives the same randomly chosen word. In Undercover, everyone receives a word, but the undercover players receive the other word in a randomly chosen pair and aren't told their role. Cards use the same automatic handoff as Spy. Neither game uses a timer or categories.

For both games, each player gives a one-word clue associated with their word. Discuss, select a player, and confirm their elimination to reveal whether they were an imposter or undercover. Continue until all hidden players have been found.

In Fake Artist, one player doesn't receive the randomly chosen word. Choose paper or phone in the settings, then each player adds one line to a shared drawing in two rounds. On the phone, each player has a color and can undo their current line. After drawing, vote once. If the fake artist is caught, they get one guess at the word: a correct guess wins them the game; otherwise the artists win. If the group votes for someone else, the fake artist wins.

In Charades, pass the phone to each player to privately reveal and hide their prompt, then act it out without talking while everyone guesses. In Most Likely To, each player reads a question aloud and everyone points to their pick before passing the phone on. Both games continue until you choose to end them; prompts are shuffled and reused only after the list is exhausted.

## Secret Fascists

Play with 5–10 players seated in player-number order. Choose the size of the Fascist team in settings; it includes the Leader and must be a minority. A team of one means the Leader has no Fascist allies. Pass the phone privately so each player can enter a distinct name and flip their role card. Allies who have not yet entered their names are identified by player number. Fascists know each other and the Leader; the Leader knows their ally only in games of 5–6.

The President nominates an eligible Chancellor. All active players vote simultaneously away from the phone; enter the number of yes votes. More than half are needed. The last elected Chancellor cannot be nominated, and neither can the last President while more than five players remain. Three rejected governments automatically enact the next policy and clear term limits; an automatically enacted policy grants no power.

After an election, the President privately discards one of three policies. Pass the phone face down to the Chancellor, who privately chooses one of the remaining two to enact. The phone announces the policy and guides any presidential power. Investigations reveal party membership only; a special election resumes the original order afterward; eliminated players no longer participate. After five Fascist policies the Chancellor can request a veto; the President accepts or rejects it.

Liberals win by enacting five Liberal policies or eliminating the Leader. Fascists win by enacting six Fascist policies or electing the Leader Chancellor after at least three Fascist policies. The phone tracks the deck, board, powers, and win conditions. The game is kept in memory and is lost if the page is reloaded.
