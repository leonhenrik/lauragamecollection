# Laura's Games

A mobile-first collection of games to play together on one phone.

Open `index.html` in a browser, or serve this directory with any static file server. No installation or build step is required.

Set the number of players with the wheel on the main menu; it carries over to every game and can also be changed in each game's settings.

### AI-generated Spy categories

On Vercel, add `GEMINI_API_KEY` as a server-side environment variable in the project settings and redeploy. Tap **+** beside the Spy categories to generate up to 50 entries; categories with fewer known entries can have shorter lists. The new category is selected automatically and stays available until the page is reloaded. Each round picks a random entry from the available list. The category name is sent to Google Gemini, so don't enter private information.

Generation errors identify missing configuration, API access problems, quota limits, and temporary Gemini outages. Check the Vercel function logs for other failures.
If an older version of the app reports an invalid category list after an update, reload the page or close and reopen the Home Screen app so it loads the latest version.

The other games and built-in categories work without the API. Custom generation needs the Vercel function at `/api/generate-category`; opening `index.html` directly or using a static server alone won't run it. Use Vercel's local development tooling to test the function locally.

The endpoint is publicly callable and can incur Gemini charges. Configure Vercel Firewall rate limiting or other access controls before exposing it publicly.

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
