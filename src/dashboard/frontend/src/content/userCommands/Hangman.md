<!--
Copyright (c) 2025 Luis Satsuma

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
-->

| Command | What it does |
|---|---|
| `/hangman play` | Start a solo game or challenge a member. Choose easy, medium, or hard; the `against` member is optional. |

Points earned in Hangman contribute to the server-wide `/ranking`.

Players take turns guessing letters or the entire word in a duel. The game ends when the word is solved, six wrong guesses are made, or the game is inactive for ten minutes. Players can reveal up to four hints. A hint or wrong guess adds a penalty to that player's score; only the player who solves the word earns points. Solving earns difficulty × 100 points plus an accuracy bonus. The final message shows the word and all hints. The command is translated to `/forca jogar` in Portuguese.
