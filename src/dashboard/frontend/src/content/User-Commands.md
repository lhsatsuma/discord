# User Commands

These commands are available in servers where the bot is installed. Some features depend on server settings. Command names may appear translated to match the server's language.

## Birthdays

| Command | What it does |
|---|---|
| `/birthday add` | Save your birthday, or register another member with Manage Server permission. Use `MM/DD` in English or `DD/MM` in Portuguese. |
| `/birthday list` | Show birthdays saved for this server. |
| `/birthday remove` | Remove a saved birthday. |

Birthday announcements are sent daily at 08:00 in the bot's configured time zone. Server managers can choose announcement channels in Dashboard → Channel Rules. `/birthday list_channels` shows the configured channels.

## Games

| Command | What it does |
|---|---|
| `/jankenpon play` | Play rock-paper-scissors against the bot. |
| `/jankenpon status` | See your wins, losses, and draws in this server. |
| `/jankenpon reset` | Reset your Jankenpon statistics in this server. |
| `/tictactoe play` | Challenge a server member or play against the bot at easy, medium, or hard difficulty. |

Tic-tac-toe matches use an interactive 3×3 board. Easy chooses randomly. Medium blocks an immediate player win when available; otherwise it chooses randomly. Hard takes an immediate bot win first, blocks an immediate player win next, and otherwise chooses randomly.

## Trivia

| Command | What it does |
|---|---|
| `/trivia help` | Show enabled categories, daily limit, difficulty levels, timer, and scoring rules. |
| `/trivia play` | Answer a random question at the difficulty you choose. |
| `/trivia rank` | Show the server's top 10 players by total points. |

Each question has a 60-second timer that starts as soon as the question is sent. Maximum points equal the difficulty multiplied by 100. A correct answer earns at least half that maximum, with a speed bonus that scales across the 55 seconds after the 5-second minimum scoring time. A fast answer can earn the full maximum. The answer result shows points earned and the maximum possible points. Incorrect answers earn zero points, and the correct answer is shown after a wrong guess or timeout. Timed-out questions count as completed and do not award points.

The server administrator chooses the question categories and a daily limit of 1 to 20 questions per player in the dashboard. Questions are random. If the selected difficulty has no unanswered questions but other difficulties still do, the bot lists the available difficulties. Previously completed questions can repeat only after the player has answered or timed out on every question in the enabled categories across all difficulties.

## Community Court

| Command | What it does |
|---|---|
| `/court help` | Explain the Community Court process, evidence limits, and rules. |
| `/court open` | Publicly open a case about another member with a short reason. You cannot target yourself or a bot. The case appears in the configured Community Court channel right away. |
| `/court accuse` | Add your arguments, up to four text/link items, and up to four image uploads per command. A case can hold up to ten evidence items total. |
| `/court defend` | Send a public response. Run it without a statement to decline participation; the public case is then closed without a vote. |
| `/court evidence` | View the evidence for a case you participate in. |
| `/court vote` | Vote innocent, guilty, or abstain in an active trial. |
| `/court status` | Check whether a case is waiting for participation, in voting, or closed. |
| `/court history` | View recent completed cases. |
| `/court report` | Send a case report to the configured Community Court channel. |
| `/court cancel` | Cancel a case you opened; server administrators can also cancel abusive cases. |
| `/court close` | End an active trial early as the accuser or a server administrator. The verdict is calculated from votes already cast. |

Cases are public from opening, including the initial summary. The accuser can add arguments and evidence, and the accused can respond or decline. Voting starts only after both sides contribute. The accused and accuser cannot vote, and each other member can vote once. Voting appears as buttons on the case post and ends after the period configured by a server administrator. Ties have no majority. Court verdicts never apply moderation punishments. Reports are posted to the configured Community Court channel, so people with access to that channel can see them.

## Hangman

| Command | What it does |
|---|---|
| `/hangman play` | Start a solo game or challenge a member. Choose easy, medium, or hard; the `against` member is optional. |

Players take turns guessing letters or the entire word in a duel. The game ends when the word is solved, six wrong guesses are made, or the game is inactive for ten minutes. Players can reveal up to four hints. A hint or wrong guess adds a penalty to that player's score; only the player who solves the word earns points. Solving earns difficulty × 100 points plus an accuracy bonus. The final message shows the word and all hints. The command is translated to `/forca jogar` in Portuguese.

## Jokes, memes, and pickup lines

| Commands | What they do |
|---|---|
| `/jokes random`, `/jokes add` | Show a joke saved for this server or submit one for this server. |
| `/memes random`, `/memes add`, `/memes list`, `/memes get` | View, submit, list, or search server memes. Reddit fetching requires server settings and credentials from the system owner. |
| `/pickup-lines random`, `/pickup-lines add` | Show a pickup line saved for this server or submit one for this server. |

## Administrator-only command

`/pinguser` is restricted to administrators. Server configuration is managed through the dashboard; the old `/admin config` and channel configuration commands have been removed.
