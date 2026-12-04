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

### How to play

- Play solo or challenge another member. In a duel, players take turns.
- Guess a letter or the whole word. You can reveal up to four hints.
- The game ends when the word is solved, six wrong guesses are made, or the game is inactive for ten minutes.

### Points

- Only the player who solves the word earns points.
- Hints and wrong guesses add score penalties.
- Solving earns difficulty multiplied by 100 plus an accuracy bonus.
- Hangman points contribute to the server-wide `/ranking`.

The final message shows the word and all hints. In Portuguese, the command is `/forca jogar`.