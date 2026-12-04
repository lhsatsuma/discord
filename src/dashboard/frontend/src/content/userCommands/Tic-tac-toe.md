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
| `/tictactoe play` | Challenge a server member or play against the bot at easy, medium, or hard difficulty. |

### Playing a match

- Use the interactive **3-by-3** board to make a move.
- In member matches, the two players take turns.
- Against the bot, choose easy, medium, or hard difficulty.

### Bot difficulty

- **Easy:** chooses a random open square.
- **Medium:** blocks an immediate player win when possible; otherwise chooses randomly.
- **Hard:** takes an immediate win, blocks an immediate player win, or chooses randomly.

### Points

- Beating the bot earns **5**, **10**, or **15** points on easy, medium, or hard.
- In member matches, the winner earns **30** points and the loser loses **10**.
- Points contribute to the server-wide `/ranking`.
